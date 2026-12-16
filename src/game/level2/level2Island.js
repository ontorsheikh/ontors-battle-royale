import '@babylonjs/loaders/glTF'

import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  VertexData,
  Vector3,
} from '@babylonjs/core'

const CITY_RADIUS = 850
const TERRAIN_SIZE = 1800
const DEFAULT_SEGMENTS = 112

const clamp = value => Math.max(0, Math.min(1, value))
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t) }

export function level2TerrainHeight(x, z) {
  const edge = smooth((CITY_RADIUS + 42 - Math.hypot(x, z)) / 78)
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


function createNaturalGroundTexture(scene, quality, name) {
  const size = Math.min(512, Math.max(256, quality.textureSize ?? 256))
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, false)
  const context = texture.getContext()
  context.fillStyle = '#e7ecd9'
  context.fillRect(0, 0, size, size)

  let seed = 73191
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Subtle grass blades and soil flecks; one small texture, no extra 3D meshes.
  for (let i = 0; i < 14000; i += 1) {
    const x = random() * size
    const y = random() * size
    const shade = Math.floor(105 + random() * 115)
    const alpha = 0.035 + random() * 0.10
    context.fillStyle = `rgba(${shade - 12},${shade},${shade - 24},${alpha})`
    context.fillRect(x, y, 1, 1 + random() * 3)
  }
  for (let i = 0; i < 700; i += 1) {
    const x = random() * size
    const y = random() * size
    context.fillStyle = `rgba(105,88,61,${0.035 + random() * 0.07})`
    context.fillRect(x, y, 1 + random() * 2, 1 + random() * 2)
  }

  texture.update()
  texture.wrapU = 1
  texture.wrapV = 1
  texture.anisotropicFilteringLevel = 2
  return texture
}

