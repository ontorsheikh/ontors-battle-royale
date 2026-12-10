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

const GAME_ANIMATION_NAMES = new Set([
  'idle',
  'walk',
  'run',
  'jump',
  'crouch aim idle',
  'crouch walk (aiming)',
  'rifle aim idle',
  'rifle walk (aiming)',
  'rifle fire (full auto)',
  'rifle reload',
])

function prepareCharacterData({ json }) {
  if (Array.isArray(json.animations)) {
    json.animations = json.animations.filter(animation =>
      GAME_ANIMATION_NAMES.has(animation.name?.toLowerCase()),
    )
  }

  for (const mesh of json.meshes || []) {
    delete mesh.weights
    for (const primitive of mesh.primitives || []) {
      delete primitive.targets
    }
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
    name: group.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
  }))
  for (const term of include) {
    const match = normalized.find(item =>
      item.name.includes(term) && !exclude.some(skip => item.name.includes(skip)),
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
  if (!next || metadata.activeAnimation === next) return

  const previous = metadata.activeAnimation
  if (previous) previous.stop()
  next.start(action !== 'reload', 1)
  next.setWeightForAllAnimatables(1)
  metadata.activeAnimation = next
}

function addPlayerWeapon(scene, root) {
  const weaponMaterial = new StandardMaterial('player-rifle-metal', scene)
  weaponMaterial.diffuseColor = new Color3(0.10, 0.12, 0.11)
  weaponMaterial.specularColor = new Color3(0.12, 0.13, 0.12)
  const gripMaterial = new StandardMaterial('player-rifle-furniture', scene)
  gripMaterial.diffuseColor = new Color3(0.22, 0.19, 0.14)

  const stock = MeshBuilder.CreateBox('player-rifle-stock', {
    width: 0.13,
    height: 0.14,
    depth: 0.42,
  }, scene)
  stock.parent = root
  stock.position.set(0.25, 1.22, 0.29)
  stock.material = gripMaterial
  stock.isPickable = false

  const receiver = MeshBuilder.CreateBox('player-rifle-receiver', {
    width: 0.14,
    height: 0.16,
    depth: 0.42,
  }, scene)
  receiver.parent = root
  receiver.position.set(0.25, 1.29, 0.58)
  receiver.material = weaponMaterial
  receiver.isPickable = false

  const barrel = MeshBuilder.CreateBox('player-rifle-barrel', {
    width: 0.065,
    height: 0.07,
    depth: 0.58,
  }, scene)
  barrel.parent = root
  barrel.position.set(0.25, 1.31, 1.04)
  barrel.material = weaponMaterial
  barrel.isPickable = false

  const muzzle = MeshBuilder.CreateSphere('player-muzzle-flash', {
    diameter: 0.2,
    segments: 5,
  }, scene)
  muzzle.parent = root
  muzzle.position.set(0.25, 1.31, 1.36)
  const flashMaterial = new StandardMaterial('player-muzzle-light', scene)
  flashMaterial.diffuseColor = new Color3(1, 0.55, 0.12)
  flashMaterial.emissiveColor = new Color3(1, 0.32, 0.04)
  muzzle.material = flashMaterial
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
      : 'The GLB loaded, but it contains no animation clips.')
  }

  const root = new TransformNode('ontor-player-root', scene)
  root.position.copyFrom(spawnPosition)

  // Keep the GLB's original Mixamo hierarchy intact so its 69-bone rig
  // and embedded animation groups continue driving the skinned character.
  for (const mesh of result.meshes) {
    if (!mesh.parent) mesh.parent = root
    mesh.isPickable = false
  }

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
    },
  }

  if (!root.metadata.clips.idle && groups.length) {
    root.metadata.clips.idle = groups[0]
  }
  addPlayerWeapon(scene, root)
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
  const durations = { shoot: 380, reload: 1450 }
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
