import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core'

const ISLAND_RADIUS = 250
const TERRAIN_SIZE = 580
const SEGMENTS = 112

const clamp = value => Math.max(0, Math.min(1, value))
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t) }

export function level2TerrainHeight(x, z) {
  const radius = Math.hypot(x, z)
  const coast = smooth((ISLAND_RADIUS + 18 - radius) / 48)
  const mesaA = 15 * Math.exp(-(((x + 76) ** 2) / 2400 + ((z + 42) ** 2) / 3300))
  const mesaB = 11 * Math.exp(-(((x - 92) ** 2) / 2800 + ((z - 54) ** 2) / 2200))
  const ridge = 8 * Math.exp(-(((x + 8) ** 2) / 1800 + ((z - 132) ** 2) / 2500))
  const dunes = 1.2 * Math.sin(x * 0.038 + z * 0.021) * Math.cos(z * 0.047)
  return -3.6 + coast * (4.1 + mesaA + mesaB + ridge + dunes)
}

function material(scene, name, color, emissive = Color3.Black()) {
  const value = new StandardMaterial(name, scene)
  value.diffuseColor = color
  value.emissiveColor = emissive
  value.specularColor = new Color3(0.08, 0.075, 0.06)
  return value
}

function createLevel2Terrain(scene) {
  const positions = []
  const colors = []
  const indices = []
  const step = TERRAIN_SIZE / SEGMENTS

  for (let row = 0; row <= SEGMENTS; row += 1) {
    const z = -TERRAIN_SIZE / 2 + row * step
    for (let column = 0; column <= SEGMENTS; column += 1) {
      const x = -TERRAIN_SIZE / 2 + column * step
      const y = level2TerrainHeight(x, z)
      positions.push(x, y, z)
      const noise = Math.sin(x * 0.12 + z * 0.08) * 0.025
      if (y > 13) colors.push(0.39 + noise, 0.35 + noise, 0.27 + noise, 1)
      else if (Math.hypot(x, z) > 218) colors.push(0.58, 0.48, 0.32, 1)
      else if (x < -45 && z < 30) colors.push(0.24 + noise, 0.31 + noise, 0.19 + noise, 1)
      else if (x > 45 && z > 30) colors.push(0.43 + noise, 0.35 + noise, 0.21 + noise, 1)
      else colors.push(0.36 + noise, 0.34 + noise, 0.24 + noise, 1)
      if (row < SEGMENTS && column < SEGMENTS) {
        const a = row * (SEGMENTS + 1) + column
        const b = a + 1
        const c = a + SEGMENTS + 1
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }

  const terrain = MeshBuilder.CreateGround('level-2-desert-island', {
    width: TERRAIN_SIZE, height: TERRAIN_SIZE, subdivisions: SEGMENTS,
  }, scene)
  terrain.dispose()
  const mesh = new (awaitableMesh())('level-2-terrain-mesh', scene)
  mesh.setVerticesData('position', positions)
  mesh.setIndices(indices)
  mesh.setVerticesData('color', colors)
  const normals = []
  const { VertexData } = requireBabylonVertexData()
  VertexData.ComputeNormals(positions, indices, normals)
  mesh.setVerticesData('normal', normals)
  mesh.useVertexColors = true
  mesh.isPickable = false
  const ground = material(scene, 'level-2-sand-material', Color3.White())
  mesh.material = ground

  const ocean = MeshBuilder.CreateGround('level-2-ocean', { width: 620, height: 620, subdivisions: 32 }, scene)
  ocean.position.y = -3.15
  ocean.isPickable = false
  ocean.material = material(scene, 'level-2-water-material', new Color3(0.035, 0.19, 0.23), new Color3(0.012, 0.045, 0.055))
}

function awaitableMesh() {
  // Keep Babylon's Mesh constructor local to this module without extra scene helpers.
  return MeshBuilder.CreateGround.prototype.constructor
}

function requireBabylonVertexData() {
  return { VertexData: globalThis.__BABYLON_VERTEX_DATA__ }
}

function createBase(scene) {
  const concrete = material(scene, 'level-2-runway-concrete', new Color3(0.25, 0.27, 0.26))
  const stripe = material(scene, 'level-2-runway-markings', new Color3(0.86, 0.84, 0.72))
  const metal = material(scene, 'level-2-base-metal', new Color3(0.19, 0.23, 0.22))
  const glass = material(scene, 'level-2-base-glass', new Color3(0.055, 0.15, 0.18), new Color3(0.015, 0.045, 0.05))
  const runway = MeshBuilder.CreateGround('level-2-military-runway', { width: 34, height: 178, subdivisions: 1 }, scene)
  runway.position.set(0, level2TerrainHeight(0, -8) + 0.16, -8)
  runway.material = concrete
  runway.isPickable = false
  for (let z = -88; z <= 72; z += 16) {
    const dash = MeshBuilder.CreateBox('runway-centre-mark-' + z, { width: 0.48, height: 0.035, depth: 7 }, scene)
    dash.position.set(0, level2TerrainHeight(0, z) + 0.19, z)
    dash.material = stripe
    dash.isPickable = false
  }

  const hangar = MeshBuilder.CreateBox('level-2-airbase-hangar', { width: 28, height: 9, depth: 19 }, scene)
  hangar.position.set(-43, level2TerrainHeight(-43, -42) + 4.5, -42)
  hangar.material = metal
  hangar.isPickable = false
  const hangarDoor = MeshBuilder.CreateBox('hangar-open-door', { width: 15, height: 7.1, depth: 0.22 }, scene)
  hangarDoor.position.set(-43, level2TerrainHeight(-43, -42) + 3.6, -32.4)
  hangarDoor.material = glass
  hangarDoor.isPickable = false

  for (let index = 0; index < 4; index += 1) {
    const tower = MeshBuilder.CreateBox('level-2-watchtower-' + index, { width: 3.2, height: 7, depth: 3.2 }, scene)
    const x = index % 2 ? 102 : -102
    const z = index < 2 ? -104 : 108
    tower.position.set(x, level2TerrainHeight(x, z) + 3.5, z)
    tower.material = metal
    tower.isPickable = false
    const cabin = MeshBuilder.CreateBox('level-2-watchtower-cabin-' + index, { width: 5.2, height: 2.4, depth: 5.2 }, scene)
    cabin.position.set(x, tower.position.y + 4.6, z)
    cabin.material = glass
    cabin.isPickable = false
  }

  for (let index = 0; index < 24; index += 1) {
    const angle = index * Math.PI * 2 / 24
    const radius = 35 + (index % 3) * 4
    const x = Math.cos(angle) * radius
    const z = 88 + Math.sin(angle) * radius
    const crate = MeshBuilder.CreateBox('level-2-supply-crate-' + index, { width: 1.4, height: 1.1, depth: 1.3 }, scene)
    crate.position.set(x, level2TerrainHeight(x, z) + 0.55, z)
    crate.rotation.y = angle
    crate.material = index % 2 ? metal : concrete
    crate.isPickable = false
  }
}

function createDesertVegetation(scene) {
  const trunk = material(scene, 'level-2-palm-trunk', new Color3(0.28, 0.19, 0.11))
  const leaf = material(scene, 'level-2-palm-leaf', new Color3(0.15, 0.27, 0.16))
  let seed = 240219
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let index = 0; index < 78; index += 1) {
    const angle = random() * Math.PI * 2
    const radius = 72 + random() * 145
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    if (Math.abs(x) < 25 && z > -100 && z < 80) continue
    const height = 3.8 + random() * 2.4
    const stem = MeshBuilder.CreateCylinder('level-2-palm-trunk-' + index, {
      height, diameterTop: 0.2, diameterBottom: 0.42, tessellation: 5,
    }, scene)
    stem.position.set(x, level2TerrainHeight(x, z) + height / 2, z)
    stem.rotation.z = (random() - 0.5) * 0.18
    stem.material = trunk
    stem.isPickable = false
    for (let frond = 0; frond < 5; frond += 1) {
      const branch = MeshBuilder.CreateBox('level-2-palm-frond-' + index + '-' + frond, {
        width: 0.22, height: 0.12, depth: 3.4,
      }, scene)
      branch.position.set(x, stem.position.y + height * 0.48, z)
      branch.rotation.y = frond * Math.PI * 2 / 5
      branch.rotation.x = -0.28
      branch.material = leaf
      branch.isPickable = false
    }
  }
}

export function createLevel2Island(scene) {
  createLevel2Terrain(scene)
  createBase(scene)
  createDesertVegetation(scene)
  const enemySpawnPoints = []
  for (let index = 0; index < 45; index += 1) {
    const angle = index * 2.399963
    const radius = 68 + (index % 9) * 15
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    enemySpawnPoints.push(new Vector3(x, level2TerrainHeight(x, z), z))
  }
  return {
    level: 2,
    name: 'Operation Sandstorm',
    spawnPosition: new Vector3(5, level2TerrainHeight(5, 105), 105),
    enemySpawnPoints,
    obstacles: [],
    pickups: [],
    mapRadius: ISLAND_RADIUS,
  }
}
