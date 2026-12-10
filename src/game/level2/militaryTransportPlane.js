import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core'
import { level2TerrainHeight } from './level2Island'

function makeMaterial(scene, name, color, emissive = Color3.Black()) {
  const value = new StandardMaterial(name, scene)
  value.diffuseColor = color
  value.emissiveColor = emissive
  value.specularColor = new Color3(0.12, 0.13, 0.12)
  return value
}

export function createMilitaryTransportPlane(scene, position = new Vector3(0, 0, -8)) {
  const root = new TransformNode('level-2-c130-transport-root', scene)
  const body = makeMaterial(scene, 'transport-matte-olive', new Color3(0.20, 0.25, 0.20))
  const dark = makeMaterial(scene, 'transport-dark-metal', new Color3(0.07, 0.09, 0.085))
  const glass = makeMaterial(scene, 'transport-cockpit-glass', new Color3(0.035, 0.15, 0.19), new Color3(0.015, 0.05, 0.06))
  const light = makeMaterial(scene, 'transport-navigation-light', new Color3(0.7, 0.12, 0.06), new Color3(0.4, 0.035, 0.01))
  const box = (name, size, at, material) => {
    const mesh = MeshBuilder.CreateBox(name, size, scene)
    mesh.parent = root
    mesh.position.copyFrom(at)
    mesh.material = material
    mesh.isPickable = false
    return mesh
  }
  const cylinder = (name, height, diameter, at, material, rotationX = 0) => {
    const mesh = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 10 }, scene)
    mesh.parent = root
    mesh.position.copyFrom(at)
    mesh.rotation.x = rotationX
    mesh.material = material
    mesh.isPickable = false
    return mesh
  }

  const fuselage = MeshBuilder.CreateCylinder('transport-fuselage', {
    height: 22, diameterTop: 2.6, diameterBottom: 3.2, tessellation: 12,
  }, scene)
  fuselage.parent = root
  fuselage.rotation.x = Math.PI / 2
  fuselage.material = body
  // Keep the cabin shell translucent so the seated player is visible during the flight cutscene.
  fuselage.visibility = 0.24
  fuselage.isPickable = false

  const nose = MeshBuilder.CreateSphere('transport-rounded-nose', { diameter: 3.0, segments: 10 }, scene)
  nose.parent = root
  nose.position.z = 10.2
  nose.scaling.z = 1.25
  nose.material = body
  nose.isPickable = false
  const cockpit = box('transport-cockpit-frame', { width: 2.7, height: 1.0, depth: 0.18 }, new Vector3(0, 1.12, 9.2), dark)
  const windshield = box('transport-cockpit-windshield', { width: 2.25, height: 0.68, depth: 0.12 }, new Vector3(0, 1.17, 9.31), glass)
  cockpit.isPickable = false
  windshield.isPickable = false

  box('transport-high-wing', { width: 31, height: 0.42, depth: 3.1 }, new Vector3(0, 1.2, 0.7), body)
  box('transport-tailplane', { width: 10, height: 0.3, depth: 2.1 }, new Vector3(0, 2.6, -9.3), body)
  box('transport-tail-fin', { width: 0.42, height: 5.1, depth: 3.2 }, new Vector3(0, 4.25, -9.5), body)
  const propellers = []
  for (const [side, span] of [[-1, 5.2], [-1, 10.5], [1, 5.2], [1, 10.5]]) {
    const engineX = side * span
    box('transport-engine-nacelle-' + side + '-' + span, { width: 1.7, height: 1.55, depth: 3.8 }, new Vector3(engineX, 0.05, 0.8), dark)
    const hub = cylinder('transport-propeller-hub-' + side + '-' + span, 0.42, 0.6, new Vector3(engineX, 0.05, 3.0), body, Math.PI / 2)
    const rotor = new TransformNode('transport-propeller-' + side + '-' + span, scene)
    rotor.parent = root
    rotor.position.copyFrom(hub.position)
    for (let blade = 0; blade < 4; blade += 1) {
      const prop = box('transport-propeller-blade-' + side + '-' + span + '-' + blade,
        { width: 0.28, height: 0.14, depth: 3.3 }, new Vector3(0, 0, 0), dark)
      prop.parent = rotor
      prop.rotation.z = blade * Math.PI / 2
    }
    propellers.push(rotor)
    if (span === 5.2) {
      const wheel = cylinder('transport-main-wheel-' + side, 0.55, 1.05, new Vector3(engineX, -2.0, -1.0), dark, Math.PI / 2)
      wheel.rotation.z = Math.PI / 2
      const strut = cylinder('transport-landing-gear-' + side, 2.0, 0.16, new Vector3(engineX, -1.1, -1.0), dark)
      strut.rotation.z = side * -0.12
    }
  }
  const tailWheel = cylinder('transport-nose-wheel', 0.42, 0.78, new Vector3(0, -1.7, 8.2), dark, Math.PI / 2)
  tailWheel.rotation.z = Math.PI / 2
  box('transport-rear-ramp', { width: 2.6, height: 0.22, depth: 4.0 }, new Vector3(0, -1.45, -12.0), dark)
  box('transport-rear-ramp-door', { width: 2.8, height: 2.6, depth: 0.18 }, new Vector3(0, -0.05, -11.2), body)

  // Visible cabin opening, bench seats and aisle: a lightweight visual interior.
  box('transport-cabin-floor', { width: 2.5, height: 0.12, depth: 13.5 }, new Vector3(0, -0.72, -0.2), dark)
  for (let row = 0; row < 5; row += 1) {
    for (const side of [-1, 1]) {
      box('transport-seat-' + row + '-' + side, { width: 0.62, height: 0.55, depth: 0.72 },
        new Vector3(side * 0.82, -0.35, 4.2 - row * 2.1), body)
    }
  }
  const navLeft = box('transport-left-nav-light', { width: 0.18, height: 0.18, depth: 0.18 }, new Vector3(-15.5, 1.35, 0.7), light)
  const navRight = box('transport-right-nav-light', { width: 0.18, height: 0.18, depth: 0.18 }, new Vector3(15.5, 1.35, 0.7), glass)
  navLeft.material = light
  navRight.material = glass

  root.position.copyFrom(position)
  root.position.y = level2TerrainHeight(position.x, position.z) + 2.15
  root.rotation.y = 0

  let elapsed = 0
  const observer = scene.onBeforeRenderObservable.add(() => {
    if (root.isDisposed()) return
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05)
    elapsed += dt
    propellers.forEach((rotor, index) => { rotor.rotation.z += dt * (index ? -34 : 34) })
  })
  scene.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(observer)
    root.dispose(false, false)
    body.dispose(); dark.dispose(); glass.dispose(); light.dispose()
  })

  return {
    root,
    boardingPosition: new Vector3(position.x + 7, level2TerrainHeight(position.x + 7, position.z + 5), position.z + 5),
    cabinPosition: new Vector3(0, -0.15, 1.5),
    pilotPosition: new Vector3(0, -0.55, 7.2),
    setVisible(visible) { root.setEnabled(visible) },
    dispose() { root.dispose(false, false) },
  }
}