function createTerrain(scene, quality = {}) {
  const positions = []
  const colors = []
  const uvs = []
  const indices = []
  const segments = quality.terrainSegments ?? DEFAULT_SEGMENTS
  const step = TERRAIN_SIZE / segments

  for (let row = 0; row <= segments; row += 1) {
    const z = -TERRAIN_SIZE / 2 + row * step
    for (let column = 0; column <= segments; column += 1) {
      const x = -TERRAIN_SIZE / 2 + column * step
      const y = level2TerrainHeight(x, z)
      positions.push(x, y, z)
      uvs.push(column / segments * 18, row / segments * 18)
      const variation = Math.sin(x * 0.11 + z * 0.07) * 0.018
      colors.push(0.16 + variation, 0.39 + variation, 0.17 + variation, 1)
      if (row < segments && column < segments) {
        const a = row * (segments + 1) + column
        const b = a + 1
        const c = a + segments + 1
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }

  const mesh = new Mesh('level-2-city-terrain', scene)
  const data = new VertexData()
  data.positions = positions
  data.uvs = uvs
  data.indices = indices
  data.colors = colors
  const normals = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.normals = normals
  data.applyToMesh(mesh)
  mesh.useVertexColors = true
  const groundMaterial = makeMaterial(scene, 'city-ground-material', Color3.White())
  groundMaterial.diffuseTexture = createNaturalGroundTexture(scene, quality, 'level-2-ground-detail')
  groundMaterial.specularColor = new Color3(0.07, 0.08, 0.06)
  groundMaterial.specularPower = 10
  mesh.material = groundMaterial
  mesh.isPickable = false
}

function createRoad(scene, name, x, z, width, depth, material) {
  const road = MeshBuilder.CreateGround(name, { width, height: depth, subdivisions: 1 }, scene)
  road.position.set(x, level2TerrainHeight(x, z) + 0.08, z)
  road.material = material
  road.isPickable = false
  return road
}

function createCityAirport(scene, quality = {}) {
  const asphalt = makeMaterial(scene, 'city-airport-asphalt', new Color3(0.19, 0.21, 0.22))
  const paint = makeMaterial(scene, 'city-airport-markings', new Color3(0.91, 0.89, 0.78))
  const runway = MeshBuilder.CreateGround('level-2-city-airport-runway', {
    width: 70, height: 300, subdivisions: 1,
  }, scene)
  runway.position.set(0, level2TerrainHeight(0, -8) + 0.16, -8)
  runway.material = asphalt
  runway.isPickable = false

  // Large overhead-readable airport identity painted directly onto the runway.
  const runwayTextureWidth = quality.textureSize ?? 1024
  const runwayTextureHeight = runwayTextureWidth / 2
  const runwayLabelTexture = new DynamicTexture('ontors-runway-label-texture', {
    width: runwayTextureWidth, height: runwayTextureHeight,
  }, scene, false)
  const labelContext = runwayLabelTexture.getContext()
  labelContext.clearRect(0, 0, runwayTextureWidth, runwayTextureHeight)
  labelContext.scale(runwayTextureWidth / 1024, runwayTextureHeight / 512)
  labelContext.textAlign = 'center'
  labelContext.textBaseline = 'middle'
  labelContext.lineJoin = 'round'
  labelContext.font = '900 190px Arial'
  labelContext.lineWidth = 18
  labelContext.strokeStyle = '#17212a'
  labelContext.strokeText('ONTORS', 512, 205)
  labelContext.fillStyle = '#ffffff'
  labelContext.fillText('ONTORS', 512, 205)
  labelContext.font = 'bold 92px Arial'
  labelContext.lineWidth = 12
  labelContext.strokeText('RUNWAY', 512, 365)
  labelContext.fillStyle = '#f4d77a'
  labelContext.fillText('RUNWAY', 512, 365)
  runwayLabelTexture.hasAlpha = true
  runwayLabelTexture.update()
  const runwayLabelMaterial = new StandardMaterial('ontors-runway-label-material', scene)
  runwayLabelMaterial.diffuseTexture = runwayLabelTexture
  runwayLabelMaterial.opacityTexture = runwayLabelTexture
  runwayLabelMaterial.useAlphaFromDiffuseTexture = true
  runwayLabelMaterial.emissiveColor = new Color3(0.36, 0.36, 0.36)
  runwayLabelMaterial.specularColor = Color3.Black()
  const runwayLabel = MeshBuilder.CreateGround('ontors-runway-label', {
    width: 58, height: 76, subdivisions: 1,
  }, scene)
  runwayLabel.position.set(0, runway.position.y + 0.075, -8)
  runwayLabel.material = runwayLabelMaterial
  runwayLabel.isPickable = false

  // Strong runway edge lines and threshold bars distinguish it from city roads.
  for (const side of [-1, 1]) {
    const edgeLine = MeshBuilder.CreateBox('ontors-runway-edge-' + side, {
      width: 0.95, height: 0.045, depth: 288,
    }, scene)
    edgeLine.position.set(side * 32.2, runway.position.y + 0.035, -8)
    edgeLine.material = paint
    edgeLine.isPickable = false
  }
  for (const end of [-1, 1]) {
    for (let index = 0; index < 10; index += 1) {
      const threshold = MeshBuilder.CreateBox('ontors-runway-threshold-' + end + '-' + index, {
        width: 1.45, height: 0.05, depth: 13,
      }, scene)
      threshold.position.set(-27 + index * 6, runway.position.y + 0.04, -8 + end * 138)
      threshold.material = paint
      threshold.isPickable = false
    }
  }

  for (let z = -152; z <= 136; z += 18) {
    const dash = MeshBuilder.CreateBox('city-runway-centre-' + z, {
      width: 0.58, height: 0.035, depth: 9,
    }, scene)
    dash.position.set(0, runway.position.y + 0.025, z)
    dash.material = paint
    dash.isPickable = false
  }

  // A high-contrast airport beacon makes the landing destination easy to spot
  // from the aircraft approach, even when the local drone radar is zoomed in.
  const beaconPole = MeshBuilder.CreateCylinder('city-airport-beacon-pole', {
    height: 17, diameter: 0.7, tessellation: 8,
  }, scene)
  beaconPole.position.set(0, runway.position.y + 8.5, -8)
  beaconPole.material = makeMaterial(scene, 'city-airport-beacon-pole-material', new Color3(0.78, 0.81, 0.82))
  beaconPole.isPickable = false
  const beaconLamp = MeshBuilder.CreateSphere('city-airport-beacon-lamp', {
    diameter: 3.2, segments: 10,
  }, scene)
  beaconLamp.position.set(0, runway.position.y + 18, -8)
  beaconLamp.material = makeMaterial(scene, 'city-airport-beacon-lamp-material',
    new Color3(1, 0.18, 0.06), new Color3(1, 0.08, 0.015))
  beaconLamp.isPickable = false
  for (let index = 0; index < 8; index += 1) {
    const approachLight = MeshBuilder.CreateSphere('city-airport-approach-light-' + index, {
      diameter: 1.05, segments: 6,
    }, scene)
    approachLight.position.set(0, runway.position.y + 0.45, -220 + index * 10)
    approachLight.material = makeMaterial(scene, 'city-airport-approach-light-material-' + index,
      new Color3(0.72, 0.9, 1), new Color3(0.28, 0.58, 0.95))
    approachLight.isPickable = false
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
  createLandmarkSign(scene, 'ontors-airport-terminal-brand', 'ONTORS AIRPORT TERMINAL',
    17, 2.1, new Vector3(43, terminal.position.y + 3.1, -40.25))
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

    const buildingTypes = [
      'ONTORS RESIDENCE', 'ONTORS BUSINESS CENTER', 'ONTORS HOTEL',
      'ONTORS APARTMENTS', 'ONTORS OFFICE TOWER', 'ONTORS PLAZA',
    ]
    const buildingLabel = buildingTypes[index % buildingTypes.length]
    createLandmarkSign(scene, 'ontors-city-building-sign-' + index, buildingLabel,
      Math.min(width * 0.82, 13), 1.8,
      new Vector3(x, groundY + Math.min(height - 3, 9), z - depth / 2 - 0.12))
  })
}

function createStreetNetwork(scene) {
  const asphalt = makeMaterial(scene, 'city-road-asphalt', new Color3(0.105, 0.12, 0.135))
  const sidewalk = makeMaterial(scene, 'city-sidewalk-concrete', new Color3(0.43, 0.45, 0.43))
  const line = makeMaterial(scene, 'city-road-lane-markings', new Color3(0.83, 0.78, 0.58))
  const roadsX = [-720, -540, -360, -180, 180, 360, 540, 720]
  const roadsZ = [-720, -540, -360, -180, 0, 180, 360, 540, 720]
  const roadSpan = 1500
  roadsX.forEach((x, index) => {
    createRoad(scene, 'big-town-street-x-' + index, x, 0, 14, roadSpan, asphalt)
    for (const side of [-9.5, 9.5]) {
      createRoad(scene, 'big-town-sidewalk-x-' + index + '-' + side, x + side, 0, 3.2, roadSpan, sidewalk)
    }
  })
  roadsZ.forEach((z, index) => {
    // Keep the complete airport runway and aircraft approach corridor open.
    if (Math.abs(z + 8) < 162) {
      const gapHalf = 62
      const segmentWidth = roadSpan / 2 - gapHalf
      const segmentCenter = (roadSpan / 2 + gapHalf) / 2
      for (const side of [-1, 1]) {
        const centerX = side * segmentCenter
        createRoad(scene, 'big-town-street-z-' + index + '-airport-bypass-' + side,
          centerX, z, segmentWidth, 14, asphalt)
        for (const sidewalkSide of [-9.5, 9.5]) {
          createRoad(scene, 'big-town-sidewalk-z-' + index + '-airport-bypass-' + side + '-' + sidewalkSide,
            centerX, z + sidewalkSide, segmentWidth, 3.2, sidewalk)
        }
      }
      return
    }
    createRoad(scene, 'big-town-street-z-' + index, 0, z, roadSpan, 14, asphalt)
    for (const side of [-9.5, 9.5]) {
      createRoad(scene, 'big-town-sidewalk-z-' + index + '-' + side, 0, z + side, roadSpan, 3.2, sidewalk)
    }
  })
  // Broken centre markings on the long north/south avenues.
  for (const x of roadsX) {
    for (let z = -735; z <= 735; z += 26) {
      const dash = MeshBuilder.CreateBox('big-town-road-dash-' + x + '-' + z, {
        width: 0.24, height: 0.04, depth: 5.5,
      }, scene)
      dash.position.set(x, level2TerrainHeight(x, z) + 0.16, z)
      dash.material = line
      dash.isPickable = false
    }
  }
}
 
function createBigTownExpansion(scene) {
  const concrete = [
    makeMaterial(scene, 'big-town-concrete-a', new Color3(0.55, 0.58, 0.6)),
    makeMaterial(scene, 'big-town-concrete-b', new Color3(0.68, 0.63, 0.54)),
    makeMaterial(scene, 'big-town-concrete-c', new Color3(0.37, 0.44, 0.5)),
    makeMaterial(scene, 'big-town-concrete-d', new Color3(0.62, 0.68, 0.65)),
    makeMaterial(scene, 'big-town-concrete-e', new Color3(0.5, 0.43, 0.4)),
  ]
  const glass = makeMaterial(scene, 'big-town-facade-glass', new Color3(0.055, 0.17, 0.23), new Color3(0.012, 0.035, 0.05))
  const roof = makeMaterial(scene, 'big-town-rooftop-material', new Color3(0.2, 0.23, 0.26))
  const campusZones = [
    [-360, 360], [360, 360], [-360, -360], [360, -360],
    [-540, 0], [540, 0], [0, 540], [0, -540],
  ]
  const parkZones = [
    [-450, 270], [450, 270], [-450, -270], [450, -270],
    [-630, -90], [630, 90], [-90, 630], [90, -630],
  ]
  let buildingIndex = 0
  const addBuilding = (name, x, z, width, height, depth, materialIndex, institutional = false) => {
    const groundY = level2TerrainHeight(x, z)
    const body = MeshBuilder.CreateBox(name + '-body', { width, height, depth }, scene)
    body.position.set(x, groundY + height / 2, z)
    body.material = concrete[materialIndex % concrete.length]
    body.isPickable = true
    body.metadata = { blocksShot: true, cityBuilding: true, bigTown: true, institutional }
    const facade = MeshBuilder.CreateBox(name + '-glass-front', {
      width: width * 0.72, height: Math.max(2.2, Math.min(height * 0.48, 12)), depth: 0.12,
    }, scene)
    facade.position.set(x, groundY + Math.min(height * 0.62, height - 2), z - depth / 2 - 0.075)
    facade.material = glass
    facade.isPickable = false
    const roofUnit = MeshBuilder.CreateBox(name + '-roof-unit', {
      width: width * 0.28, height: 1.15, depth: depth * 0.24,
    }, scene)
    roofUnit.position.set(x + width * 0.2, groundY + height + 0.58, z)
    roofUnit.material = roof
    roofUnit.isPickable = false
    return body
  }

  // Dense but navigable neighbourhood blocks between the expanded avenue grid.
  for (let gx = -3; gx <= 3; gx += 1) {
    for (let gz = -3; gz <= 3; gz += 1) {
      const blockX = gx * 180
      const blockZ = gz * 180
      for (let slot = 0; slot < 2; slot += 1) {
        const jitterX = ((gx * 17 + gz * 11 + slot * 7) % 13) - 6
        const jitterZ = ((gx * 9 - gz * 15 + slot * 5) % 15) - 7
        const x = blockX + (slot === 0 ? -36 : 36) + jitterX
        const z = blockZ + (slot === 0 ? 34 : -34) + jitterZ
        // The central runway corridor and existing downtown landmarks stay clear.
        if (Math.abs(x) < 85 && z > -178 && z < 164) continue
        if (Math.abs(x) < 235 && Math.abs(z) < 235) continue
        if (campusZones.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 112)) continue
        if (parkZones.some(([px, pz]) => Math.hypot(x - px, z - pz) < 92)) continue
        const width = 19 + ((buildingIndex * 7) % 13)
        const depth = 17 + ((buildingIndex * 5) % 12)
        const height = 12 + ((buildingIndex * 19) % 43)
        addBuilding('big-town-building-' + buildingIndex, x, z, width, height, depth, buildingIndex)
        buildingIndex += 1
      }
    }
  }

  const campuses = [
    [-360, 360, 'ONTORS SCIENCE INSTITUTE', new Color3(0.24, 0.53, 0.68)],
    [360, 360, 'ONTORS MEDICAL COLLEGE', new Color3(0.22, 0.58, 0.46)],
    [-360, -360, 'ONTORS TECHNOLOGY UNIVERSITY', new Color3(0.48, 0.38, 0.68)],
    [360, -360, 'ONTORS ENGINEERING INSTITUTE', new Color3(0.68, 0.47, 0.24)],
    [-540, 0, 'ONTORS RESEARCH CENTER', new Color3(0.28, 0.54, 0.65)],
    [540, 0, 'ONTORS BUSINESS SCHOOL', new Color3(0.62, 0.42, 0.28)],
    [0, 540, 'ONTORS NATIONAL LIBRARY', new Color3(0.42, 0.5, 0.62)],
    [0, -540, 'ONTORS POLYTECHNIC INSTITUTE', new Color3(0.25, 0.52, 0.48)],
  ]
  campuses.forEach(([x, z, label, accent], index) => {
    const mainWidth = 43 + (index % 3) * 5
    addBuilding('ontors-campus-' + index, x, z, mainWidth, 22 + (index % 3) * 4, 32, index + 1, true)
    addBuilding('ontors-campus-annex-' + index, x + 42, z + 4, 25, 12 + (index % 2) * 4, 22, index + 2, true)
    const accentMat = makeMaterial(scene, 'ontors-campus-accent-' + index, accent, accent.scale(0.16))
    const sign = MeshBuilder.CreateBox('ontors-campus-sign-' + index, { width: 28, height: 3.2, depth: 0.35 }, scene)
    sign.position.set(x, level2TerrainHeight(x, z) + 8, z - 16.4)
    sign.material = accentMat
    sign.isPickable = false
    createLandmarkSign(scene, 'ontors-campus-name-' + index, label, 25, 2.2,
      new Vector3(x, level2TerrainHeight(x, z) + 11, z - 16.7))
  })

  // Eight leafy public parks with hundreds of shared-instance trees.
  const parks = parkZones
  const parkMaterial = makeMaterial(scene, 'big-town-park-grass', new Color3(0.13, 0.34, 0.16))
  const trunkMaterial = makeMaterial(scene, 'big-town-park-trunk', new Color3(0.25, 0.16, 0.095))
  const canopyMaterial = makeMaterial(scene, 'big-town-park-canopy', new Color3(0.09, 0.29, 0.13))
  const parkTrunk = MeshBuilder.CreateCylinder('big-town-tree-trunk-prototype', {
    height: 1, diameter: 0.42, tessellation: 6,
  }, scene)
  parkTrunk.material = trunkMaterial
  parkTrunk.position.y = -1000
  const parkCanopy = MeshBuilder.CreateSphere('big-town-tree-canopy-prototype', {
    diameter: 1, segments: 5,
  }, scene)
  parkCanopy.material = canopyMaterial
  parkCanopy.position.y = -1000
  let treeIndex = 0
  parks.forEach(([cx, cz], parkIndex) => {
    const patch = MeshBuilder.CreateGround('big-town-park-ground-' + parkIndex, {
      width: 104, height: 86, subdivisions: 1,
    }, scene)
    patch.position.set(cx, level2TerrainHeight(cx, cz) + 0.035, cz)
    patch.material = parkMaterial
    patch.isPickable = false
    for (let i = 0; i < 26; i += 1) {
      const angle = i * 2.399963 + parkIndex * 0.7
      const radius = 9 + ((i * 17 + parkIndex * 13) % 34)
      const x = cx + Math.cos(angle) * radius
      const z = cz + Math.sin(angle) * radius
      if (Math.abs(x) < 82 && z > -175 && z < 160) continue
      const y = level2TerrainHeight(x, z)
      const trunk = parkTrunk.createInstance('big-town-tree-trunk-' + treeIndex)
      trunk.position.set(x, y + 1.8, z)
      trunk.scaling.set(1, 3.6, 1)
      trunk.isPickable = false
      const canopy = parkCanopy.createInstance('big-town-tree-canopy-' + treeIndex)
      canopy.position.set(x, y + 4.5, z)
      canopy.scaling.set(4.4, 4.2, 4.4)
      canopy.isPickable = false
      treeIndex += 1
    }
  })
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


function createLandmarkSign(scene, name, label, width, height, position, rotationY = 0) {
  const texture = new DynamicTexture(name + '-sign-texture', { width: 512, height: 160 }, scene, false)
  const context = texture.getContext()
  context.clearRect(0, 0, 512, 160)
  context.fillStyle = '#071522'
  context.fillRect(0, 0, 512, 160)
  context.strokeStyle = '#4eb9e8'
  context.lineWidth = 8
  context.strokeRect(7, 7, 498, 146)
  context.fillStyle = '#f3f8ff'
  context.font = 'bold 54px Arial'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(label, 256, 82, 470)
  texture.update()
  const material = new StandardMaterial(name + '-sign-material', scene)
  material.diffuseTexture = texture
  material.emissiveTexture = texture
  material.disableLighting = true
  material.backFaceCulling = false
  const sign = MeshBuilder.CreatePlane(name + '-sign', { width, height }, scene)
  sign.position.copyFrom(position)
  sign.rotation.y = rotationY
  sign.material = material
  sign.isPickable = false
  return sign
}

function createCityLandmarks(scene) {
  const steel = makeMaterial(scene, 'landmark-dark-steel', new Color3(0.105, 0.15, 0.19))
  const pale = makeMaterial(scene, 'landmark-pale-concrete', new Color3(0.62, 0.66, 0.68))
  const blueGlass = makeMaterial(scene, 'landmark-blue-glass', new Color3(0.035, 0.19, 0.28), new Color3(0.025, 0.08, 0.12))
  const warmGlass = makeMaterial(scene, 'landmark-warm-glass', new Color3(0.28, 0.25, 0.19), new Color3(0.09, 0.065, 0.025))
  const accent = makeMaterial(scene, 'landmark-cyan-accent', new Color3(0.08, 0.58, 0.78), new Color3(0.035, 0.22, 0.32))
  const road = makeMaterial(scene, 'landmark-bridge-asphalt', new Color3(0.13, 0.16, 0.18))
  const white = makeMaterial(scene, 'landmark-road-marking', new Color3(0.86, 0.85, 0.76))
  const green = makeMaterial(scene, 'landmark-park-green', new Color3(0.10, 0.24, 0.14))

  // Signature skyline landmark: ONTORS TOWER, deliberately outside the aircraft corridor.
  const towerX = -108
  const towerZ = 8
  const towerY = level2TerrainHeight(towerX, towerZ)
  const tower = MeshBuilder.CreateBox('ontors-tower-main', { width: 25, height: 76, depth: 23 }, scene)
  tower.position.set(towerX, towerY + 38, towerZ)
  tower.material = blueGlass
  tower.metadata = { blocksShot: true, cityBuilding: true }
  const towerCore = MeshBuilder.CreateBox('ontors-tower-core', { width: 8, height: 82, depth: 8 }, scene)
  towerCore.position.set(towerX, towerY + 41, towerZ)
  towerCore.material = steel
  towerCore.isPickable = false
  for (let floor = 0; floor < 18; floor += 1) {
    const belt = MeshBuilder.CreateBox('ontors-tower-floor-belt-' + floor, {
      width: 25.5, height: 0.22, depth: 23.5,
    }, scene)
    belt.position.set(towerX, towerY + 3 + floor * 4.05, towerZ)
    belt.material = accent
    belt.isPickable = false
  }
  const crown = MeshBuilder.CreateBox('ontors-tower-roof-crown', { width: 13, height: 5, depth: 12 }, scene)
  crown.position.set(towerX, towerY + 78.5, towerZ)
  crown.material = steel
  crown.isPickable = false
  createLandmarkSign(scene, 'ontors-tower-brand', 'ONTORS TOWER', 18, 3.2,
    new Vector3(towerX, towerY + 62, towerZ - 11.8))

  // CITY MALL: broad glass frontage, a clear entrance canopy and rooftop sign.
  const mallX = 126
  const mallZ = -118
  const mallY = level2TerrainHeight(mallX, mallZ)
  const mall = MeshBuilder.CreateBox('city-mall-main', { width: 48, height: 17, depth: 32 }, scene)
  mall.position.set(mallX, mallY + 8.5, mallZ)
  mall.material = pale
  mall.metadata = { blocksShot: true, cityBuilding: true }
  const mallFront = MeshBuilder.CreateBox('city-mall-glass-front', { width: 42, height: 10, depth: 0.3 }, scene)
  mallFront.position.set(mallX, mallY + 8, mallZ - 16.2)
  mallFront.material = blueGlass
  mallFront.isPickable = false
  const canopy = MeshBuilder.CreateBox('city-mall-entry-canopy', { width: 18, height: 0.6, depth: 5 }, scene)
  canopy.position.set(mallX, mallY + 4.2, mallZ - 19)
  canopy.material = steel
  canopy.isPickable = false
  createLandmarkSign(scene, 'city-mall-brand', 'ONTORS CITY MALL', 15, 2.6,
    new Vector3(mallX, mallY + 14.2, mallZ - 16.45))

  // CITY HOSPITAL: recognisable clinical wing and illuminated red medical cross.
  const hospitalX = -164
  const hospitalZ = -112
  const hospitalY = level2TerrainHeight(hospitalX, hospitalZ)
  const hospital = MeshBuilder.CreateBox('city-hospital-main', { width: 34, height: 27, depth: 27 }, scene)
  hospital.position.set(hospitalX, hospitalY + 13.5, hospitalZ)
  hospital.material = pale
  hospital.metadata = { blocksShot: true, cityBuilding: true }
  const hospitalWindows = MeshBuilder.CreateBox('city-hospital-window-band', { width: 34.4, height: 7, depth: 0.22 }, scene)
  hospitalWindows.position.set(hospitalX, hospitalY + 17, hospitalZ - 13.7)
  hospitalWindows.material = blueGlass
  hospitalWindows.isPickable = false
  const crossMat = makeMaterial(scene, 'hospital-emergency-red', new Color3(0.8, 0.08, 0.06), new Color3(0.35, 0.015, 0.01))
  const crossV = MeshBuilder.CreateBox('hospital-cross-vertical', { width: 2.2, height: 7, depth: 0.45 }, scene)
  crossV.position.set(hospitalX, hospitalY + 24, hospitalZ - 14)
  crossV.material = crossMat
  crossV.isPickable = false
  const crossH = MeshBuilder.CreateBox('hospital-cross-horizontal', { width: 7, height: 2.2, depth: 0.45 }, scene)
  crossH.position.copyFrom(crossV.position)
  crossH.material = crossMat
  crossH.isPickable = false
  createLandmarkSign(scene, 'hospital-brand', 'ONTORS CITY HOSPITAL', 16, 2.4,
    new Vector3(hospitalX, hospitalY + 10, hospitalZ - 13.9))

  // Military compound: low perimeter walls, watch posts and hangar-like buildings.
  const campX = 142
  const campZ = 142
  const campY = level2TerrainHeight(campX, campZ)
  const wallMat = makeMaterial(scene, 'military-compound-wall', new Color3(0.29, 0.34, 0.32))
  for (const [index, spec] of [
    [0, { x: campX, z: campZ - 25, w: 58, d: 1.5 }],
    [1, { x: campX, z: campZ + 25, w: 58, d: 1.5 }],
    [2, { x: campX - 29, z: campZ, w: 1.5, d: 50 }],
    [3, { x: campX + 29, z: campZ, w: 1.5, d: 50 }],
  ]) {
    const wall = MeshBuilder.CreateBox('military-camp-wall-' + index, {
      width: spec.w, height: 2.4, depth: spec.d,
    }, scene)
    wall.position.set(spec.x, campY + 1.2, spec.z)
    wall.material = wallMat
    wall.metadata = { blocksShot: true }
  }
  const hangar = MeshBuilder.CreateBox('military-camp-hangar', { width: 25, height: 10, depth: 19 }, scene)
  hangar.position.set(campX + 7, campY + 5, campZ + 5)
  hangar.material = steel
  hangar.metadata = { blocksShot: true, cityBuilding: true }
  const hangarDoor = MeshBuilder.CreateBox('military-camp-hangar-door', { width: 13, height: 7, depth: 0.25 }, scene)
  hangarDoor.position.set(campX + 7, campY + 3.7, campZ - 4.7)
  hangarDoor.material = warmGlass
  hangarDoor.isPickable = false
  createLandmarkSign(scene, 'military-camp-brand', 'ONTORS MILITARY CAMP', 15, 2.4,
    new Vector3(campX, campY + 5.2, campZ - 25.9))

  // Central Bridge: elevated roadway, repeating supports, guard rails and lane lights.
  const bridgeZ = 224
  const bridgeY = 1.9
  const deck = MeshBuilder.CreateBox('ontors-central-bridge-deck', { width: 150, height: 1.1, depth: 13 }, scene)
  deck.position.set(0, bridgeY, bridgeZ)
  deck.material = road
  deck.isPickable = false
  for (const side of [-1, 1]) {
    const rail = MeshBuilder.CreateBox('central-bridge-guardrail-' + side, {
      width: 150, height: 1.1, depth: 0.35,
    }, scene)
    rail.position.set(0, bridgeY + 0.85, bridgeZ + side * 6.2)
    rail.material = steel
    rail.isPickable = false
  }
  for (let x = -66; x <= 66; x += 22) {
    const support = MeshBuilder.CreateBox('central-bridge-pier-' + x, {
      width: 2.2, height: 8, depth: 2.2,
    }, scene)
    support.position.set(x, -2.5, bridgeZ)
    support.material = pale
    support.isPickable = false
    const marker = MeshBuilder.CreateBox('central-bridge-lane-marker-' + x, {
      width: 0.24, height: 0.04, depth: 4.5,
    }, scene)
    marker.position.set(x, bridgeY + 0.58, bridgeZ)
    marker.material = white
    marker.isPickable = false
  }

  // Urban park with a paved plaza, benches and compact low-poly trees.
  const parkX = -132
  const parkZ = 150
  const plaza = MeshBuilder.CreateGround('ontors-central-park-plaza', { width: 42, height: 36 }, scene)
  plaza.position.set(parkX, level2TerrainHeight(parkX, parkZ) + 0.12, parkZ)
  plaza.material = makeMaterial(scene, 'city-park-paving', new Color3(0.37, 0.41, 0.39))
  plaza.isPickable = false
  for (let index = 0; index < 10; index += 1) {
    const angle = index * Math.PI * 2 / 10
    const x = parkX + Math.cos(angle) * 16
    const z = parkZ + Math.sin(angle) * 13
    const trunk = MeshBuilder.CreateCylinder('park-tree-trunk-' + index, { height: 3.4, diameter: 0.38, tessellation: 6 }, scene)
    trunk.position.set(x, level2TerrainHeight(x, z) + 1.7, z)
    trunk.material = makeMaterial(scene, 'city-park-tree-trunk-' + index, new Color3(0.24, 0.16, 0.10))
    trunk.isPickable = false
    const canopy = MeshBuilder.CreateSphere('park-tree-canopy-' + index, { diameter: 4.4, segments: 5 }, scene)
    canopy.position.set(x, level2TerrainHeight(x, z) + 4.1, z)
    canopy.material = green
    canopy.isPickable = false
  }
  for (let index = 0; index < 4; index += 1) {
    const bench = MeshBuilder.CreateBox('park-bench-' + index, { width: 2.8, height: 0.18, depth: 0.7 }, scene)
    bench.position.set(parkX - 7 + index * 4.5, level2TerrainHeight(parkX, parkZ) + 0.9, parkZ + 3)
    bench.material = steel
    bench.isPickable = false
  }

  // A few abandoned city vehicles create scale and believable street dressing.
  const vehicleMat = makeMaterial(scene, 'abandoned-city-vehicle-paint', new Color3(0.16, 0.23, 0.29))
  const rubber = makeMaterial(scene, 'abandoned-city-vehicle-rubber', new Color3(0.035, 0.04, 0.045))
  for (const [index, spec] of [
    [0, { x: 82, z: 82, yaw: 0.08 }],
    [1, { x: -83, z: -145, yaw: -0.12 }],
    [2, { x: 172, z: -20, yaw: Math.PI / 2 }],
  ]) {
    const car = MeshBuilder.CreateBox('abandoned-city-car-' + index, { width: 2.3, height: 1.05, depth: 4.4 }, scene)
    car.position.set(spec.x, level2TerrainHeight(spec.x, spec.z) + 0.75, spec.z)
    car.rotation.y = spec.yaw
    car.material = vehicleMat
    car.metadata = { blocksShot: true }
    const cabin = MeshBuilder.CreateBox('abandoned-city-car-cabin-' + index, { width: 1.9, height: 0.9, depth: 2.2 }, scene)
    cabin.position.set(spec.x, car.position.y + 0.85, spec.z)
    cabin.rotation.y = spec.yaw
    cabin.material = blueGlass
    cabin.isPickable = false
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const wheel = MeshBuilder.CreateCylinder('abandoned-city-car-wheel-' + index + '-' + side + '-' + end, {
          height: 0.22, diameter: 0.78, tessellation: 8,
        }, scene)
        wheel.rotation.z = Math.PI / 2
        wheel.position.set(spec.x + side * 1.12, car.position.y - 0.3, spec.z + end * 1.35)
        wheel.material = rubber
        wheel.isPickable = false
      }
    }
  }

  // Subtle damaged-street dressing; no real-time particle emitters or dynamic shadows.
  const rubbleMat = makeMaterial(scene, 'city-rubble-concrete', new Color3(0.34, 0.33, 0.30))
  for (let index = 0; index < 14; index += 1) {
    const x = -188 + (index % 7) * 12
    const z = 35 + Math.floor(index / 7) * 16
    const rubble = MeshBuilder.CreateBox('city-rubble-' + index, {
      width: 1.2 + (index % 3) * 0.5, height: 0.35 + (index % 2) * 0.25, depth: 1.1,
    }, scene)
    rubble.position.set(x, level2TerrainHeight(x, z) + 0.25, z)
    rubble.rotation.set(0.08 * index, 0.37 * index, 0.11 * index)
    rubble.material = rubbleMat
    rubble.isPickable = false
  }
}


