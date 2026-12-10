import { SceneLoader, TransformNode, MeshBuilder, StandardMaterial, Color3, Vector3 } from '@babylonjs/core'
import '@babylonjs/loaders/glTF'

const MODEL_ROOT = '/models/'
const MODEL_FILE = 'ontor-player.glb'

const findAnimation = (groups, terms) =>
  groups.find(group => terms.some(term => group.name.toLowerCase().includes(term)))

function material(scene, name, color, metallic = false) {
  const mat = new StandardMaterial(name, scene)
  mat.diffuseColor = Color3.FromHexString(color)
  mat.specularColor = metallic ? new Color3(0.45, 0.45, 0.45) : new Color3(0.12, 0.12, 0.12)
  mat.specularPower = metallic ? 64 : 24
  return mat
}

function capsule(name, scene, parent, position, height, radius, mat) {
  const mesh = MeshBuilder.CreateCapsule(name, { height, radius, tessellation: 12, subdivisions: 3 }, scene)
  mesh.parent = parent
  mesh.position.copyFrom(position)
  mesh.material = mat
  mesh.isPickable = false
  return mesh
}

function createProceduralSoldier(scene) {
  const root = new TransformNode('ontor-player-root', scene)
  root.position.set(0, 1.55, 4)
  const skin = material(scene, 'skin-tone', '#b87955')
  const darkSkin = material(scene, 'skin-shadow', '#8e593f')
  const uniform = material(scene, 'uniform-olive', '#303d35')
  const vest = material(scene, 'tactical-vest', '#202a27')
  const pants = material(scene, 'combat-pants', '#343a35')
  const boots = material(scene, 'boots', '#171b1a')
  const straps = material(scene, 'straps', '#8b7650')
  const metal = material(scene, 'rifle-metal', '#202629', true)
  const glass = material(scene, 'goggle-glass', '#263f45', true)

  capsule('torso', scene, root, new Vector3(0, 0.25, 0), 0.92, 0.29, uniform)
  capsule('armor-vest', scene, root, new Vector3(0, 0.28, -0.025), 0.72, 0.305, vest)
  capsule('pelvis', scene, root, new Vector3(0, -0.34, 0), 0.42, 0.27, pants)
  capsule('neck', scene, root, new Vector3(0, 0.82, 0), 0.22, 0.105, skin)
  const head = MeshBuilder.CreateSphere('head', { diameter: 0.43, segments: 16 }, scene)
  head.parent = root; head.position.set(0, 1.08, 0); head.scaling.y = 1.12; head.material = skin
  const hair = MeshBuilder.CreateSphere('short-hair', { diameter: 0.44, segments: 12 }, scene)
  hair.parent = root; hair.position.set(0, 1.22, 0.015); hair.scaling.set(1, 0.48, 1); hair.material = material(scene, 'hair', '#171817')
  const face = MeshBuilder.CreateBox('face-shield', { width: 0.31, height: 0.105, depth: 0.04 }, scene)
  face.parent = root; face.position.set(0, 1.1, -0.19); face.material = glass

  const limbs = []
  for (const side of [-1, 1]) {
    const arm = new TransformNode(side < 0 ? 'left-arm-pivot' : 'right-arm-pivot', scene)
    arm.parent = root; arm.position.set(side * 0.34, 0.62, 0)
    capsule('upper-arm', scene, arm, new Vector3(0, -0.22, 0), 0.53, 0.115, uniform)
    const elbow = new TransformNode('elbow', scene)
    elbow.parent = arm; elbow.position.set(0, -0.43, -0.015)
    capsule('forearm', scene, elbow, new Vector3(0, -0.19, -0.025), 0.46, 0.095, uniform)
    capsule('glove', scene, elbow, new Vector3(0, -0.4, -0.055), 0.17, 0.09, boots)
    limbs.push({ pivot: arm, phase: side < 0 ? Math.PI : 0 })
    const leg = new TransformNode(side < 0 ? 'left-leg-pivot' : 'right-leg-pivot', scene)
    leg.parent = root; leg.position.set(side * 0.15, -0.48, 0)
    capsule('thigh', scene, leg, new Vector3(0, -0.27, 0), 0.68, 0.15, pants)
    capsule('shin', scene, leg, new Vector3(0, -0.73, -0.015), 0.62, 0.105, pants)
    capsule('combat-boot', scene, leg, new Vector3(0, -1.02, -0.09), 0.25, 0.12, boots)
    limbs.push({ pivot: leg, phase: side < 0 ? 0 : Math.PI })
  }

  const rifle = new TransformNode('assault-rifle', scene)
  rifle.parent = root; rifle.position.set(0.28, 0.34, -0.34); rifle.rotation.x = -0.08
  const body = MeshBuilder.CreateBox('rifle-receiver', { width: 0.13, height: 0.13, depth: 0.72 }, scene)
  body.parent = rifle; body.material = metal
  const barrel = MeshBuilder.CreateCylinder('rifle-barrel', { height: 0.52, diameter: 0.045, tessellation: 10 }, scene)
  barrel.parent = rifle; barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.55; barrel.material = metal
  const stock = MeshBuilder.CreateBox('rifle-stock', { width: 0.11, height: 0.11, depth: 0.28 }, scene)
  stock.parent = rifle; stock.position.z = 0.47; stock.material = boots
  const magazine = MeshBuilder.CreateBox('rifle-magazine', { width: 0.085, height: 0.27, depth: 0.16 }, scene)
  magazine.parent = rifle; magazine.position.set(0, -0.17, 0.08); magazine.material = metal
  root.metadata = { animationGroups: [], activeAnimation: null, fallback: true, limbs, rifle }
  return root
}

