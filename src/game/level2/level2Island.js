import {
  Color3,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  VertexData,
  Vector3,
} from '@babylonjs/core'

const CITY_RADIUS = 250
const TERRAIN_SIZE = 580
const SEGMENTS = 80

const clamp = value => Math.max(0, Math.min(1, value))
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t) }

export function level2TerrainHeight(x, z) {
  const edge = smooth((CITY_RADIUS + 24 - Math.hypot(x, z)) / 42)
  const variation = 0.22 * Math.sin(x * 0.035) * Math.cos(z * 0.031)
  return -3.6 + edge * (3.75 + variation)
}

function makeMaterial(scene, name, color, emissive = Color3.Black()) {
  const value = new StandardMaterial(name, scene)
  value.diffuseColor = color
  value.emissiveColor = emissive
  value.specularColor = new Color3(0.16, 0.17, 0.18)
  return value
}

function createTerrain(scene) {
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
      const variation = Math.sin(x * 0.11 + z * 0.07) * 0.018
      colors.push(0.24 + variation, 0.31 + variation, 0.24 + variation, 1)
      if (row < SEGMENTS && column < SEGMENTS) {
        const a = row * (SEGMENTS + 1) + column
        const b = a + 1
        const c = a + SEGMENTS + 1
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }

  const mesh = new Mesh('level-2-city-terrain', scene)
  const data = new VertexData()
  data.positions = positions
  data.indices = indices
  data.colors = colors
  const normals = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.normals = normals
  data.applyToMesh(mesh)
  mesh.useVertexColors = true
  mesh.material = makeMaterial(scene, 'city-ground-material', Color3.White())
  mesh.isPickable = false
}

function createRoad(scene, name, x, z, width, depth, material) {
  const road = MeshBuilder.CreateGround(name, { width, height: depth, subdivisions: 1 }, scene)
  road.position.set(x, level2TerrainHeight(x, z) + 0.08, z)
  road.material = material
  road.isPickable = false
  return road
}

function createCityAirport(scene) {
  const asphalt = makeMaterial(scene, 'city-airport-asphalt', new Color3(0.19, 0.21, 0.22))
  const paint = makeMaterial(scene, 'city-airport-markings', new Color3(0.91, 0.89, 0.78))
  const runway = MeshBuilder.CreateGround('level-2-city-airport-runway', {
    width: 34, height: 178, subdivisions: 1,
  }, scene)
  runway.position.set(0, level2TerrainHeight(0, -8) + 0.16, -8)
  runway.material = asphalt
  runway.isPickable = false

  for (let z = -88; z <= 72; z += 16) {
    const dash = MeshBuilder.CreateBox('city-runway-centre-' + z, {
      width: 0.48, height: 0.035, depth: 7,
    }, scene)
    dash.position.set(0, runway.position.y + 0.025, z)
    dash.material = paint
    dash.isPickable = false
  }

  const terminal = MeshBuilder.CreateBox('city-airport-terminal', {
    width: 25, height: 8, depth: 15,
  }, scene)
  terminal.position.set(43, level2TerrainHeight(43, -48) + 4, -48)
  terminal.material = makeMaterial(scene, 'airport-terminal-concrete', new Color3(0.43, 0.47, 0.49))
  terminal.isPickable = false

  const glass = MeshBuilder.CreateBox('city-airport-terminal-glass', {
    width: 25.2, height: 3.1, depth: 0.18,
  }, scene)
  glass.position.set(43, terminal.position.y + 0.5, -40.42)
  glass.material = makeMaterial(scene, 'airport-terminal-glass', new Color3(0.045, 0.17, 0.22), new Color3(0.012, 0.035, 0.045))
  glass.isPickable = false
}