function createDistrictBuilding(scene, id, label, x, z, width, height, depth, bodyColor, accentColor) {
  const groundY = level2TerrainHeight(x, z)
  const bodyMat = makeMaterial(scene, id + '-facade', bodyColor)
  const glassMat = makeMaterial(scene, id + '-glass', new Color3(0.035, 0.16, 0.22), new Color3(0.012, 0.035, 0.05))
  const accentMat = makeMaterial(scene, id + '-accent', accentColor, accentColor.scale(0.12))
  const body = MeshBuilder.CreateBox(id + '-main', { width, height, depth }, scene)
  body.position.set(x, groundY + height / 2, z)
  body.material = bodyMat
  body.metadata = { blocksShot: true, cityBuilding: true, district: label }
  const glassBand = MeshBuilder.CreateBox(id + '-glass-front', {
    width: width * 0.76, height: height * 0.42, depth: 0.18,
  }, scene)
  glassBand.position.set(x, groundY + height * 0.55, z - depth / 2 - 0.1)
  glassBand.material = glassMat
  glassBand.isPickable = false
  const canopy = MeshBuilder.CreateBox(id + '-entrance-canopy', {
    width: width * 0.58, height: 0.48, depth: 3.2,
  }, scene)
  canopy.position.set(x, groundY + 3.1, z - depth / 2 - 1.6)
  canopy.material = accentMat
  canopy.isPickable = false
  const roof = MeshBuilder.CreateBox(id + '-roof-cap', {
    width: width * 0.72, height: 0.7, depth: depth * 0.72,
  }, scene)
  roof.position.set(x, groundY + height + 0.35, z)
  roof.material = accentMat
  roof.isPickable = false
  createLandmarkSign(scene, id + '-sign', label, Math.min(width * 0.82, 18), 2.2,
    new Vector3(x, groundY + Math.min(height - 2, 9), z - depth / 2 - 0.22))
  return body
}

