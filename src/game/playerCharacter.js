import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'

const material = (scene, name, hex, metallic = 0, roughness = 0.72) => {
  const mat = new StandardMaterial(name, scene)
  mat.diffuseColor = Color3.FromHexString(hex)
  mat.specularColor = new Color3(0.2, 0.2, 0.2)
  mat.specularPower = 32
  mat.metallic = metallic
  mat.roughness = roughness
  return mat
}

export function createPlayerCharacter(scene) {
  const root = new TransformNode('ontor-player-character', scene)
  const skin = material(scene, 'ontor-warm-skin', '#a96f50')
  const skinLight = material(scene, 'ontor-skin-highlight', '#c58c6a')
  const hair = material(scene, 'ontor-curly-black-hair', '#171719')
  const hairHighlight = material(scene, 'ontor-hair-highlight', '#29272a')
  const jacket = material(scene, 'ontor-black-tactical-jacket', '#171b20')
  const jacketPanel = material(scene, 'ontor-jacket-panels', '#292d33')
  const red = material(scene, 'ontor-crimson-details', '#c52e35', 0.12)
  const vest = material(scene, 'ontor-tactical-vest', '#252a30')
  const pouch = material(scene, 'ontor-pouches', '#34383d')
  const pants = material(scene, 'ontor-black-cargo-pants', '#171b20')
  const boots = material(scene, 'ontor-combat-boots', '#101317', 0.08)
  const sole = material(scene, 'ontor-red-boot-soles', '#a92730')
  const dark = material(scene, 'ontor-rifle-dark', '#111519', 0.42)
  const metal = material(scene, 'ontor-rifle-metal', '#58616a', 0.72)
  const eye = material(scene, 'ontor-eyes', '#211916')
  const white = material(scene, 'ontor-eye-white', '#e8ded1')
  const mouth = material(scene, 'ontor-mouth', '#70443d')
  const add = (mesh, parent, position, mat) => {
    mesh.parent = parent
    mesh.position.copyFrom(position)
    mesh.material = mat
    mesh.isPickable = false
    return mesh
  }
  const box = (name, size, parent, position, mat) =>
    add(MeshBuilder.CreateBox(name, size, scene), parent, position, mat)
  const sphere = (name, diameter, parent, position, mat, segments = 10) =>
    add(MeshBuilder.CreateSphere(name, { diameter, segments }, scene), parent, position, mat)
  const capsule = (name, height, radius, parent, position, mat) =>
    add(MeshBuilder.CreateCapsule(name, { height, radius, subdivisions: 5 }, scene), parent, position, mat)

  // Body: black-and-crimson tactical outfit inspired by the character concept.
  box('jacket-torso', { width: 0.78, height: 0.88, depth: 0.4 }, root, new Vector3(0, 0.08, 0), jacket)
  box('jacket-front-panel', { width: 0.56, height: 0.73, depth: 0.035 }, root, new Vector3(0, 0.08, 0.218), jacketPanel)
  box('jacket-zipper', { width: 0.018, height: 0.68, depth: 0.018 }, root, new Vector3(0, 0.08, 0.241), metal)
  box('left-red-jacket-panel', { width: 0.1, height: 0.72, depth: 0.025 }, root, new Vector3(-0.31, 0.08, 0.218), red)
  box('right-red-jacket-panel', { width: 0.1, height: 0.72, depth: 0.025 }, root, new Vector3(0.31, 0.08, 0.218), red)
  box('tactical-vest', { width: 0.72, height: 0.48, depth: 0.16 }, root, new Vector3(0, 0.08, 0.22), vest)
  for (const side of [-1, 1]) {
    box('vest-strap-' + side, { width: 0.075, height: 0.55, depth: 0.19 }, root, new Vector3(side * 0.23, 0.12, 0.25), jacketPanel)
    for (let row = 0; row < 2; row++) {
      box('vest-pouch-' + side + '-' + row, { width: 0.19, height: 0.16, depth: 0.075 }, root, new Vector3(side * 0.19, -0.02 - row * 0.2, 0.32), pouch)
      box('vest-pouch-flap-' + side + '-' + row, { width: 0.19, height: 0.035, depth: 0.085 }, root, new Vector3(side * 0.19, 0.055 - row * 0.2, 0.325), red)
    }
  }
  box('chest-insignia', { width: 0.13, height: 0.16, depth: 0.025 }, root, new Vector3(0.27, 0.29, 0.32), red)
  box('belt', { width: 0.72, height: 0.12, depth: 0.43 }, root, new Vector3(0, -0.42, 0), dark)
  box('belt-buckle', { width: 0.13, height: 0.11, depth: 0.035 }, root, new Vector3(0, -0.42, 0.225), metal)

  // Hood rests behind the neck, leaving the face and signature curls visible.
  const hood = sphere('hood-back', 0.66, root, new Vector3(0, 0.48, -0.13), jacketPanel, 12)
  hood.scaling.set(0.78, 0.78, 0.48)
  const neck = MeshBuilder.CreateCylinder('neck', { height: 0.19, diameter: 0.22 }, scene)
  add(neck, root, new Vector3(0, 0.59, 0.015), skin)

  // Face with visible eyes, brows, nose and mouth; no helmet.
  sphere('face', 0.49, root, new Vector3(0, 0.91, 0.035), skin, 16).scaling.set(0.88, 1.08, 0.86)
  for (const side of [-1, 1]) {
    sphere('ear-' + side, 0.13, root, new Vector3(side * 0.215, 0.91, 0.015), skinLight, 8)
    sphere('eye-white-' + side, 0.075, root, new Vector3(side * 0.09, 0.96, 0.239), white, 8)
    sphere('eye-pupil-' + side, 0.038, root, new Vector3(side * 0.09, 0.96, 0.271), eye, 8)
    const brow = box('eyebrow-' + side, { width: 0.105, height: 0.025, depth: 0.025 }, root, new Vector3(side * 0.09, 1.035, 0.245), hair)
    brow.rotation.z = side * -0.08
  }
  const nose = sphere('nose', 0.09, root, new Vector3(0, 0.88, 0.265), skinLight, 8)
  nose.scaling.set(0.72, 1.1, 0.7)
  box('mouth', { width: 0.12, height: 0.018, depth: 0.018 }, root, new Vector3(0, 0.79, 0.255), mouth)

  // Dense curls recreate the user's distinctive short, curly hairstyle.
  const hairCap = sphere('curly-hair-base', 0.56, root, new Vector3(0, 1.115, -0.005), hair, 12)
  hairCap.scaling.set(0.96, 0.76, 0.9)
  const curls = [
    [-.19,1.19,.10],[-.10,1.27,.13],[0,1.29,.13],[.11,1.27,.13],[.2,1.19,.1],
    [-.25,1.10,.08],[-.16,1.16,.12],[-.05,1.19,.12],[.07,1.19,.12],[.17,1.15,.12],[.25,1.08,.08],
    [-.21,1.02,.07],[-.11,1.12,.1],[.02,1.13,.11],[.13,1.1,.1],[.22,1.02,.07],
    [-.16,1.23,-.04],[-.04,1.28,-.02],[.09,1.27,-.03],[.19,1.21,-.04]
  ]
  curls.forEach(([x, y, z], index) => {
    const curl = sphere('hair-curl-' + index, 0.17, root, new Vector3(x, y, z), index % 4 === 0 ? hairHighlight : hair, 8)
    curl.scaling.set(1, 0.9, 0.92)
  })

  const arms = []
  for (const side of [-1, 1]) {
    const pivot = new TransformNode(side < 0 ? 'left-arm-pivot' : 'right-arm-pivot', scene)
    pivot.parent = root
    pivot.position.set(side * 0.43, 0.43, 0)
    capsule('upper-arm-' + side, 0.58, 0.145, pivot, new Vector3(0, -0.24, 0), jacket)
    capsule('forearm-' + side, 0.48, 0.12, pivot, new Vector3(0, -0.61, 0.035), jacketPanel)
    sphere('glove-' + side, 0.2, pivot, new Vector3(0, -0.88, 0.06), boots, 8)
    box('arm-red-mark-' + side, { width: 0.19, height: 0.13, depth: 0.035 }, pivot, new Vector3(0, -0.27, 0.13), red)
    arms.push(pivot)
  }

  const legs = []
  for (const side of [-1, 1]) {
    const pivot = new TransformNode(side < 0 ? 'left-leg-pivot' : 'right-leg-pivot', scene)
    pivot.parent = root
    pivot.position.set(side * 0.2, -0.36, 0)
    capsule('cargo-thigh-' + side, 0.7, 0.18, pivot, new Vector3(0, -0.31, 0), pants)
    capsule('cargo-shin-' + side, 0.56, 0.14, pivot, new Vector3(0, -0.78, 0.015), pants)
    box('cargo-pocket-' + side, { width: 0.24, height: 0.23, depth: 0.08 }, pivot, new Vector3(side * 0.08, -0.42, 0.14), jacketPanel)
    box('cargo-pocket-mark-' + side, { width: 0.12, height: 0.035, depth: 0.02 }, pivot, new Vector3(side * 0.08, -0.36, 0.19), red)
    box('boot-sole-' + side, { width: 0.32, height: 0.08, depth: 0.44 }, pivot, new Vector3(0, -1.13, 0.09), sole)
    box('combat-boot-' + side, { width: 0.29, height: 0.22, depth: 0.4 }, pivot, new Vector3(0, -1.02, 0.07), boots)
    legs.push(pivot)
  }

  // Low-poly assault rifle attached to the right hand.
  const weaponRoot = new TransformNode('rifle-root', scene)
  weaponRoot.parent = arms[1]
  weaponRoot.position.set(0.02, -0.72, 0.22)
  weaponRoot.rotation.x = -0.08
  box('rifle-body', { width: 0.16, height: 0.18, depth: 0.82 }, weaponRoot, new Vector3(0, 0, 0.28), dark)
  const barrel = MeshBuilder.CreateCylinder('rifle-barrel', { height: 0.58, diameter: 0.065 }, scene)
  barrel.rotation.x = Math.PI / 2
  add(barrel, weaponRoot, new Vector3(0, 0.02, 0.88), metal)
  box('rifle-stock', { width: 0.19, height: 0.2, depth: 0.3 }, weaponRoot, new Vector3(0, 0.01, -0.23), vest)
  box('rifle-magazine', { width: 0.12, height: 0.3, depth: 0.18 }, weaponRoot, new Vector3(0, -0.2, 0.25), vest)
  box('rifle-scope', { width: 0.09, height: 0.11, depth: 0.22 }, weaponRoot, new Vector3(0, 0.13, 0.34), metal)

  const flashMat = material(scene, 'muzzle-flash-material', '#ffdc78')
  flashMat.emissiveColor = Color3.FromHexString('#ff9d35')
  const muzzleFlash = MeshBuilder.CreateSphere('muzzle-flash', { diameter: 0.22, segments: 6 }, scene)
  add(muzzleFlash, weaponRoot, new Vector3(0, 0.02, 1.22), flashMat)
  muzzleFlash.setEnabled(false)

  root.position.set(0, 1.55, 4)
  root.metadata = { arms, legs, muzzleFlash }
  return root
}

export function animatePlayerCharacter(player, elapsed, moving, sprinting) {
  const { arms, legs } = player.metadata
  const swing = moving ? Math.sin(elapsed) * (sprinting ? 0.72 : 0.48) : 0
  legs[0].rotation.x = swing
  legs[1].rotation.x = -swing
  arms[0].rotation.x = -swing * 0.72
  arms[1].rotation.x = swing * 0.72
  arms[0].rotation.z = -0.08
  arms[1].rotation.z = 0.08
  player.position.y = 1.55 + (moving ? Math.abs(Math.sin(elapsed * 2)) * 0.035 : Math.sin(elapsed * 2) * 0.008)
}

export function flashPlayerWeapon(player) {
  const flash = player.metadata?.muzzleFlash
  if (!flash) return
  flash.setEnabled(true)
  if (flash.metadata?.timer) clearTimeout(flash.metadata.timer)
  flash.metadata = { timer: setTimeout(() => flash.setEnabled(false), 65) }
}