export async function createPlayerCharacter(scene) {
  try {
    const result = await SceneLoader.ImportMeshAsync('', MODEL_ROOT, MODEL_FILE, scene)
    const root = new TransformNode('ontor-player-root', scene)
    root.position.set(0, 1.55, 4)
    for (const mesh of result.meshes) {
      if (!mesh.parent) mesh.parent = root
    }
    const groups = result.animationGroups || []
    root.metadata = {
      animationGroups: groups,
      activeAnimation: null,
      fallback: false,
      clips: {
        idle: findAnimation(groups, ['idle', 'breath', 'stand']),
        walk: findAnimation(groups, ['walk']),
        run: findAnimation(groups, ['run', 'sprint']),
        jump: findAnimation(groups, ['jump']),
        shoot: findAnimation(groups, ['shoot', 'fire', 'rifle', 'attack']),
        reload: findAnimation(groups, ['reload']),
      },
    }
    playClip(root, 'idle')
    return root
  } catch (error) {
    console.info('Optional ontor-player.glb not found; using built-in tactical character.', error)
    return createProceduralSoldier(scene)
  }
}

function playClip(player, action) {
  const clips = player?.metadata?.clips
  if (!clips) return
  const next = clips[action] || (action === 'run' ? clips.walk : null) || clips.idle
  if (!next || player.metadata.activeAnimation === next) return
  const previous = player.metadata.activeAnimation
  if (previous && previous !== next) previous.stop()
  next.start(true, 1.0)
  next.setWeightForAllAnimatables(1)
  player.metadata.activeAnimation = next
}

export function animatePlayerCharacter(player, elapsed, moving, sprinting) {
  if (!player) return
  if (player.metadata?.fallback) {
    const speed = moving ? (sprinting ? 11 : 7) : 1.8
    for (const limb of player.metadata.limbs) {
      limb.pivot.rotation.x = moving ? Math.sin(elapsed * speed + limb.phase) * 0.48 : Math.sin(elapsed * 1.7 + limb.phase) * 0.025
    }
    player.metadata.rifle.rotation.x = moving ? Math.sin(elapsed * speed) * 0.035 : 0
    return
  }
  playClip(player, moving ? (sprinting ? 'run' : 'walk') : 'idle')
}

export function setPlayerAction(player, action) {
  if (!player) return
  if (player.metadata?.fallback) {
    if (action === 'shoot') player.metadata.rifle.rotation.x = -0.12
    return
  }
  playClip(player, action)
}

export function flashPlayerWeapon(player) {
  if (!player) return
  setPlayerAction(player, 'shoot')
  const flash = player.metadata?.muzzleFlash
  if (!flash) return
  flash.setEnabled(true)
  if (flash.metadata?.timer) clearTimeout(flash.metadata.timer)
  flash.metadata = { timer: setTimeout(() => flash.setEnabled(false), 65) }
}