function createCityBuildings(scene) {
  const concrete = [
    makeMaterial(scene, 'city-building-concrete-a', new Color3(0.42, 0.45, 0.47)),
    makeMaterial(scene, 'city-building-concrete-b', new Color3(0.55, 0.54, 0.49)),
    makeMaterial(scene, 'city-building-concrete-c', new Color3(0.31, 0.36, 0.4)),
    makeMaterial(scene, 'city-building-concrete-d', new Color3(0.63, 0.62, 0.56)),
  ]
  const glass = makeMaterial(scene, 'city-building-window-glass', new Color3(0.055, 0.16, 0.21), new Color3(0.012, 0.028, 0.04))
  const roof = makeMaterial(scene, 'city-rooftop-equipment', new Color3(0.22, 0.25, 0.27))
  const buildings = [
    [-92, 82, 22, 32, 19], [-55, 112, 20, 43, 20], [-8, 125, 25, 55, 22],
    [43, 118, 22, 38, 20], [88, 91, 25, 48, 23], [133, 53, 20, 30, 19],
    [-133, 30, 21, 27, 20], [-91, 25, 26, 36, 22], [-48, 48, 20, 28, 18],
    [45, 54, 27, 34, 22], [91, 30, 20, 26, 18], [137, 5, 24, 42, 20],
    [-142, -43, 20, 32, 20], [-97, -67, 24, 45, 20], [-54, -103, 22, 31, 19],
    [91, -87, 24, 35, 20], [137, -54, 22, 46, 20], [174, 5, 19, 29, 18],
    [-175, 92, 18, 24, 18], [178, 112, 20, 35, 20], [-174, -112, 22, 34, 19],
    [177, -118, 24, 40, 20], [-8, 184, 28, 52, 24], [48, 183, 25, 42, 22],
  ]

  buildings.forEach(([x, z, width, height, depth], index) => {
    // Keep a wide, obstacle-free flight corridor around the runway.
    // The passenger jet has a wide wingspan, so buildings must stay well
    // outside the approach, take-off and low-altitude manoeuvring area.
    if (Math.abs(x) < 68 && z > -220 && z < 220) return

    const groundY = level2TerrainHeight(x, z)
    const body = MeshBuilder.CreateBox('city-building-' + index, {
      width, height, depth,
    }, scene)
    body.position.set(x, groundY + height / 2, z)
    body.material = concrete[index % concrete.length]
    body.isPickable = true
    body.metadata = { blocksShot: true, cityBuilding: true }

    const floors = Math.max(2, Math.floor(height / 4.2))
    const columns = Math.max(2, Math.floor(width / 5))
    for (let floor = 0; floor < floors; floor += 1) {
      for (let column = 0; column < columns; column += 1) {
        const pane = MeshBuilder.CreateBox('city-window-' + index + '-' + floor + '-' + column, {
          width: 1.65, height: 1.35, depth: 0.09,
        }, scene)
        pane.position.set(
          x - width / 2 + (column + 0.5) * width / columns,
          groundY + 2.1 + floor * (height - 3) / floors,
          z - depth / 2 - 0.055,
        )
        pane.material = glass
        pane.isPickable = false
      }
    }

    const rooftop = MeshBuilder.CreateBox('city-rooftop-unit-' + index, {
      width: width * 0.34, height: 1.2, depth: depth * 0.3,
    }, scene)
    rooftop.position.set(x + width * 0.18, groundY + height + 0.6, z)
    rooftop.material = roof
    rooftop.isPickable = false
  })
}

function createStreetNetwork(scene) {
  const asphalt = makeMaterial(scene, 'city-road-asphalt', new Color3(0.105, 0.12, 0.135))
  const sidewalk = makeMaterial(scene, 'city-sidewalk-concrete', new Color3(0.43, 0.45, 0.43))
  const line = makeMaterial(scene, 'city-road-lane-markings', new Color3(0.83, 0.78, 0.58))
  const roadsX = [-160, -72, 18, 112, 178]
  const roadsZ = [-145, -12, 72, 158]
  roadsX.forEach((x, index) => {
    if (Math.abs(x) < 22) return
    createRoad(scene, 'city-street-x-' + index, x, 0, 12, 470, asphalt)
    for (const side of [-7.5, 7.5]) {
      createRoad(scene, 'city-sidewalk-x-' + index + '-' + side, x + side, 0, 2.8, 470, sidewalk)
    }
  })
  roadsZ.forEach((z, index) => {
    createRoad(scene, 'city-street-z-' + index, 0, z, 470, 12, asphalt)
    for (const side of [-7.5, 7.5]) {
      createRoad(scene, 'city-sidewalk-z-' + index + '-' + side, 0, z + side, 470, 2.8, sidewalk)
    }
  })
  for (let z = -210; z <= 210; z += 28) {
    if (Math.abs(z + 8) < 95) continue
    const dash = MeshBuilder.CreateBox('city-road-dash-' + z, {
      width: 0.22, height: 0.035, depth: 5,
    }, scene)
    dash.position.set(28, level2TerrainHeight(28, z) + 0.16, z)
    dash.material = line
    dash.isPickable = false
  }
}

