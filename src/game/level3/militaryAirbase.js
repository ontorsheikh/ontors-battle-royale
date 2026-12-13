import { Color3, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'

const BASE_RADIUS = 230
const TERRAIN_SIZE = 620

function mat(scene, name, color, emissive = Color3.Black(), specular = 0.18) {
  const value = new StandardMaterial(name, scene)
  value.diffuseColor = color
  value.emissiveColor = emissive
  value.specularColor = new Color3(specular, specular, specular)
  value.specularPower = 48
  return value
}

function box(scene, name, size, position, material, options = {}) {
  const mesh = MeshBuilder.CreateBox(name, size, scene)
  mesh.position.copyFrom(position)
  mesh.material = material
  mesh.isPickable = options.blocksShot === true
  if (options.blocksShot) mesh.metadata = { blocksShot: true, airbaseCover: true }
  return mesh
}

function cylinder(scene, name, height, diameter, position, material, tessellation = 12) {
  const mesh = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation }, scene)
  mesh.position.copyFrom(position)
  mesh.material = material
  mesh.isPickable = false
  return mesh
}

export function level3TerrainHeight() {
  return -3.4
}

function createGround(scene, materials) {
  const ground = MeshBuilder.CreateGround('level-3-airbase-terrain', {
    width: TERRAIN_SIZE, height: TERRAIN_SIZE, subdivisions: 2,
  }, scene)
  ground.position.y = level3TerrainHeight()
  ground.material = materials.ground
  ground.isPickable = false

  const apron = MeshBuilder.CreateGround('airbase-concrete-apron', {
    width: 190, height: 210, subdivisions: 1,
  }, scene)
  apron.position.set(0, -3.25, -8)
  apron.material = materials.concrete
  apron.isPickable = false
}

function createRunway(scene, materials) {
  // Long north-south runway with a clear approach corridor at both ends.
  const runway = MeshBuilder.CreateGround('level-3-primary-runway', {
    width: 42, height: 270, subdivisions: 1,
  }, scene)
  runway.position.set(0, -3.12, -5)
  runway.material = materials.asphalt
  runway.isPickable = false

  const center = box(scene, 'runway-centerline', { width: 0.42, height: 0.035, depth: 220 },
    new Vector3(0, -3.08, -5), materials.paint)
  center.isPickable = false

  for (const z of [-125, -105, -85, 75, 95, 115]) {
    for (const side of [-1, 1]) {
      box(scene, 'runway-threshold-mark', { width: 1.3, height: 0.04, depth: 11 },
        new Vector3(side * (5 + (Math.abs(z) % 3) * 2), -3.07, z), materials.paint)
    }
  }

  // Taxiway links the runway to the apron without placing buildings in the flight path.
  const taxiway = MeshBuilder.CreateGround('airbase-taxiway', {
    width: 16, height: 105, subdivisions: 1,
  }, scene)
  taxiway.position.set(29, -3.1, -18)
  taxiway.material = materials.asphalt
  taxiway.isPickable = false
  box(scene, 'taxiway-edge-left', { width: 0.22, height: 0.035, depth: 100 },
    new Vector3(21.2, -3.06, -18), materials.paint)
  box(scene, 'taxiway-edge-right', { width: 0.22, height: 0.035, depth: 100 },
    new Vector3(36.8, -3.06, -18), materials.paint)
}

function createHangar(scene, materials, x, z, index) {
  // Large steel hangar, positioned well away from runway and approach lanes.
  const width = 42
  const depth = 34
  box(scene, 'airbase-hangar-' + index, { width, height: 13, depth },
    new Vector3(x, 3.1, z), materials.hangar, { blocksShot: true })
  box(scene, 'hangar-front-opening-' + index, { width: 28, height: 8.5, depth: 0.35 },
    new Vector3(x, 0.85, z + depth / 2 + 0.2), materials.darkGlass)
  box(scene, 'hangar-roof-ridge-' + index, { width: width + 2, height: 0.7, depth: 1.4 },
    new Vector3(x, 10.0, z), materials.trim)
  for (const side of [-1, 1]) {
    box(scene, 'hangar-side-support-' + index + '-' + side, { width: 1.1, height: 13.5, depth: 1.1 },
      new Vector3(x + side * 19.5, 3.1, z + 17), materials.trim, { blocksShot: true })
  }
  // Hangar apron and low protective barriers.
  box(scene, 'hangar-apron-' + index, { width: 54, height: 0.18, depth: 25 },
    new Vector3(x, -3.15, z + 29), materials.concrete)
}

