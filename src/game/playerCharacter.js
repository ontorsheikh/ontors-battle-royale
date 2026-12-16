import {
  Color3,
  ImportMeshAsync,
  MeshBuilder,
  Quaternion,
  Space,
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

// Wait for the character's clothing/base-color maps before making the rig visible.
// This avoids showing the untextured GLB for a frame while textures finish loading.
function collectCharacterColorTextures(meshes) {
  const textures = new Set()
  const visitMaterial = material => {
    if (!material) return
    if (Array.isArray(material.subMaterials)) {
      for (const subMaterial of material.subMaterials) visitMaterial(subMaterial)
      return
    }
    // GLTF PBR materials use albedoTexture; StandardMaterial uses diffuseTexture.
    for (const texture of [material.albedoTexture, material.diffuseTexture]) {
      if (texture && typeof texture.isReady === 'function') textures.add(texture)
    }
  }
  for (const mesh of meshes) visitMaterial(mesh.material)
  return [...textures]
}

async function waitForCharacterColorTextures(meshes, timeoutMs = 60000) {
  const textures = collectCharacterColorTextures(meshes)
  if (textures.length === 0) return
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (textures.every(texture => texture.isReady() || texture.isDisposed?.())) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  // Never reveal the base/untextured model. Fail the load instead of showing
  // a naked character while clothing textures are still pending.
  throw new Error('Character clothing textures did not finish loading in time.')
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
    rigNodes: [...new Set([...(result.transformNodes || []), ...result.meshes])],
    rigVisibilityState: null,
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
  // Cache the character's actual rig joints so the dance can move the hips,
  // pelvis and spine instead of relying only on a whole-character spin.
  const rigBones = (result.skeletons || []).flatMap(skeleton => skeleton.bones || [])
  const findBone = patterns => rigBones.find(bone => {
    const name = normalizeAnimationName(bone.name)
    return patterns.some(pattern => name === pattern || name.includes(pattern))
  }) || null
  const hipBone = findBone(['hips', 'pelvis'])
  const spineBone = findBone(['spine', 'spine 1', 'torso'])
  const chestBone = findBone(['chest', 'upper chest'])
  const leftLegBone = findBone(['leftupleg', 'left thigh', 'thigh l', 'upperleg l'])
  const rightLegBone = findBone(['rightupleg', 'right thigh', 'thigh r', 'upperleg r'])
  const captureBone = bone => {
    if (!bone?.getRotationQuaternion) return null
    const rotation = bone.getRotationQuaternion(Space.LOCAL)
    return rotation?.clone ? rotation.clone() : null
  }
  root.metadata.danceRig = {
    hip: hipBone, spine: spineBone, chest: chestBone,
    leftLeg: leftLegBone, rightLeg: rightLegBone,
    base: {
      hip: captureBone(hipBone), spine: captureBone(spineBone),
      chest: captureBone(chestBone), leftLeg: captureBone(leftLegBone),
      rightLeg: captureBone(rightLegBone),
    },
  }

  addMuzzleFlash(scene, root)
  playClip(root, 'idle')

  // Keep the entire rig hidden in both the lobby and gameplay until every
  // clothing/base-color texture is ready. Never expose the untextured body.
  root.setEnabled(false)
  try {
    await waitForCharacterColorTextures(result.meshes)
    root.setEnabled(true)
    return root
  } catch (error) {
    for (const group of groups) group.dispose()
    root.dispose(false, true)
    throw error
  }
}

export function setPlayerCharacterHidden(root, hidden) {
  if (!root || root.isDisposed()) return
  const nodes = root.metadata?.rigNodes || []
  if (hidden) {
    if (!root.metadata.rigVisibilityState) {
      root.metadata.rigVisibilityState = nodes
        .filter(node => node && !node.isDisposed())
        .map(node => ({
          node,
          enabled: node.isEnabled(),
          isVisible: node.isVisible,
          visibility: node.visibility,
        }))
    }
    for (const node of nodes) {
      if (!node || node.isDisposed()) continue
      node.visibility = 0
      node.isVisible = false
      node.setEnabled(false)
    }
    root.setEnabled(false)
    return
  }
  root.setEnabled(true)
  for (const state of root.metadata?.rigVisibilityState || []) {
    const { node } = state
    if (!node || node.isDisposed()) continue
    node.setEnabled(state.enabled)
    node.isVisible = state.isVisible
    node.visibility = state.visibility
  }
  root.metadata.rigVisibilityState = null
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
  if (action === 'dance') {
    metadata.danceStartedAt = performance.now()
    metadata.danceBaseY = player.position.y
    metadata.danceBaseRotationY = player.rotation.y
    metadata.danceActive = true
    metadata.danceRigApplied = false
  } else if (action === 'idle') {
    metadata.danceActive = false
    restoreDanceRig(metadata)
    player.position.y = metadata.danceBaseY ?? player.position.y
    player.rotation.x = 0
    player.rotation.z = 0
    player.rotation.y = metadata.danceBaseRotationY ?? player.rotation.y
  }
  playClip(player, action)
}

function restoreDanceRig(metadata) {
  const rig = metadata?.danceRig
  if (!rig) return
  for (const key of ['hip', 'spine', 'chest', 'leftLeg', 'rightLeg']) {
    const bone = rig[key]
    const base = rig.base?.[key]
    if (bone?.setRotationQuaternion && base) bone.setRotationQuaternion(base, Space.LOCAL)
  }
}

function applyDanceJoint(rig, key, yaw, pitch, roll) {
  const bone = rig?.[key]
  const base = rig?.base?.[key]
  if (!bone?.setRotationQuaternion || !base) return
  const offset = Quaternion.RotationYawPitchRoll(yaw, pitch, roll)
  bone.setRotationQuaternion(base.multiply(offset), Space.LOCAL)
}

// Beat-synchronised hip-hop groove: pelvis/hips lead the motion, the spine
// counterbalances, and the legs add a light alternating bounce. Root turns
// are kept subtle so the character does not simply spin like a turntable.
export function updateVictoryDancePose(player, now = performance.now()) {
  const metadata = player?.metadata
  if (!metadata?.danceActive || player.isDisposed()) return
  const elapsed = Math.max(0, (now - metadata.danceStartedAt) / 1000)
  const beat = elapsed * (128 / 60) * Math.PI * 2
  const groove = Math.sin(beat)
  const doubleGroove = Math.sin(beat * 2 + 0.45)
  const bounce = Math.abs(Math.sin(beat * 0.5))
  const phrase = elapsed % 8
  const hipRoll = groove * 0.24 + doubleGroove * 0.055
  const hipYaw = Math.sin(beat * 0.5) * 0.22
  const hipPitch = Math.sin(beat + 0.8) * 0.10
  const spineRoll = -hipRoll * 0.52 + Math.sin(beat + 1.1) * 0.035
  const chestRoll = -hipRoll * 0.28
  const legKick = Math.sin(beat + 0.9) * 0.12
  const rig = metadata.danceRig
  if (rig) {
    applyDanceJoint(rig, 'hip', hipYaw, hipPitch, hipRoll)
    applyDanceJoint(rig, 'spine', -hipYaw * 0.25, -hipPitch * 0.35, spineRoll)
    applyDanceJoint(rig, 'chest', 0, Math.sin(beat * 0.5) * 0.045, chestRoll)
    applyDanceJoint(rig, 'leftLeg', 0, legKick, 0)
    applyDanceJoint(rig, 'rightLeg', 0, -legKick, 0)
  }
  // Short 8-second phrase changes direction twice, but avoids constant 360° spinning.
  let turn = Math.sin(phrase * Math.PI / 4) * 0.12
  if (phrase > 2.5 && phrase < 3.5) turn += Math.PI * (phrase - 2.5)
  else if (phrase >= 3.5 && phrase < 5.5) turn += Math.PI
  else if (phrase >= 5.5) turn += Math.PI * (1 - (phrase - 5.5) / 2.5)
  player.rotation.y = (metadata.danceBaseRotationY || 0) + turn + groove * 0.025
  player.rotation.z = spineRoll * 0.28
  player.rotation.x = Math.sin(beat + 0.4) * 0.025
  player.position.y = (metadata.danceBaseY || 0) + bounce * 0.07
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