function createTownDistricts(scene) {
  const gold = new Color3(0.78, 0.55, 0.19)
  const cyan = new Color3(0.06, 0.48, 0.68)
  const emerald = new Color3(0.08, 0.42, 0.25)
  const cream = new Color3(0.76, 0.69, 0.55)
  const violet = new Color3(0.34, 0.22, 0.55)
  const red = new Color3(0.62, 0.12, 0.10)
  const slate = new Color3(0.28, 0.36, 0.43)

  // Eight clearly separated town districts, kept outside the aircraft runway corridor.
  createDistrictBuilding(scene, 'district-bank', 'ONTORS NATIONAL BANK', -150, 62, 25, 20, 21, cream, gold)
  createDistrictBuilding(scene, 'district-residential', 'ONTORS LUXURY RESIDENCES', 180, 66, 28, 24, 24, new Color3(0.72, 0.76, 0.77), cyan)
  createDistrictBuilding(scene, 'district-commercial', 'ONTORS CITY MARKET', 126, -157, 34, 15, 25, new Color3(0.78, 0.69, 0.52), red)
  createDistrictBuilding(scene, 'district-government', 'ONTORS CITY HALL', 174, -72, 30, 21, 25, new Color3(0.72, 0.72, 0.66), gold)
  createDistrictBuilding(scene, 'district-university', 'ONTORS UNIVERSITY', -96, -174, 32, 18, 25, new Color3(0.72, 0.73, 0.68), emerald)
  createDistrictBuilding(scene, 'district-industrial', 'ONTORS INDUSTRIAL WORKS', -178, 174, 32, 17, 27, new Color3(0.39, 0.45, 0.49), red)
  createDistrictBuilding(scene, 'district-bus-terminal', 'ONTORS CENTRAL BUS TERMINAL', 178, -174, 34, 13, 25, new Color3(0.65, 0.69, 0.7), cyan)
  createDistrictBuilding(scene, 'district-rail-terminal', 'ONTORS CENTRAL TRANSIT TERMINAL', -178, -165, 34, 14, 24, new Color3(0.58, 0.62, 0.65), gold)

  // Police HQ and court give the civic quarter more than one recognisable landmark.
  createDistrictBuilding(scene, 'district-police-hq', 'CITY POLICE HQ', 208, -72, 20, 15, 19, new Color3(0.22, 0.34, 0.48), cyan)
  createDistrictBuilding(scene, 'district-court', 'CITY COURT', 174, -112, 22, 15, 20, new Color3(0.73, 0.68, 0.57), gold)
  // A compact factory hall and power station complete the industrial skyline.
  createDistrictBuilding(scene, 'district-factory', 'ONTORS FACTORY', -190, 150, 23, 12, 22, new Color3(0.47, 0.49, 0.48), red)
  const stackMat = makeMaterial(scene, 'district-factory-stack', new Color3(0.48, 0.5, 0.51))
  const stack = MeshBuilder.CreateCylinder('district-power-stack', { height: 18, diameter: 3.2, tessellation: 10 }, scene)
  stack.position.set(-195, level2TerrainHeight(-195, 125) + 9, 125)
  stack.material = stackMat
  stack.isPickable = false

  // Stadium: vivid, level grass pitch with visible running lanes and low grandstands.
  const stadiumX = 112
  const stadiumZ = 184
  const stadiumY = level2TerrainHeight(stadiumX, stadiumZ) + 0.22
  const pitchMat = makeMaterial(scene, 'district-stadium-natural-grass', new Color3(0.12, 0.48, 0.13))
  const pitch = MeshBuilder.CreateGround('ontors-city-stadium-pitch', { width: 62, height: 42, subdivisions: 2 }, scene)
  pitch.position.set(stadiumX, stadiumY, stadiumZ)
  pitch.material = pitchMat
  pitch.isPickable = false
  const lineMat = makeMaterial(scene, 'district-stadium-field-lines', new Color3(0.92, 0.94, 0.83))
  for (const [name, x, z, w, d] of [
    ['touch-north', stadiumX, stadiumZ - 20, 60, 0.22],
    ['touch-south', stadiumX, stadiumZ + 20, 60, 0.22],
    ['touch-west', stadiumX - 30, stadiumZ, 0.22, 40],
    ['touch-east', stadiumX + 30, stadiumZ, 0.22, 40],
    ['halfway', stadiumX, stadiumZ, 0.18, 40],
  ]) {
    const mark = MeshBuilder.CreateBox('stadium-line-' + name, { width: w, height: 0.035, depth: d }, scene)
    mark.position.set(x, stadiumY + 0.035, z)
    mark.material = lineMat
    mark.isPickable = false
  }
  const standMat = makeMaterial(scene, 'district-stadium-stand', new Color3(0.23, 0.29, 0.38))
  for (const side of [-1, 1]) {
    const stand = MeshBuilder.CreateBox('stadium-grandstand-' + side, { width: 68, height: 5.5, depth: 8 }, scene)
    stand.position.set(stadiumX, stadiumY + 2.75, stadiumZ + side * 26)
    stand.material = standMat
    stand.metadata = { blocksShot: true, cityBuilding: true }
  }
  createLandmarkSign(scene, 'stadium-brand', 'ONTORS CITY STADIUM', 18, 2.4,
    new Vector3(stadiumX, stadiumY + 8, stadiumZ - 31))

  // Landscaped lake and cinema make the recreation district visibly varied.
  const waterMat = makeMaterial(scene, 'district-lake-water', new Color3(0.035, 0.28, 0.43), new Color3(0.01, 0.07, 0.11))
  const lake = MeshBuilder.CreateGround('ontors-city-lake', { width: 42, height: 28, subdivisions: 1 }, scene)
  lake.position.set(180, level2TerrainHeight(180, 160) + 0.12, 160)
  lake.material = waterMat
  lake.isPickable = false
  createDistrictBuilding(scene, 'district-cinema', 'ONTORS GRAND CINEMA', 72, 184, 22, 13, 19, new Color3(0.3, 0.22, 0.42), violet)
}

