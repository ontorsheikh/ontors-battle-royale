import {
  Color3,
  ImportMeshAsync,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core'
import { GLTFLoaderAnimationStartMode } from '@babylonjs/loaders/glTF'
import '@babylonjs/loaders/glTF'
import athleticManUrl from '../assets/character/Athletic_man.glb?url'

const GAME_ANIMATION_NAMES = [
  'idle',
  'walk',
  'run',
  'jump',
  'crouch aim idle',
  'crouch walk aiming',
  'rifle aim idle',
  'rifle walk aiming',
  'rifle fire full auto',
  'rifle reload',
  'dance',
  'victory dance',
  'hip hop dance',
  'breakdance',
]

const normalizeAnimationName = name =>
  String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

function prepareCharacterData({ json }) {
  // GLB exports sometimes append take/track suffixes to clip names.
  // Match normalized names instead of requiring an exact punctuation match.
  if (Array.isArray(json.animations)) {
    json.animations = json.animations.filter(animation => {
      const name = normalizeAnimationName(animation.name)
      return GAME_ANIMATION_NAMES.some(candidate =>
        name === candidate || name.startsWith(candidate + ' ') || candidate.startsWith(name + ' '),
      )
    })
  }

  for (const mesh of json.meshes || []) {
    delete mesh.weights
    for (const primitive of mesh.primitives || []) delete primitive.targets
  }

  for (const material of json.materials || []) {
    delete material.normalTexture
    delete material.occlusionTexture
    delete material.emissiveTexture
    if (material.pbrMetallicRoughness) {
      delete material.pbrMetallicRoughness.metallicRoughnessTexture
    }
  }
}

const findAnimation = (groups, include, exclude = []) => {
  const normalized = groups.map(group => ({
    group,
    name: normalizeAnimationName(group.name),
  }))
  for (const term of include) {
    const match = normalized.find(item =>
      item.name.includes(normalizeAnimationName(term))
      && !exclude.some(skip => item.name.includes(normalizeAnimationName(skip))),
    )
    if (match) return match.group
  }
  return null
}

function playClip(player, action) {
  const metadata = player?.metadata
  const clips = metadata?.clips
  if (!clips) return

  const next = clips[action]
    || (action === 'run' ? clips.walk : null)
    || (action === 'aimWalk' || action === 'crouchWalk' ? clips.walk : null)
    || (action === 'aim' || action === 'crouch' ? clips.idle : null)
    || clips.idle

  if (!next || (metadata.activeAnimation === next && next.isPlaying)) return

  const previous = metadata.activeAnimation
  if (previous && previous !== next) previous.stop()
  next.stop()
  const playbackSpeed = {
    walk: 1.12,
    run: 1.18,
    aimWalk: 1.08,
    crouchWalk: 1.08,
  }[action] || 1
  next.start(action !== 'reload', playbackSpeed)
  next.setWeightForAllAnimatables(1)
  metadata.activeAnimation = next
}

function addMuzzleFlash(scene, root) {
  const muzzle = MeshBuilder.CreateSphere('player-muzzle-flash', {
    diameter: 0.11,
    segments: 5,
  }, scene)
  muzzle.parent = root
  muzzle.position.set(0.25, 1.31, 1.36)
  const material = new StandardMaterial('player-muzzle-light', scene)
  material.diffuseColor = new Color3(1, 0.55, 0.12)
  material.emissiveColor = new Color3(1, 0.32, 0.04)
  muzzle.material = material
  muzzle.isPickable = false
  muzzle.setEnabled(false)
  root.metadata.muzzleFlash = muzzle
}

export async function createPlayerCharacter(scene, spawnPosition, onProgress) {
  const result = await ImportMeshAsync(athleticManUrl, scene, {
    onProgress,
    pluginOptions: {
      gltf: {
        animationStartMode: GLTFLoaderAnimationStartMode.NONE,
        onParsed: prepareCharacterData,
      },
    },
  })

  const groups = result.animationGroups || []
  const skinnedMesh = result.meshes.find(mesh => mesh.skeleton && mesh.getTotalVertices() > 0)
  if (!skinnedMesh || groups.length === 0) {
    for (const group of groups) group.dispose()
    for (const mesh of result.meshes) mesh.dispose(false, false)
    throw new Error(!skinnedMesh
      ? 'The GLB loaded, but it contains no skinned character mesh.'
      : 'The GLB loaded, but it contains no supported animation clips.')
  }

  const root = new TransformNode('ontor-player-root', scene)
  // Scale the complete rig uniformly so the character is about 35% taller
  // while preserving body proportions, animation, and ground contact.
  root.scaling.setAll(1.35)
  root.position.copyFrom(spawnPosition)

  // GLTF rigs can have top-level TransformNodes above the skinned mesh.
  // Parenting only parentless meshes leaves those animated nodes outside
  // the gameplay root, so movement/rotation does not move the visible rig.
  const importedRoots = [
    ...(result.transformNodes || []),
    ...result.meshes,
  ].filter(node => !node.parent)

  for (const node of importedRoots) node.parent = root
  for (const mesh of result.meshes) mesh.isPickable = false

  root.metadata = {
    animationGroups: groups,
    activeAnimation: null,
    actionUntil: 0,
    flashTimer: null,
    clips: {
      idle: findAnimation(groups, ['idle', 'breath', 'stand'], ['rifle', 'pistol', 'weapon', 'aim']),
      walk: findAnimation(groups, ['walk'], ['rifle', 'pistol', 'weapon', 'aim']),
      run: findAnimation(groups, ['run', 'sprint'], ['rifle', 'pistol', 'weapon', 'aim']),
      jump: findAnimation(groups, ['jump']),
      crouch: findAnimation(groups, ['crouch aim idle', 'crouch idle', 'crouch']),
      crouchWalk: findAnimation(groups, ['crouch walk aiming', 'crouch walk']),
      aim: findAnimation(groups, ['rifle aim idle', 'rifle idle', 'pistol aim']),
      aimWalk: findAnimation(groups, ['rifle walk aiming', 'rifle strafe']),
      shoot: findAnimation(groups, ['rifle fire full auto', 'rifle fire single', 'rifle fire', 'rifle shoot', 'fire rifle', 'shoot rifle']),
      reload: findAnimation(groups, ['rifle reload', 'reload rifle', 'reload']),
      dance: findAnimation(groups, ['victory dance', 'hip hop dance', 'breakdance', 'dance']),
    },
  }

  if (!root.metadata.clips.idle) {
    root.metadata.clips.idle = findAnimation(groups, ['idle', 'stand', 'breath'])
  }
  addMuzzleFlash(scene, root)
  playClip(root, 'idle')
  return root
}

export function animatePlayerCharacter(player, moving, sprinting, airborne = false, crouched = false, aiming = false) {
  if (!player) return
  const metadata = player.metadata
  if (metadata?.actionUntil > performance.now()) return
  const action = airborne
    ? 'jump'
    : crouched
      ? moving ? 'crouchWalk' : 'crouch'
      : aiming
        ? moving ? 'aimWalk' : 'aim'
        : moving ? (sprinting ? 'run' : 'walk') : 'idle'
  playClip(player, action)
}

export function setPlayerAction(player, action) {
  if (!player) return
  const metadata = player.metadata
  if (!metadata?.clips) return
  const durations = { shoot: 380, reload: 1450, dance: 30000 }
  metadata.actionUntil = performance.now() + (durations[action] || 0)
  playClip(player, action)
}

export function flashPlayerWeapon(player) {
  if (!player) return
  setPlayerAction(player, 'shoot')
  const flash = player.metadata?.muzzleFlash
  if (!flash) return
  flash.setEnabled(true)
  if (player.metadata.flashTimer) clearTimeout(player.metadata.flashTimer)
  player.metadata.flashTimer = setTimeout(() => {
    if (!flash.isDisposed()) flash.setEnabled(false)
    player.metadata.flashTimer = null
  }, 65)
}