function createControlTower(scene, materials) {
  box(scene, 'airbase-control-tower-base', { width: 16, height: 17, depth: 16 },
    new Vector3(92, 5.1, -70), materials.concrete, { blocksShot: true })
  box(scene, 'airbase-control-tower-glass', { width: 20, height: 5.5, depth: 20 },
    new Vector3(92, 16.1, -70), materials.darkGlass, { blocksShot: true })
  box(scene, 'airbase-control-tower-roof', { width: 22, height: 1.1, depth: 22 },
    new Vector3(92, 19.4, -70), materials.trim)
  cylinder(scene, 'tower-antenna', 8, 0.18, new Vector3(92, 24, -70), materials.trim, 8)
  for (const x of [86, 98]) {
    box(scene, 'tower-window-frame-' + x, { width: 0.22, height: 5.7, depth: 20.2 },
      new Vector3(x, 16.1, -70), materials.trim)
  }
}

function createDefensiveCover(scene, materials) {
  const positions = [
    [-118, -78], [-92, 38], [-52, 96], [65, 105], [118, 42],
    [145, -28], [118, -142], [-118, -150], [-55, -178], [58, 175],
    [165, 145], [-165, 105], [-175, -42], [10, 205],
  ]
  positions.forEach(([x, z], index) => {
    box(scene, 'airbase-defensive-barrier-' + index, { width: 10, height: 2.1, depth: 2.4 },
      new Vector3(x, -2.25, z), materials.barrier, { blocksShot: true })
    if (index % 2 === 0) {
      box(scene, 'airbase-ammo-crate-' + index, { width: 2.2, height: 1.8, depth: 2.2 },
        new Vector3(x + 6, -2.5, z + 2), materials.crate, { blocksShot: true })
    }
  })
}

function createStaticAircraft(scene, materials) {
  // Lightweight low-poly silhouettes: decorative only, not animated or collidable.
  const aircraft = [
    [-68, -40, 0.35], [72, 18, -0.5], [112, -128, Math.PI],
  ]
  aircraft.forEach(([x, z, yaw], index) => {
    const root = box(scene, 'airbase-static-fighter-body-' + index,
      { width: 2.8, height: 2.1, depth: 17 }, new Vector3(x, -2.35, z), materials.aircraft)
    root.rotation.y = yaw
    const wings = box(scene, 'airbase-static-fighter-wings-' + index,
      { width: 19, height: 0.45, depth: 4.2 }, Vector3.Zero(), materials.aircraft)
    wings.parent = root
    wings.position.set(0, 0.55, -1)
    const tail = box(scene, 'airbase-static-fighter-tail-' + index,
      { width: 7.5, height: 0.35, depth: 2.3 }, Vector3.Zero(), materials.trim)
    tail.parent = root
    tail.position.set(0, 1.1, -6.2)
    const fin = box(scene, 'airbase-static-fighter-fin-' + index,
      { width: 0.35, height: 3.2, depth: 3.8 }, Vector3.Zero(), materials.aircraft)
    fin.parent = root
    fin.position.set(0, 2.1, -6.2)
  })
}

function createPerimeter(scene, materials) {
  for (let index = 0; index < 34; index += 1) {
    const z = -230 + index * 14
    if (index % 2 === 0) {
      cylinder(scene, 'airbase-perimeter-light-' + index, 7, 0.18,
        new Vector3(-215, 0.1, z), materials.trim, 8)
      cylinder(scene, 'airbase-perimeter-light-right-' + index, 7, 0.18,
        new Vector3(215, 0.1, z), materials.trim, 8)
    }
  }
  // Low perimeter wall segments give cover without blocking the runway approach.
  for (let index = 0; index < 18; index += 1) {
    const x = -205 + index * 24
    box(scene, 'airbase-perimeter-wall-' + index, { width: 18, height: 2.4, depth: 2 },
      new Vector3(x, -2.2, -220), materials.barrier, { blocksShot: true })
    box(scene, 'airbase-perimeter-wall-south-' + index, { width: 18, height: 2.4, depth: 2 },
      new Vector3(x, -2.2, 220), materials.barrier, { blocksShot: true })
  }
}

