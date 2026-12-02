import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'

const material = (scene, name, hex, metallic = 0) => {
  const mat = new StandardMaterial(name, scene)
  mat.diffuseColor = Color3.FromHexString(hex)
  mat.specularColor = new Color3(0.16, 0.18, 0.17)
  mat.specularPower = 48
  mat.metallic = metallic
  return mat
}

export function createPlayerCharacter(scene) {
  const root = new TransformNode('player-character-root', scene)
  const skin = material(scene, 'character-skin', '#b9825d')
  const uniform = material(scene, 'character-uniform', '#354b43')
  const vest = material(scene, 'character-vest', '#202e2a')
  const trim = material(scene, 'character-trim', '#c8ff72')
  const helmet = material(scene, 'character-helmet', '#596e60', 0.18)
  const boots = material(scene, 'character-boots', '#171e1b')
  const dark = material(scene, 'character-details', '#101714')
  const add = (mesh, parent, position, mat) => {
    mesh.parent = parent
    mesh.position.copyFrom(position)
    mesh.material = mat
    mesh.isPickable = false
    return mesh
  }

  add(MeshBuilder.CreateBox('torso', { width: 0.76, height: 0.88, depth: 0.38 }, scene), root, new Vector3(0, 0.08, 0), uniform)
  add(MeshBuilder.CreateBox('tactical-vest', { width: 0.79, height: 0.58, depth: 0.42 }, scene), root, new Vector3(0, 0.08, -0.015), vest)
  add(MeshBuilder.CreateBox('chest-mark', { width: 0.12, height: 0.12, depth: 0.025 }, scene), root, new Vector3(0.22, 0.23, 0.205), trim)
  add(MeshBuilder.CreateCylinder('neck', { height: 0.18, diameter: 0.22 }, scene), root, new Vector3(0, 0.59, 0), skin)
  add(MeshBuilder.CreateSphere('head', { diameter: 0.48, segments: 10 }, scene), root, new Vector3(0, 0.91, 0.015), skin)
  add(MeshBuilder.CreateSphere('helmet-shell', { diameter: 0.55, segments: 10, slice: 0.58 }, scene), root, new Vector3(0, 1.04, 0), helmet)
  add(MeshBuilder.CreateBox('helmet-brim', { width: 0.58, height: 0.07, depth: 0.48 }, scene), root, new Vector3(0, 0.99, 0.045), helmet)
  add(MeshBuilder.CreateBox('face-shield', { width: 0.34, height: 0.075, depth: 0.025 }, scene), root, new Vector3(0, 0.91, 0.245), dark)

  const arms = []
  for (const side of [-1, 1]) {
    const pivot = new TransformNode(side < 0 ? 'left-arm-pivot' : 'right-arm-pivot', scene)
    pivot.parent = root
    pivot.position.set(side * 0.43, 0.43, 0)
    const upper = MeshBuilder.CreateCapsule('upper-arm', { height: 0.55, radius: 0.14, subdivisions: 4 }, scene)
    upper.parent = pivot; upper.position.y = -0.24; upper.material = uniform; upper.isPickable = false
    const lower = MeshBuilder.CreateCapsule('forearm', { height: 0.48, radius: 0.115, subdivisions: 4 }, scene)
    lower.parent = pivot; lower.position.set(0, -0.61, 0.035); lower.material = vest; lower.isPickable = false
    const hand = MeshBuilder.CreateSphere('hand', { diameter: 0.2, segments: 8 }, scene)
    hand.parent = pivot; hand.position.set(0, -0.88, 0.06); hand.material = skin; hand.isPickable = false
    arms.push(pivot)
  }

  const legs = []
  for (const side of [-1, 1]) {
    const pivot = new TransformNode(side < 0 ? 'left-leg-pivot' : 'right-leg-pivot', scene)
    pivot.parent = root
    pivot.position.set(side * 0.2, -0.36, 0)
    const thigh = MeshBuilder.CreateCapsule('thigh', { height: 0.68, radius: 0.17, subdivisions: 4 }, scene)
    thigh.parent = pivot; thigh.position.y = -0.31; thigh.material = uniform; thigh.isPickable = false
    const shin = MeshBuilder.CreateCapsule('shin', { height: 0.55, radius: 0.135, subdivisions: 4 }, scene)
    shin.parent = pivot; shin.position.set(0, -0.78, 0.015); shin.material = vest; shin.isPickable = false
    const boot = MeshBuilder.CreateBox('boot', { width: 0.3, height: 0.2, depth: 0.42 }, scene)
    boot.parent = pivot; boot.position.set(0, -1.08, 0.08); boot.material = boots; boot.isPickable = false
    legs.push(pivot)
  }

  const weaponRoot = new TransformNode('rifle-root', scene)
  weaponRoot.parent = arms[1]
  weaponRoot.position.set(0.02, -0.72, 0.22)
  weaponRoot.rotation.x = -0.08
  const gunBody = MeshBuilder.CreateBox('rifle-body', { width: 0.16, height: 0.18, depth: 0.82 }, scene)
  gunBody.parent = weaponRoot; gunBody.position.z = 0.28; gunBody.material = dark; gunBody.isPickable = false
  const barrel = MeshBuilder.CreateCylinder('rifle-barrel', { height: 0.58, diameter: 0.065 }, scene)
  barrel.rotation.x = Math.PI / 2; barrel.parent = weaponRoot; barrel.position.set(0, 0.02, 0.88); barrel.material = helmet; barrel.isPickable = false
  const stock = MeshBuilder.CreateBox('rifle-stock', { width: 0.19, height: 0.2, depth: 0.3 }, scene)
  stock.parent = weaponRoot; stock.position.set(0, 0.01, -0.23); stock.material = vest; stock.isPickable = false
  const magazine = MeshBuilder.CreateBox('rifle-magazine', { width: 0.12, height: 0.3, depth: 0.18 }, scene)
  magazine.parent = weaponRoot; magazine.position.set(0, -0.2, 0.25); magazine.material = vest; magazine.isPickable = false
  const flashMat = material(scene, 'muzzle-flash-material', '#ffdc78')
  flashMat.emissiveColor = Color3.FromHexString('#ff9d35')
  const muzzleFlash = MeshBuilder.CreateSphere('muzzle-flash', { diameter: 0.22, segments: 6 }, scene)
  muzzleFlash.parent = weaponRoot; muzzleFlash.position.set(0, 0.02, 1.22); muzzleFlash.material = flashMat; muzzleFlash.isPickable = false; muzzleFlash.setEnabled(false)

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
