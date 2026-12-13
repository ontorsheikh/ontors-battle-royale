import {
  Color3,
  DynamicTexture,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core'
import { level2TerrainHeight } from './level2Island'

function material(scene, name, color, emissive = Color3.Black(), specular = new Color3(0.35, 0.37, 0.4)) {
  const value = new StandardMaterial(name, scene)
  value.diffuseColor = color
  value.emissiveColor = emissive
  value.specularColor = specular
  value.specularPower = 72
  return value
}

export function createMilitaryTransportPlane(scene, position = new Vector3(0, 0, -8)) {
  // Keep the existing factory/API so the flight, boarding and landing systems
  // continue to work without changing their movement or collision logic.
  const root = new TransformNode('level-2-passenger-jet-root', scene)
  const white = material(scene, 'ontors-pearl-white-fuselage', new Color3(0.93, 0.96, 1.0), new Color3(0.10, 0.12, 0.16), new Color3(0.72, 0.78, 0.9))
  const belly = material(scene, 'ontors-deep-blue-undercarriage', new Color3(0.045, 0.10, 0.25))
  const wingMat = material(scene, 'ontors-ice-blue-wings', new Color3(0.38, 0.62, 0.91), new Color3(0.025, 0.055, 0.11), new Color3(0.7, 0.8, 1.0))
  const dark = material(scene, 'airliner-engine-dark', new Color3(0.075, 0.09, 0.105))
  const glass = material(scene, 'airliner-blue-glass', new Color3(0.025, 0.12, 0.18), new Color3(0.012, 0.04, 0.06))
  const trim = material(scene, 'ontors-electric-deep-blue-livery', new Color3(0.025, 0.16, 0.48), new Color3(0.015, 0.045, 0.13), new Color3(0.7, 0.8, 1.0))
  const red = material(scene, 'airliner-red-nav-light', new Color3(0.9, 0.045, 0.025), new Color3(0.7, 0.02, 0.01))
  const green = material(scene, 'airliner-green-nav-light', new Color3(0.025, 0.72, 0.2), new Color3(0.01, 0.35, 0.06))
  const parts = []
  const box = (name, size, at, mat, rotation = null) => {
    const mesh = MeshBuilder.CreateBox(name, size, scene)
    mesh.parent = root
    mesh.position.copyFrom(at)
    if (rotation) mesh.rotation.copyFrom(rotation)
    mesh.material = mat
    mesh.isPickable = false
    parts.push(mesh)
    return mesh
  }
  const cylinder = (name, height, diameter, at, mat, rotationX = Math.PI / 2, tessellation = 24) => {
    const mesh = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation }, scene)
    mesh.parent = root
    mesh.position.copyFrom(at)
    mesh.rotation.x = rotationX
    mesh.material = mat
    mesh.isPickable = false
    parts.push(mesh)
    return mesh
  }
  const sphere = (name, diameter, at, mat, scaling = null) => {
    const mesh = MeshBuilder.CreateSphere(name, { diameter, segments: 16 }, scene)
    mesh.parent = root
    mesh.position.copyFrom(at)
    if (scaling) mesh.scaling.copyFrom(scaling)
    mesh.material = mat
    mesh.isPickable = false
    parts.push(mesh)
    return mesh
  }

  // Pressurised passenger fuselage: forward direction is +Z, matching the old aircraft.
  const fuselage = cylinder('airliner-main-fuselage', 35, 3.75, new Vector3(0, 0, -0.1), white, Math.PI / 2, 32)
  // Keep the exterior fuselage fully opaque; cabin visibility is handled by the cockpit/cabin camera, not by making the aircraft shell transparent.
  fuselage.visibility = 1
  sphere('airliner-radome-nose', 3.7, new Vector3(0, 0, 17.0), white, new Vector3(0.78, 0.78, 1.55))
  sphere('airliner-tail-taper', 3.45, new Vector3(0, 0.02, -17.0), white, new Vector3(0.72, 0.72, 1.5))
  box('airliner-blue-belly-stripe', { width: 2.55, height: 0.16, depth: 25 }, new Vector3(0, -1.63, -0.1), trim)
  // Distinct glossy blue rear section, transitioning visually from the pearl-white nose/body.
  cylinder('ontors-blue-rear-fuselage-section', 9.2, 3.77, new Vector3(0, 0, -12.65), trim, Math.PI / 2, 32)
  box('airliner-cabin-floor', { width: 2.7, height: 0.14, depth: 24 }, new Vector3(0, -0.95, -0.3), belly)

  // Cockpit glazing and cockpit brow.
  box('airliner-cockpit-brow', { width: 2.55, height: 0.28, depth: 0.3 }, new Vector3(0, 1.28, 15.55), belly)
  for (const side of [-1, 1]) {
    const pane = box('airliner-cockpit-window-' + side, { width: 1.02, height: 0.78, depth: 0.13 },
      new Vector3(side * 0.56, 1.02, 15.48), glass)
    pane.rotation.z = side * -0.13
  }

  // Premium airline livery and readable brand name on both sides of the fuselage.
  const gold = material(scene, 'ontors-air-silver-blue-trim', new Color3(0.48, 0.75, 1.0), new Color3(0.08, 0.16, 0.28))
  for (const side of [-1, 1]) {
    box('ontors-air-gold-pinstripe-' + side, { width: 0.055, height: 0.09, depth: 23 },
      new Vector3(side * 1.86, -0.82, -0.2), gold)
    const logoTexture = new DynamicTexture('ontors-air-wordmark-texture-' + side, { width: 1024, height: 180 }, scene, true)
    logoTexture.hasAlpha = true
    const ctx = logoTexture.getContext()
    ctx.clearRect(0, 0, 1024, 180)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '900 104px Arial'
    ctx.shadowColor = 'rgba(4, 24, 54, 0.28)'
    ctx.shadowBlur = 8
    ctx.fillStyle = '#082b55'
    // Circular Bangladesh flag roundels sit at both ends of the wordmark.
    for (const x of [112, 912]) {
      ctx.beginPath()
      ctx.arc(x, 88, 66, 0, Math.PI * 2)
      ctx.fillStyle = '#006a4e'
      ctx.fill()
      ctx.lineWidth = 9
      ctx.strokeStyle = '#8ed5ff'
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, 88, 25, 0, Math.PI * 2)
      ctx.fillStyle = '#f42a41'
      ctx.fill()
    }
    ctx.fillText('ONTORS AIR', 512, 91)
    ctx.shadowBlur = 0
    ctx.fillStyle = '#8ed5ff'
    ctx.fillRect(220, 151, 584, 7)
    logoTexture.update()
    const logoMat = new StandardMaterial('ontors-air-wordmark-material-' + side, scene)
    logoMat.diffuseTexture = logoTexture
    logoMat.opacityTexture = logoTexture
    logoMat.useAlphaFromDiffuseTexture = true
    logoMat.backFaceCulling = false
    // The outward-facing plane rotations are opposite on the two sides.
    // Flip U only on the port side so ONTORS AIR reads left-to-right from outside on BOTH sides.
    logoTexture.uScale = side > 0 ? 1 : -1
    logoTexture.uOffset = side > 0 ? 0 : 1
    logoTexture.wrapU = 0
    logoMat.specularColor = new Color3(0.15, 0.17, 0.2)
    const logo = MeshBuilder.CreatePlane('ontors-air-wordmark-' + side, { width: 8.6, height: 1.42 }, scene)
    logo.parent = root
    // Place the wordmark clearly on the forward side, between the cockpit and wing, away from the wing and nose overlap.
    logo.position.set(side * 1.90, 0.28, 8.0)
    logo.rotation.y = side * Math.PI / 2
    logo.material = logoMat
    logo.isPickable = false
    parts.push(logo)
    scene.onDisposeObservable.add(() => { logoMat.dispose(); logoTexture.dispose() })
  }

  // Rows of passenger windows on both sides.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 22; row += 1) {
      const z = 11.4 - row * 1.02
      const window = box('airliner-passenger-window-' + side + '-' + row,
        { width: 0.075, height: 0.36, depth: 0.54 },
        new Vector3(side * 1.82, 0.42, z), glass)
      window.rotation.x = 0.03
    }
    // Passenger doors and emergency-exit outlines.
    for (const [index, z] of [12.2, 5.4, -7.2, -13.0].entries()) {
      box('airliner-door-frame-' + side + '-' + index, { width: 0.1, height: 1.55, depth: 0.9 },
        new Vector3(side * 1.82, 0.05, z), trim)
      box('airliner-door-glass-' + side + '-' + index, { width: 0.11, height: 0.45, depth: 0.3 },
        new Vector3(side * 1.89, 0.48, z + 0.12), glass)
    }
  }

  // Swept low-mounted wings, built as tapered sections rather than a single box.
  for (const side of [-1, 1]) {
    const wing = box('airliner-swept-wing-' + side, { width: 18.5, height: 0.42, depth: 7.2 },
      new Vector3(side * 9.0, -0.12, -0.8), wingMat)
    wing.rotation.y = side * -0.10
    wing.rotation.z = side * 0.015
    box('airliner-wingtip-' + side, { width: 1.4, height: 0.22, depth: 2.0 },
      new Vector3(side * 17.9, -0.04, -1.1), wingMat)
    box('airliner-flap-' + side, { width: 10.5, height: 0.12, depth: 1.15 },
      new Vector3(side * 8.6, -0.39, -3.25), belly)
    box('airliner-aileron-' + side, { width: 5.0, height: 0.1, depth: 0.75 },
      new Vector3(side * 14.0, -0.36, -3.45), trim)

    // Two under-wing turbofan nacelles with intake lips and fan faces.
    const engineX = side * 7.1
    const engineZ = 1.0
    cylinder('airliner-engine-nacelle-' + side, 5.6, 2.45,
      new Vector3(engineX, -1.25, engineZ), belly, Math.PI / 2, 28)
    cylinder('airliner-engine-intake-' + side, 0.24, 2.5,
      new Vector3(engineX, -1.25, engineZ + 2.82), wingMat, Math.PI / 2, 28)
    cylinder('airliner-engine-dark-intake-' + side, 0.12, 2.12,
      new Vector3(engineX, -1.25, engineZ + 2.96), dark, Math.PI / 2, 28)
    cylinder('airliner-engine-spinner-' + side, 0.3, 0.5,
      new Vector3(engineX, -1.25, engineZ + 3.04), wingMat, Math.PI / 2, 20)
    for (let blade = 0; blade < 10; blade += 1) {
      const angle = blade * Math.PI / 5
      const fanBlade = box('airliner-fan-blade-' + side + '-' + blade,
        { width: 0.12, height: 0.1, depth: 0.92 },
        new Vector3(engineX + Math.sin(angle) * 0.72, -1.25 + Math.cos(angle) * 0.72, engineZ + 3.1), wingMat)
      fanBlade.rotation.z = angle
    }
    cylinder('airliner-engine-exhaust-' + side, 0.18, 1.85,
      new Vector3(engineX, -1.25, engineZ - 2.88), dark, Math.PI / 2, 24)
    // Heavy-duty 737-style main landing gear with large upright twin wheels.
    box('airliner-main-gear-strut-' + side, { width: 0.28, height: 2.15, depth: 0.3 },
      new Vector3(side * 5.9, -1.48, -1.8), belly)
    box('airliner-main-gear-fork-' + side, { width: 1.25, height: 0.22, depth: 0.28 },
      new Vector3(side * 5.9, -2.35, -1.8), belly)
    for (const offset of [-0.43, 0.43]) {
      const wheelZ = -1.8 + offset
      const wheel = cylinder('airliner-main-wheel-' + side + '-' + offset, 0.52, 1.48,
        new Vector3(side * 5.9, -2.67, wheelZ), dark, 0, 32)
      wheel.rotation.z = Math.PI / 2
      const hub = cylinder('airliner-main-wheel-hub-' + side + '-' + offset, 0.55, 0.48,
        new Vector3(side * 5.9 + (side > 0 ? 0.27 : -0.27), -2.67, wheelZ), wingMat, 0, 24)
      hub.rotation.z = Math.PI / 2
    }
    box('airliner-navigation-light-' + side, { width: 0.22, height: 0.16, depth: 0.3 },
      new Vector3(side * 18.9, 0.02, -1.0), side < 0 ? red : green)
  }

  // Tailplane, vertical stabiliser and blue tail livery.
  box('airliner-horizontal-stabiliser', { width: 10.8, height: 0.28, depth: 3.1 },
    new Vector3(0, 1.45, -15.2), wingMat)
  const fin = box('airliner-vertical-tail-fin', { width: 0.55, height: 6.4, depth: 5.2 },
    new Vector3(0, 3.55, -15.5), trim)
  fin.rotation.x = -0.08
  box('airliner-tail-blue-mark', { width: 0.58, height: 2.3, depth: 2.0 },
    new Vector3(0, 5.1, -16.3), trim)
  box('airliner-tail-cone', { width: 0.9, height: 0.9, depth: 1.0 },
    new Vector3(0, 0.1, -18.2), belly)

  // Nose landing gear and twin wheels.
  box('airliner-nose-gear-strut', { width: 0.18, height: 1.6, depth: 0.18 },
    new Vector3(0, -1.55, 12.2), belly)
  for (const side of [-1, 1]) {
    const noseWheel = cylinder('airliner-nose-wheel-' + side, 0.4, 0.98,
      new Vector3(side * 0.34, -2.48, 12.2), dark, 0, 24)
    noseWheel.rotation.z = Math.PI / 2
    const noseHub = cylinder('airliner-nose-wheel-hub-' + side, 0.43, 0.34,
      new Vector3(side * 0.34 + (side > 0 ? 0.21 : -0.21), -2.48, 12.2), wingMat, 0, 20)
    noseHub.rotation.z = Math.PI / 2
  }

  // Small service details: static aerials, beacon and wing lights.
  sphere('airliner-top-beacon', 0.34, new Vector3(0, 2.0, -3.0), red)
  sphere('airliner-bottom-beacon', 0.28, new Vector3(0, -1.9, -3.0), red)
  box('airliner-left-wing-light', { width: 0.45, height: 0.14, depth: 0.22 },
    new Vector3(-17.7, 0.05, 1.2), red)
  box('airliner-right-wing-light', { width: 0.45, height: 0.14, depth: 0.22 },
    new Vector3(17.7, 0.05, 1.2), green)

  root.position.copyFrom(position)
  // Keep the large main wheels resting on the flat runway surface (not sunk into terrain).
  root.position.y = level2TerrainHeight(0, -8) + 3.57
  root.rotation.y = 0

  root.metadata = { aircraftType: 'passenger-jet', model: 'ONTORS AIR blue-white twin-engine passenger jet', livery: 'pearl white front fuselage with glossy blue rear and wings' }

  scene.onDisposeObservable.add(() => {
    if (!root.isDisposed()) root.dispose(false, false)
    white.dispose()
    belly.dispose()
    wingMat.dispose()
    dark.dispose()
    glass.dispose()
    trim.dispose()
    red.dispose()
    green.dispose()
    gold.dispose()
  })

  return {
    root,
    boardingPosition: new Vector3(position.x + 7, level2TerrainHeight(position.x + 7, position.z + 5), position.z + 5),
    cabinPosition: new Vector3(0, -0.15, 1.5),
    pilotPosition: new Vector3(0, -0.55, 13.2),
    setVisible(visible) { root.setEnabled(visible) },
    dispose() { root.dispose(false, false) },
  }
}