function createTrafficCars(scene) {
  // Restrained automotive paint palette: metallic neutrals and realistic factory colors.
  const paints = [
    [0.72,0.74,0.75],[0.045,0.075,0.11],[0.62,0.065,0.045],[0.12,0.19,0.25],
    [0.68,0.62,0.48],[0.16,0.2,0.17],[0.48,0.5,0.52],[0.08,0.17,0.25],
    [0.58,0.22,0.12],[0.72,0.72,0.68],[0.18,0.25,0.31],[0.42,0.12,0.1],
    [0.55,0.57,0.58],[0.12,0.14,0.16],[0.64,0.67,0.68],[0.22,0.28,0.23],
    [0.78,0.75,0.65],[0.26,0.2,0.16],[0.1,0.24,0.34],[0.52,0.48,0.38],
  ]
  const glass = makeMaterial(scene, 'traffic-car-glass', new Color3(0.055, 0.09, 0.12))
  const rubber = makeMaterial(scene, 'traffic-car-rubber', new Color3(0.018, 0.019, 0.021))
  const chrome = makeMaterial(scene, 'traffic-car-chrome', new Color3(0.42, 0.45, 0.47))
  const grille = makeMaterial(scene, 'traffic-car-grille', new Color3(0.035, 0.04, 0.045))
  const headlamp = makeMaterial(scene, 'traffic-car-headlamp', new Color3(0.82, 0.78, 0.63), new Color3(0.42, 0.36, 0.22))
  const tailLamp = makeMaterial(scene, 'traffic-car-taillamp', new Color3(0.48, 0.025, 0.02), new Color3(0.2, 0.008, 0.004))
  const routes = [
    { axis: 'x', lane: -160, start: -225, end: 225, speed: 11 },
    { axis: 'x', lane: -72, start: 225, end: -225, speed: -9 },
    { axis: 'x', lane: 112, start: -225, end: 225, speed: 13 },
    { axis: 'x', lane: 178, start: 225, end: -225, speed: -10 },
    { axis: 'z', lane: -145, start: -225, end: 225, speed: 10 },
    { axis: 'z', lane: -12, start: 225, end: -225, speed: -11 },
    { axis: 'z', lane: 72, start: 225, end: -225, speed: -12 },
    { axis: 'z', lane: 158, start: -225, end: 225, speed: 8 },
  ]
  const variants = [
    { w: 1.88, h: 0.58, d: 4.35, cabinW: 1.62, cabinH: 0.76, cabinD: 2.18, wheel: 0.72 },
    { w: 2.02, h: 0.72, d: 4.72, cabinW: 1.72, cabinH: 0.88, cabinD: 2.48, wheel: 0.82 },
    { w: 1.84, h: 0.52, d: 4.12, cabinW: 1.58, cabinH: 0.64, cabinD: 1.95, wheel: 0.7 },
    { w: 2.08, h: 0.78, d: 5.05, cabinW: 1.76, cabinH: 0.9, cabinD: 2.72, wheel: 0.84 },
    { w: 1.92, h: 0.58, d: 4.48, cabinW: 1.62, cabinH: 0.72, cabinD: 2.25, wheel: 0.74 },
  ]
  return Array.from({ length: 20 }, (_, index) => {
    const route = routes[index % routes.length]
    const variant = index % variants.length
    const spec = variants[variant]
    const paint = makeMaterial(scene, 'traffic-car-paint-' + index, new Color3(...paints[index]))
    const root = new TransformNode('ontors-traffic-car-' + index, scene)
    const addBox = (name, size, pos, mat) => {
      const mesh = MeshBuilder.CreateBox(name, size, scene)
      mesh.parent = root
      mesh.position.set(...pos)
      mesh.material = mat
      mesh.isPickable = false
      return mesh
    }
    // Separate lower chassis, bonnet and boot create a recognisable production-car profile.
    addBox('traffic-chassis-' + index, { width: spec.w, height: spec.h, depth: spec.d }, [0, 0, 0], paint)
    addBox('traffic-bonnet-' + index, { width: spec.w * 0.96, height: spec.h * 0.72, depth: spec.d * 0.25 }, [0, spec.h * 0.13, spec.d * 0.36], paint)
    addBox('traffic-boot-' + index, { width: spec.w * 0.94, height: spec.h * 0.66, depth: spec.d * 0.19 }, [0, spec.h * 0.16, -spec.d * 0.39], paint)
    const cabin = addBox('traffic-cabin-' + index, { width: spec.cabinW, height: spec.cabinH, depth: spec.cabinD }, [0, spec.h * 0.72, -spec.d * 0.035], glass)
    cabin.metadata = { glass: true }
    addBox('traffic-roof-' + index, { width: spec.cabinW * 0.96, height: 0.09, depth: spec.cabinD * 0.72 }, [0, spec.h * 0.72 + spec.cabinH * 0.49, -spec.d * 0.04], paint)
    // Window pillars and subtle side window divisions.
    for (const side of [-1, 1]) {
      for (const z of [-0.76, 0.76]) {
        const pillar = addBox('traffic-pillar-' + index + '-' + side + '-' + z, { width: 0.075, height: spec.cabinH * 0.88, depth: 0.09 }, [side * spec.cabinW * 0.49, spec.h * 0.72, z * spec.cabinD * 0.5], paint)
      }
      const mirror = addBox('traffic-mirror-' + index + '-' + side, { width: 0.16, height: 0.12, depth: 0.22 }, [side * (spec.w * 0.55), spec.h * 0.88, spec.d * 0.19], paint)
      for (const end of [-1, 1]) {
        const wheel = MeshBuilder.CreateCylinder('traffic-wheel-' + index + '-' + side + '-' + end, { diameter: spec.wheel, height: 0.22, tessellation: 16 }, scene)
        wheel.parent = root
        wheel.rotation.z = Math.PI / 2
        wheel.position.set(side * (spec.w * 0.5), -spec.h * 0.48, end * spec.d * 0.32)
        wheel.material = rubber
        wheel.isPickable = false
        const rim = MeshBuilder.CreateCylinder('traffic-rim-' + index + '-' + side + '-' + end, { diameter: spec.wheel * 0.48, height: 0.235, tessellation: 12 }, scene)
        rim.parent = root
        rim.rotation.z = Math.PI / 2
        rim.position.copyFrom(wheel.position)
        rim.material = chrome
        rim.isPickable = false
      }
    }
    // Front/rear bumpers, grille, registration plate and paired lamps.
    addBox('traffic-front-bumper-' + index, { width: spec.w * 1.02, height: 0.13, depth: 0.13 }, [0, -spec.h * 0.2, spec.d * 0.51], chrome)
    addBox('traffic-rear-bumper-' + index, { width: spec.w * 1.02, height: 0.13, depth: 0.13 }, [0, -spec.h * 0.2, -spec.d * 0.51], chrome)
    addBox('traffic-grille-' + index, { width: spec.w * 0.34, height: 0.19, depth: 0.035 }, [0, 0.02, spec.d * 0.515], grille)
    for (const side of [-1, 1]) {
      addBox('traffic-headlamp-' + index + '-' + side, { width: 0.34, height: 0.13, depth: 0.045 }, [side * spec.w * 0.32, 0.12, spec.d * 0.516], headlamp)
      addBox('traffic-taillamp-' + index + '-' + side, { width: 0.3, height: 0.14, depth: 0.045 }, [side * spec.w * 0.32, 0.12, -spec.d * 0.516], tailLamp)
    }
    const carsOnRoute = Math.ceil(20 / routes.length)
    const slot = Math.floor(index / routes.length)
    const progress = (slot + 0.5) / carsOnRoute
    const initialPosition = route.start + (route.end - route.start) * progress
    const x = route.axis === 'x' ? initialPosition : route.lane
    const z = route.axis === 'x' ? route.lane : initialPosition
    root.position.set(x, level2TerrainHeight(x, z) + 0.72, z)
    root.rotation.y = route.axis === 'x' ? (route.speed > 0 ? Math.PI / 2 : -Math.PI / 2) : (route.speed > 0 ? 0 : Math.PI)
    root.metadata = { trafficCar: true, design: ['sedan', 'SUV', 'coupe', 'van', 'sport'][variant], followsRoad: true }
    return { root, route: { ...route }, index }
  })
}