function createStreetFurniture(scene) {
  const poleMaterial = makeMaterial(scene, 'city-streetlight-metal', new Color3(0.17, 0.2, 0.22))
  const lampMaterial = makeMaterial(scene, 'city-streetlight-lamp', new Color3(0.85, 0.78, 0.57), new Color3(0.22, 0.17, 0.09))
  const treeMaterial = makeMaterial(scene, 'city-tree-foliage', new Color3(0.12, 0.28, 0.16))
  const trunkMaterial = makeMaterial(scene, 'city-tree-trunk', new Color3(0.25, 0.17, 0.11))
  for (let index = 0; index < 26; index += 1) {
    const z = -190 + index * 15
    const x = index % 2 ? 25 : -25
    if (Math.abs(z + 8) < 85) continue
    const pole = MeshBuilder.CreateCylinder('city-light-pole-' + index, {
      height: 6.5, diameter: 0.16, tessellation: 6,
    }, scene)
    pole.position.set(x, level2TerrainHeight(x, z) + 3.25, z)
    pole.material = poleMaterial
    pole.isPickable = false
    const lamp = MeshBuilder.CreateBox('city-light-head-' + index, {
      width: 0.65, height: 0.18, depth: 0.32,
    }, scene)
    lamp.position.set(x + 0.35, pole.position.y + 3.1, z)
    lamp.material = lampMaterial
    lamp.isPickable = false
  }
  for (let index = 0; index < 48; index += 1) {
    const angle = index * 2.399963
    const radius = 118 + (index % 5) * 15
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    if (Math.abs(x) < 35 || Math.abs(z) < 20) continue
    const trunk = MeshBuilder.CreateCylinder('city-tree-trunk-' + index, {
      height: 3.2, diameter: 0.42, tessellation: 6,
    }, scene)
    trunk.position.set(x, level2TerrainHeight(x, z) + 1.6, z)
    trunk.material = trunkMaterial
    trunk.isPickable = false
    const crown = MeshBuilder.CreateSphere('city-tree-crown-' + index, {
      diameter: 4.2, segments: 5,
    }, scene)
    crown.position.set(x, level2TerrainHeight(x, z) + 4.1, z)
    crown.material = treeMaterial
    crown.isPickable = false
  }
}

export function createLevel2Island(scene) {
  createTerrain(scene)
  createStreetNetwork(scene)
  createCityBuildings(scene)
  createStreetFurniture(scene)
  createCityAirport(scene)

  const enemySpawnPoints = []
  const lanes = [
    [-122, -95], [-80, -45], [-30, 18], [70, 30], [120, -20],
    [-120, 95], [-70, 145], [20, 165], [90, 145], [150, 90],
  ]
  for (let index = 0; index < 45; index += 1) {
    const lane = lanes[index % lanes.length]
    const offset = Math.floor(index / lanes.length)
    const x = lane[0] + ((offset % 3) - 1) * 5
    const z = lane[1] + Math.floor(offset / 3) * 6
    enemySpawnPoints.push(new Vector3(x, level2TerrainHeight(x, z), z))
  }

  return {
    level: 2,
    name: 'Modern City',
    spawnPosition: new Vector3(5, level2TerrainHeight(5, 105), 105),
    enemySpawnPoints,
    treePoints: [],
    obstacles: [],
    pickups: [],
    mapRadius: CITY_RADIUS,
    runway: { x: 0, z: -8, width: 34, length: 178 },
  }
}