export function createLevel3Airbase(scene) {
  const materials = {
    ground: mat(scene, 'airbase-ground-material', new Color3(0.25, 0.29, 0.25)),
    concrete: mat(scene, 'airbase-concrete-material', new Color3(0.43, 0.46, 0.46)),
    asphalt: mat(scene, 'airbase-runway-asphalt', new Color3(0.105, 0.12, 0.135)),
    paint: mat(scene, 'airbase-runway-paint', new Color3(0.94, 0.94, 0.86), new Color3(0.12, 0.12, 0.1)),
    hangar: mat(scene, 'airbase-hangar-steel', new Color3(0.31, 0.36, 0.37)),
    trim: mat(scene, 'airbase-military-trim', new Color3(0.19, 0.25, 0.27)),
    darkGlass: mat(scene, 'airbase-control-glass', new Color3(0.025, 0.11, 0.15), new Color3(0.012, 0.035, 0.045)),
    barrier: mat(scene, 'airbase-defensive-concrete', new Color3(0.34, 0.36, 0.34)),
    crate: mat(scene, 'airbase-ammo-crate', new Color3(0.25, 0.29, 0.19)),
    aircraft: mat(scene, 'airbase-fighter-grey', new Color3(0.39, 0.44, 0.47)),
  }

  createGround(scene, materials)
  createRunway(scene, materials)
  createHangar(scene, materials, -115, -62, 1)
  createHangar(scene, materials, -115, 12, 2)
  createHangar(scene, materials, 145, 80, 3)
  createControlTower(scene, materials)
  createDefensiveCover(scene, materials)
  createStaticAircraft(scene, materials)
  createPerimeter(scene, materials)

  const enemySpawnPoints = [
    [-165, -135], [-145, -10], [-128, 75], [-82, 130], [-30, 155],
    [55, 150], [120, 145], [170, 105], [178, 20], [165, -75],
    [120, -160], [35, -185], [-55, -190], [-150, -180], [0, 205],
    [195, 185], [-195, 160], [205, -145], [-205, -65], [72, -105],
    [-72, 35], [35, 65], [145, -15], [-175, 40], [5, -145],
  ].map(([x, z]) => new Vector3(x, level3TerrainHeight(), z))

  // Keep player movement and enemy pathing out of solid airbase structures.
  const obstacles = [
    { x: -115, z: -62, halfWidth: 22, halfDepth: 18 },
    { x: -115, z: 12, halfWidth: 22, halfDepth: 18 },
    { x: 145, z: 80, halfWidth: 22, halfDepth: 18 },
    { x: 92, z: -70, halfWidth: 12, halfDepth: 12 },
    { x: -68, z: -40, halfWidth: 7, halfDepth: 10 },
    { x: 72, z: 18, halfWidth: 7, halfDepth: 10 },
    { x: 112, z: -128, halfWidth: 7, halfDepth: 10 },
    ...[
      [-118, -78], [-92, 38], [-52, 96], [65, 105], [118, 42],
      [145, -28], [118, -142], [-118, -150], [-55, -178], [58, 175],
      [165, 145], [-165, 105], [-175, -42], [10, 205],
    ].map(([x, z]) => ({ x, z, halfWidth: 6, halfDepth: 2.8 })),
  ]

  return {
    level: 3,
    name: 'Military Airbase Battle',
    spawnPosition: new Vector3(18, level3TerrainHeight(), 145),
    enemySpawnPoints,
    treePoints: [],
    obstacles,
    pickups: [],
    mapRadius: BASE_RADIUS,
    runway: { x: 0, z: -5, width: 42, length: 270 },
  }
}