function createParkedTownVehicles(scene) {
  const paints = [
    new Color3(0.68, 0.7, 0.71), new Color3(0.055, 0.075, 0.095),
    new Color3(0.48, 0.075, 0.055), new Color3(0.12, 0.2, 0.29),
    new Color3(0.62, 0.55, 0.4), new Color3(0.18, 0.22, 0.2),
    new Color3(0.72, 0.73, 0.69), new Color3(0.08, 0.24, 0.3),
  ]
  const glass = makeMaterial(scene, 'parked-town-vehicle-glass', new Color3(0.035, 0.09, 0.13))
  const rubber = makeMaterial(scene, 'parked-town-vehicle-rubber', new Color3(0.018, 0.02, 0.022))
  const chrome = makeMaterial(scene, 'parked-town-vehicle-trim', new Color3(0.42, 0.46, 0.48))
  const placements = [
    [-149, -192, 0, 0], [-149, -164, 0, 1], [-83, -88, 0, 2],
    [-83, -38, 0, 3], [101, -188, 0, 4], [101, -128, 0, 5],
    [167, -91, 0, 6], [167, -42, 0, 7], [-201, -137, Math.PI / 2, 0],
    [-112, -137, Math.PI / 2, 1], [72, -137, Math.PI / 2, 2],
    [204, -137, Math.PI / 2, 3], [-201, 80, Math.PI / 2, 4],
    [-112, 80, Math.PI / 2, 5], [72, 80, Math.PI / 2, 6],
    [204, 80, Math.PI / 2, 7], [-201, 166, Math.PI / 2, 2],
    [72, 166, Math.PI / 2, 3],
  ]
  return placements.map(([x, z, rotation, type], index) => {
    const root = new TransformNode('parked-town-vehicle-' + index, scene)
    const suv = type === 1 || type === 5
    const van = type === 3
    const sport = type === 2 || type === 7
    const width = suv ? 2.05 : 1.82
    const length = van ? 4.8 : sport ? 4.05 : 4.35
    const body = MeshBuilder.CreateBox('parked-vehicle-body-' + index, {
      width, height: suv ? 0.78 : 0.58, depth: length,
    }, scene)
    body.parent = root
    body.position.y = 0.68
    body.material = makeMaterial(scene, 'parked-vehicle-paint-' + index, paints[index % paints.length])
    const cabin = MeshBuilder.CreateBox('parked-vehicle-cabin-' + index, {
      width: width * 0.84, height: suv ? 0.86 : 0.72, depth: van ? 2.35 : 2.1,
    }, scene)
    cabin.parent = root
    cabin.position.set(0, 1.31, -0.05)
    cabin.material = glass
    const roof = MeshBuilder.CreateBox('parked-vehicle-roof-' + index, {
      width: width * 0.82, height: 0.12, depth: van ? 2.3 : 1.95,
    }, scene)
    roof.parent = root
    roof.position.set(0, 1.76, -0.05)
    roof.material = body.material
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const wheel = MeshBuilder.CreateCylinder('parked-vehicle-wheel-' + index + '-' + side + '-' + end, {
        diameter: suv ? 0.78 : 0.68, height: 0.24, tessellation: 12,
      }, scene)
      wheel.parent = root
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(side * (width / 2 + 0.04), 0.38, end * (length * 0.32))
      wheel.material = rubber
      const rim = MeshBuilder.CreateCylinder('parked-vehicle-rim-' + index + '-' + side + '-' + end, {
        diameter: 0.34, height: 0.255, tessellation: 12,
      }, scene)
      rim.parent = root
      rim.rotation.z = Math.PI / 2
      rim.position.copyFrom(wheel.position)
      rim.material = chrome
    }
    root.position.set(x, level2TerrainHeight(x, z), z)
    root.rotation.y = rotation
    root.metadata = { parkedVehicle: true, vehicleType: van ? 'van' : suv ? 'SUV' : sport ? 'coupe' : 'sedan' }
    return root
  })
}

function createArmoredPlayerCar(scene) {
  // CC0 realistic military utility 4x4 GLB (19,980 triangles, 2.3 MB).
  // Keep a stable transform root so existing driving/camera code can use it
  // immediately while the textured model streams in.
  const root = new TransformNode('ontors-military-player-jeep', scene)
  root.position.set(18, level2TerrainHeight(18, 72) + 0.82, 72)
  root.metadata = {
    bulletproof: true,
    vehicleType: 'military-4x4',
    seats: 4,
    // Local cabin position: left-hand driver seat, slightly above the floor.
    driverSeat: { x: -0.38, y: 1.12, z: 0.12 },
  }
  root.rotation.y = 0

  const assetRoot = 'https://cdn.mint.gg/owned-artifacts/'
  const assetFile = '1c1ca8fff6599ffa1c6c4a3865f254e98d0a50c8b233d9a6709272b0d2a39fa5'
  SceneLoader.ImportMeshAsync('', assetRoot, assetFile, scene, undefined, '.glb')
    .then(({ meshes }) => {
      if (root.isDisposed() || scene.isDisposed) {
        meshes.forEach(mesh => mesh.dispose(false, true))
        return
      }
      const importedRoot = meshes.find(mesh => mesh.name === '__root__') || meshes[0]
      if (!importedRoot) throw new Error('Military 4x4 GLB contained no meshes')
      importedRoot.parent = root
      importedRoot.scaling.setAll(2.7)
      importedRoot.position.set(0, 0, 0)
      // Keep the GLB's native forward axis aligned with the game's +Z movement vector.
      // A 180-degree visual rotation makes the jeep appear to drive backwards.
      importedRoot.rotation.y = 0
      const bounds = importedRoot.getHierarchyBoundingVectors(true)
      root.metadata.groundOffset = root.position.y - bounds.min.y
      root.position.y = level2TerrainHeight(root.position.x, root.position.z) + root.metadata.groundOffset
      for (const mesh of meshes) {
        mesh.isPickable = false
        mesh.checkCollisions = false
        mesh.metadata = { ...(mesh.metadata || {}), bulletproofVehiclePart: true }
      }
    })
    .catch(error => {
      console.error('ONTORS military 4x4 model failed to load:', error)
    })

  return root
}

export function createLevel2Island(scene, quality = {}) {
  createTerrain(scene, quality)
  createStreetNetwork(scene)
  createCityBuildings(scene)
  createCityLandmarks(scene)
  createTownDistricts(scene)
  createBigTownExpansion(scene)
  createStreetFurniture(scene)
  createCityAirport(scene, quality)
  // Moving traffic disabled: cars previously left the roads and entered the runway.
  const trafficCars = []
  const parkedVehicles = createParkedTownVehicles(scene)
  const playerCar = createArmoredPlayerCar(scene)

  const enemySpawnPoints = []
  for (let row = 0; row < 10; row += 1) {
    for (let column = 0; column < 20; column += 1) {
      let x = -665 + column * 70 + ((row * 13 + column * 7) % 13) - 6
      const z = -620 + row * 138 + ((column * 11 + row * 5) % 19) - 9
      // Keep the runway landing zone clear while distributing hostiles over the whole city.
      if (Math.abs(x) < 85 && z > -178 && z < 164) x += x >= 0 ? 135 : -135
      enemySpawnPoints.push(new Vector3(x, level2TerrainHeight(x, z), z))
    }
  }

  return {
    level: 2,
    name: 'ONTORS BIG TOWN — Urban Warzone',
    spawnPosition: new Vector3(5, level2TerrainHeight(5, 105), 105),
    enemySpawnPoints,
    treePoints: [],
    obstacles: [],
    pickups: [],
    mapRadius: CITY_RADIUS,
    runway: {
      x: 0,
      z: -8,
      width: 70,
      length: 300,
      surfaceY: level2TerrainHeight(0, -8) + 0.16,
    },
    trafficCars,
    parkedVehicles,
    playerCar,
  }
}
