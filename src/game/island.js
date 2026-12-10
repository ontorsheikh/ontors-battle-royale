import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Vector3,
  VertexData,
} from '@babylonjs/core'

const MAP_EXTENT = 360
const MAP_RADIUS = 160
const TERRAIN_SEGMENTS = 112

const clamp01 = value => Math.max(0, Math.min(1, value))
const smoothstep = value => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}

export function terrainHeight(x, z) {
  const radius = Math.hypot(x, z)
  const coast = smoothstep((MAP_RADIUS + 14 - radius) / 42)
  const ridgeOne = 10 * Math.exp(-(((x + 52) ** 2) / 1500 + ((z + 38) ** 2) / 2100))
  const ridgeTwo = 13 * Math.exp(-(((x - 54) ** 2) / 1900 + ((z - 28) ** 2) / 1500))
  const ridgeThree = 8 * Math.exp(-(((x + 84) ** 2) / 1900 + ((z - 62) ** 2) / 1200))
  const rolling = 0.8 * Math.sin(x * 0.045) * Math.cos(z * 0.038)
  return -3.35 + coast * (3.55 + ridgeOne + ridgeTwo + ridgeThree + rolling)
}

function createTerrain(scene) {
  const positions = []
  const colors = []
  const uvs = []
  const indices = []
  const step = MAP_EXTENT / TERRAIN_SEGMENTS

  for (let row = 0; row <= TERRAIN_SEGMENTS; row++) {
    const z = -MAP_EXTENT / 2 + row * step
    for (let column = 0; column <= TERRAIN_SEGMENTS; column++) {
      const x = -MAP_EXTENT / 2 + column * step
      const height = terrainHeight(x, z)
      positions.push(x, height, z)
      uvs.push(column / TERRAIN_SEGMENTS * 18, row / TERRAIN_SEGMENTS * 18)

      const broadNoise = Math.sin(x * 0.13 + z * 0.08) * 0.035
      const fineNoise = (Math.sin(x * 0.71 + z * 0.43) + Math.cos(z * 0.59 - x * 0.22)) * 0.018
      const noise = broadNoise + fineNoise
      const grassPatch = Math.sin(x * 0.19) * Math.cos(z * 0.17) * 0.018
      if (height < 1.6) {
        // Warm sand close to the waterline, with natural colour breakup.
        colors.push(0.53 + noise, 0.46 + noise, 0.32 + noise, 1)
      } else if (height > 10) {
        // Exposed rocky ridges.
        colors.push(0.34 + noise, 0.36 + noise, 0.32 + noise, 1)
      } else {
        // Several greens keep the island from reading as one flat green sheet.
        colors.push(0.17 + noise + grassPatch, 0.25 + noise + grassPatch, 0.15 + noise, 1)
      }

      if (row < TERRAIN_SEGMENTS && column < TERRAIN_SEGMENTS) {
        const a = row * (TERRAIN_SEGMENTS + 1) + column
        const b = a + 1
        const c = a + TERRAIN_SEGMENTS + 1
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }

  const terrain = new Mesh('island-terrain', scene)
  const vertexData = new VertexData()
  vertexData.positions = positions
  vertexData.indices = indices
  vertexData.colors = colors
  vertexData.uvs = uvs
  const normals = []
  VertexData.ComputeNormals(positions, indices, normals)
  vertexData.normals = normals
  vertexData.applyToMesh(terrain)
  terrain.useVertexColors = true
  terrain.isPickable = false

  const groundMaterial = new StandardMaterial('island-soil', scene)
  groundMaterial.diffuseColor = Color3.White()
  groundMaterial.specularColor = new Color3(0.08, 0.09, 0.07)
  terrain.material = groundMaterial

  // A lightly undulating water surface catches highlights without a costly shader.
  const ocean = MeshBuilder.CreateGround('open-water', {
    width: 440,
    height: 440,
    subdivisions: 48,
  }, scene)
  ocean.position.y = -2.95
  const waterPositions = ocean.getVerticesData('position')
  if (waterPositions) {
    for (let index = 0; index < waterPositions.length; index += 3) {
      const x = waterPositions[index]
      const z = waterPositions[index + 2]
      waterPositions[index + 1] = Math.sin(x * 0.075 + z * 0.035) * 0.055
        + Math.cos(z * 0.062 - x * 0.028) * 0.035
    }
    ocean.updateVerticesData('position', waterPositions)
    const waterNormals = []
    VertexData.ComputeNormals(waterPositions, ocean.getIndices(), waterNormals)
    ocean.updateVerticesData('normal', waterNormals)
  }
  ocean.isPickable = false
  const waterMaterial = new StandardMaterial('coastal-water', scene)
  waterMaterial.diffuseColor = new Color3(0.035, 0.16, 0.20)
  waterMaterial.emissiveColor = new Color3(0.012, 0.045, 0.06)
  waterMaterial.specularColor = new Color3(0.58, 0.68, 0.72)
  waterMaterial.specularPower = 96
  ocean.material = waterMaterial
}

function createEnvironment(scene) {
  // Full-size sky dome with a photographic-style blue-to-horizon gradient.
  const sky = MeshBuilder.CreateSphere('island-sky-dome', {
    diameter: 900,
    segments: 32,
    sideOrientation: Mesh.BACKSIDE,
  }, scene)
  const skyTexture = new DynamicTexture('natural-blue-sky-gradient', { width: 512, height: 256 }, scene, false)
  const skyContext = skyTexture.getContext()
  const skyGradient = skyContext.createLinearGradient(0, 0, 0, 256)
  skyGradient.addColorStop(0, '#287fc5')
  skyGradient.addColorStop(0.38, '#62a9dc')
  skyGradient.addColorStop(0.76, '#a9d2ed')
  skyGradient.addColorStop(1, '#d9e8ef')
  skyContext.fillStyle = skyGradient
  skyContext.fillRect(0, 0, 512, 256)
  skyTexture.update()
  const skyMaterial = new StandardMaterial('island-sky-material', scene)
  skyMaterial.backFaceCulling = false
  skyMaterial.disableLighting = true
  skyMaterial.emissiveTexture = skyTexture
  skyMaterial.diffuseColor = Color3.White()
  skyMaterial.specularColor = Color3.Black()
  sky.material = skyMaterial
  sky.isPickable = false
  sky.infiniteDistance = true
  sky.renderingGroupId = 0

  // Distant low-poly coastal mountains add depth beyond the playable island.
  const mountainMaterials = [0, 1, 2].map((index) => {
    const material = new StandardMaterial('distant-ridge-' + index, scene)
    const shade = 0.12 + index * 0.035
    material.diffuseColor = new Color3(shade, shade + 0.055, shade + 0.07)
    material.emissiveColor = new Color3(shade * 0.45, (shade + 0.055) * 0.45, (shade + 0.07) * 0.45)
    material.specularColor = Color3.Black()
    return material
  })
  let seed = 87123
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let index = 0; index < 26; index += 1) {
    const angle = (index / 26) * Math.PI * 2 + (random() - 0.5) * 0.12
    const radius = 178 + random() * 25
    const height = 22 + random() * 34
    const base = 22 + random() * 24
    const ridge = MeshBuilder.CreateCylinder('distant-coastal-peak-' + index, {
      height,
      diameterTop: 0.8 + random() * 2.5,
      diameterBottom: base,
      tessellation: 5,
    }, scene)
    ridge.position.set(Math.cos(angle) * radius, -3 + height / 2, Math.sin(angle) * radius)
    ridge.rotation.y = random() * Math.PI
    ridge.material = mountainMaterials[index % mountainMaterials.length]
    ridge.isPickable = false
  }

  // A seamless procedural cloud layer: soft, multi-scale cumulus forms on a sky shell.
  // This avoids the obvious stacked-sphere look of primitive cloud puffs.
  const cloudTexture = new DynamicTexture('procedural-cumulus-cloud-texture', {
    width: 1024,
    height: 512,
  }, scene, false)
  const cloudContext = cloudTexture.getContext()
  cloudContext.clearRect(0, 0, 1024, 512)
  let cloudSeed = 44219
  const cloudRandom = () => {
    cloudSeed = (cloudSeed * 1664525 + 1013904223) >>> 0
    return cloudSeed / 4294967296
  }

  // Broad, faint wisps first, then dense bright cloud tops and soft shaded bases.
  for (let band = 0; band < 18; band += 1) {
    const x = cloudRandom() * 1024
    const y = 95 + cloudRandom() * 255
    const width = 90 + cloudRandom() * 150
    const height = 18 + cloudRandom() * 35
    const gradient = cloudContext.createRadialGradient(x, y, 2, x, y, width)
    gradient.addColorStop(0, 'rgba(255,255,255,0.16)')
    gradient.addColorStop(0.55, 'rgba(245,250,255,0.09)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    cloudContext.fillStyle = gradient
    cloudContext.beginPath()
    cloudContext.ellipse(x, y, width, height, (cloudRandom() - 0.5) * 0.2, 0, Math.PI * 2)
    cloudContext.fill()
  }

  for (let cluster = 0; cluster < 30; cluster += 1) {
    const centerX = cloudRandom() * 1024
    const centerY = 115 + cloudRandom() * 235
    const clusterWidth = 28 + cloudRandom() * 52
    const puffCount = 7 + Math.floor(cloudRandom() * 9)
    for (let puff = 0; puff < puffCount; puff += 1) {
      const x = centerX + (cloudRandom() - 0.5) * clusterWidth * 2
      const y = centerY + (cloudRandom() - 0.5) * 35
      const radius = 13 + cloudRandom() * 34
      const gradient = cloudContext.createRadialGradient(x, y - radius * 0.16, radius * 0.05, x, y, radius)
      gradient.addColorStop(0, 'rgba(255,255,255,0.92)')
      gradient.addColorStop(0.42, 'rgba(255,255,255,0.78)')
      gradient.addColorStop(0.76, 'rgba(236,244,250,0.36)')
      gradient.addColorStop(1, 'rgba(225,238,248,0)')
      cloudContext.fillStyle = gradient
      cloudContext.beginPath()
      cloudContext.ellipse(x, y, radius * (1.25 + cloudRandom() * 0.8), radius * (0.55 + cloudRandom() * 0.45), 0, 0, Math.PI * 2)
      cloudContext.fill()
    }
    // A subtle cool-grey underside adds volume instead of flat white blobs.
    const shadeX = centerX
    const shadeY = centerY + 18
    const shade = cloudContext.createRadialGradient(shadeX, shadeY, 1, shadeX, shadeY, clusterWidth * 1.25)
    shade.addColorStop(0, 'rgba(132,163,188,0.20)')
    shade.addColorStop(1, 'rgba(132,163,188,0)')
    cloudContext.fillStyle = shade
    cloudContext.fillRect(shadeX - clusterWidth * 1.3, shadeY - 25, clusterWidth * 2.6, 55)
  }
  cloudTexture.hasAlpha = true
  cloudTexture.update()
  cloudTexture.wrapU = 1
  cloudTexture.wrapV = 0
  cloudTexture.uScale = 1
  cloudTexture.vScale = 0.72

  const cloudShell = MeshBuilder.CreateSphere('natural-cloud-layer', {
    diameter: 898,
    segments: 48,
    sideOrientation: Mesh.BACKSIDE,
  }, scene)
  const cloudMaterial = new StandardMaterial('natural-cloud-layer-material', scene)
  cloudMaterial.backFaceCulling = false
  cloudMaterial.disableLighting = true
  cloudMaterial.diffuseColor = Color3.White()
  cloudMaterial.emissiveColor = new Color3(0.78, 0.84, 0.90)
  cloudMaterial.opacityTexture = cloudTexture
  cloudMaterial.useAlphaFromDiffuseTexture = true
  cloudMaterial.alpha = 0.84
  cloudShell.material = cloudMaterial
  cloudShell.isPickable = false
  cloudShell.infiniteDistance = true
  // Keep transparent clouds in the sky render group so opaque gameplay meshes render in front.
  cloudShell.renderingGroupId = 0
  cloudMaterial.disableDepthWrite = true

  // Thin translucent rings read as distant surf without expensive water shaders.
  const surfMaterial = new StandardMaterial('coastal-surf-material', scene)
  surfMaterial.disableLighting = true
  surfMaterial.emissiveColor = new Color3(0.12, 0.34, 0.39)
  surfMaterial.diffuseColor = new Color3(0.16, 0.43, 0.48)
  surfMaterial.alpha = 0.26
  for (let index = 0; index < 3; index += 1) {
    const surf = MeshBuilder.CreateTorus('coastal-surf-' + index, {
      diameter: 316 + index * 5,
      thickness: 0.65,
      tessellation: 96,
    }, scene)
    surf.position.y = -2.72 + index * 0.015
    surf.rotation.x = Math.PI / 2
    surf.material = surfMaterial
    surf.isPickable = false
  }

  // Clouds drift across the sky while the shoreline surf gently breathes.
  let elapsed = 0
  scene.onBeforeRenderObservable.add(() => {
    const delta = scene.getEngine().getDeltaTime() / 1000
    elapsed += delta
    // Scroll the seamless cloud texture slowly so the cloud field drifts naturally.
    cloudTexture.uOffset = (cloudTexture.uOffset + delta * 0.0007) % 1
    for (let index = 0; index < 3; index += 1) {
      const surf = scene.getMeshByName('coastal-surf-' + index)
      if (!surf) continue
      const pulse = Math.sin(elapsed * 0.42 + index * 1.7)
      const scale = 1 + pulse * 0.012
      surf.scaling.set(scale, scale, 1)
    }
  })
}

function addObstacle(obstacles, x, z, width, depth, extra = 0) {
  obstacles.push({
    x,
    z,
    halfWidth: width / 2 + extra,
    halfDepth: depth / 2 + extra,
  })
}

function createStructure(scene, materials, obstacles, spec) {
  const y = terrainHeight(spec.x, spec.z)
  const body = MeshBuilder.CreateBox(spec.name + '-shell', {
    width: spec.width,
    height: spec.height,
    depth: spec.depth,
  }, scene)
  body.position.set(spec.x, y + spec.height / 2, spec.z)
  body.material = materials.concrete
  body.metadata = { blocksShot: true }
  body.isPickable = true

  const roof = MeshBuilder.CreateBox(spec.name + '-roof', {
    width: spec.width + 0.6,
    height: 0.38,
    depth: spec.depth + 0.6,
  }, scene)
  roof.position.set(spec.x, y + spec.height + 0.19, spec.z)
  roof.material = materials.roof
  roof.metadata = { blocksShot: true }
  roof.isPickable = true

  const door = MeshBuilder.CreateBox(spec.name + '-door', {
    width: 1.6,
    height: Math.min(2.6, spec.height - 0.5),
    depth: 0.12,
  }, scene)
  door.position.set(spec.x, y + Math.min(2.6, spec.height - 0.5) / 2, spec.z + spec.depth / 2 + 0.07)
  door.material = materials.darkMetal
  door.isPickable = false

  for (let side = -1; side <= 1; side += 2) {
    const window = MeshBuilder.CreateBox(spec.name + '-window-' + side, {
      width: 1.2,
      height: 0.8,
      depth: 0.1,
    }, scene)
    window.position.set(spec.x + side * spec.width * 0.28, y + spec.height * 0.65, spec.z + spec.depth / 2 + 0.08)
    window.material = materials.glass
    window.isPickable = false
  }

  addObstacle(obstacles, spec.x, spec.z, spec.width + 1.2, spec.depth + 1.2, 0.15)
}

function createTrees(scene, materials, obstacles, points) {
  const trunk = MeshBuilder.CreateCylinder('pine-trunk', {
    height: 2.6,
    diameter: 0.48,
    tessellation: 7,
  }, scene)
  trunk.material = materials.trunk
  trunk.isPickable = true
  trunk.metadata = { blocksShot: true }

  // Layered conifer crowns create a more natural tree silhouette than one round blob.
  const canopyTiers = [0, 1, 2].map((tier) => {
    const canopy = MeshBuilder.CreateCylinder('pine-canopy-tier-' + tier, {
      height: 2.45,
      diameterTop: 0.08,
      diameterBottom: 3.8 - tier * 0.72,
      tessellation: 7,
    }, scene)
    canopy.material = materials.canopy
    canopy.isPickable = false
    return canopy
  })

  let seed = 1931
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const settlements = [
    { x: -64, z: -64 }, { x: 54, z: -82 }, { x: 82, z: 42 },
    { x: -82, z: 23 }, { x: 40, z: 86 },
  ]
  let placed = 0
  let attempts = 0
  while (placed < 105 && attempts < 600) {
    attempts += 1
    const angle = random() * Math.PI * 2
    const radius = 19 + random() * 119
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    if (Math.hypot(x, z + 14) < 15) continue
    if (settlements.some(place => Math.hypot(x - place.x, z - place.z) < 19)) continue
    if (terrainHeight(x, z) < -0.2) continue

    const ground = terrainHeight(x, z)
    const scale = 0.78 + random() * 0.55
    const trunkMesh = placed === 0 ? trunk : trunk.createInstance('pine-trunk-' + placed)
    trunkMesh.position.set(x, ground + 1.3 * scale, z)
    trunkMesh.scaling.set(scale, scale, scale)
    trunkMesh.metadata = { blocksShot: true }
    trunkMesh.isPickable = true
    canopyTiers.forEach((canopy, tier) => {
      const canopyMesh = placed === 0
        ? canopy
        : canopy.createInstance('pine-canopy-' + placed + '-' + tier)
      canopyMesh.position.set(x, ground + (2.2 + tier * 1.05) * scale, z)
      canopyMesh.scaling.set(scale, scale * (0.9 + random() * 0.12), scale)
      canopyMesh.isPickable = false
    })
    addObstacle(obstacles, x, z, 0.9, 0.9, 0.2)
    points.push({ x, z })
    placed += 1
  }
}

function createFieldProps(scene, materials, obstacles) {
  const coverLocations = [
    [-15, -34], [18, -42], [-36, 22], [28, 36], [72, -20],
    [-102, -15], [12, 93], [-24, -98], [111, 12], [-117, 61],
  ]
  coverLocations.forEach(([x, z], index) => {
    const height = index % 3 === 0 ? 1.5 : 1.15
    const crate = MeshBuilder.CreateBox('field-crate-' + index, {
      width: 2.4,
      height,
      depth: 1.8,
    }, scene)
    crate.position.set(x, terrainHeight(x, z) + height / 2, z)
    crate.material = materials.crate
    crate.metadata = { blocksShot: true }
    crate.isPickable = true
    addObstacle(obstacles, x, z, 2.6, 2)

    const barrel = MeshBuilder.CreateCylinder('fuel-drum-' + index, {
      height: 1.1,
      diameter: 0.7,
      tessellation: 10,
    }, scene)
    barrel.position.set(x + 2.1, terrainHeight(x + 2.1, z) + 0.55, z + 0.4)
    barrel.material = materials.barrel
    barrel.metadata = { blocksShot: true }
    barrel.isPickable = true
    addObstacle(obstacles, x + 2.1, z + 0.4, 0.9, 0.9, 0.1)
  })
}

function createPickups(scene, materials) {
  const pickups = []
  const locations = [
    { x: 12, z: -18, type: 'ammo' },
    { x: -25, z: -25, type: 'medkit' },
    { x: 36, z: 24, type: 'ammo' },
    { x: -46, z: 44, type: 'medkit' },
    { x: 70, z: -52, type: 'ammo' },
    { x: -94, z: -36, type: 'medkit' },
    { x: 100, z: 70, type: 'ammo' },
    { x: -30, z: 112, type: 'medkit' },
    { x: 18, z: 76, type: 'armor' },
    { x: -112, z: -78, type: 'armor' },
    { x: 118, z: -82, type: 'armor' },
  ]
  for (const [index, pickup] of locations.entries()) {
    const material = pickup.type === 'medkit' ? materials.medkit
      : pickup.type === 'armor' ? materials.armor
        : materials.ammo
    const crate = MeshBuilder.CreateBox(pickup.type + '-pickup-' + index, {
      width: 0.9,
      height: 0.55,
      depth: 0.75,
    }, scene)
    crate.position.set(pickup.x, terrainHeight(pickup.x, pickup.z) + 0.55, pickup.z)
    crate.material = material
    crate.isPickable = false
    const marker = MeshBuilder.CreateBox('pickup-marker-' + index, {
      width: 0.16,
      height: 0.82,
      depth: 0.16,
    }, scene)
    marker.position.set(pickup.x, terrainHeight(pickup.x, pickup.z) + 1.25, pickup.z)
    marker.material = material
    marker.isPickable = false
    pickups.push({ mesh: crate, marker, type: pickup.type })
  }
  return pickups
}

export function createIsland(scene) {
  createTerrain(scene)
  createEnvironment(scene)

  const materials = {
    concrete: new StandardMaterial('weathered-concrete', scene),
    roof: new StandardMaterial('oxidized-roofing', scene),
    darkMetal: new StandardMaterial('dark-metal', scene),
    glass: new StandardMaterial('smoked-glass', scene),
    trunk: new StandardMaterial('pine-bark', scene),
    canopy: new StandardMaterial('pine-needles', scene),
    crate: new StandardMaterial('supply-crate', scene),
    barrel: new StandardMaterial('fuel-drum', scene),
    medkit: new StandardMaterial('medical-supply', scene),
    ammo: new StandardMaterial('ammunition-supply', scene),
    armor: new StandardMaterial('armor-supply', scene),
  }
  materials.concrete.diffuseColor = new Color3(0.31, 0.33, 0.30)
  materials.roof.diffuseColor = new Color3(0.17, 0.21, 0.19)
  materials.darkMetal.diffuseColor = new Color3(0.10, 0.13, 0.12)
  materials.glass.diffuseColor = new Color3(0.09, 0.16, 0.17)
  materials.trunk.diffuseColor = new Color3(0.20, 0.15, 0.10)
  materials.canopy.diffuseColor = new Color3(0.12, 0.20, 0.13)
  materials.crate.diffuseColor = new Color3(0.35, 0.31, 0.21)
  materials.barrel.diffuseColor = new Color3(0.27, 0.29, 0.24)
  materials.medkit.diffuseColor = new Color3(0.62, 0.75, 0.60)
  materials.medkit.emissiveColor = new Color3(0.09, 0.12, 0.08)
  materials.ammo.diffuseColor = new Color3(0.62, 0.49, 0.24)
  materials.armor.diffuseColor = new Color3(0.24, 0.48, 0.62)
  materials.armor.emissiveColor = new Color3(0.04, 0.10, 0.14)
  for (const material of Object.values(materials)) {
    material.specularColor = new Color3(0.08, 0.09, 0.07)
  }

  const obstacles = []
  const settlements = [
    { name: 'north-watch', x: -64, z: -64, width: 14, depth: 10, height: 5.2 },
    { name: 'east-barracks', x: 54, z: -82, width: 11, depth: 9, height: 3.8 },
    { name: 'coastal-depot', x: 82, z: 42, width: 13, depth: 10, height: 4.2 },
    { name: 'radar-station', x: -82, z: 23, width: 12, depth: 12, height: 4.8 },
    { name: 'south-outpost', x: 40, z: 86, width: 10, depth: 8, height: 3.6 },
  ]
  settlements.forEach(spec => createStructure(scene, materials, obstacles, spec))

  const treePoints = []
  createTrees(scene, materials, obstacles, treePoints)
  createFieldProps(scene, materials, obstacles)
  const pickups = createPickups(scene, materials)

  const enemySpawnPoints = [
    new Vector3(-38, terrainHeight(-38, -70), -70),
    new Vector3(44, terrainHeight(44, -58), -58),
    new Vector3(-88, terrainHeight(-88, 10), 10),
    new Vector3(88, terrainHeight(88, 16), 16),
    new Vector3(45, terrainHeight(45, 70), 70),
    new Vector3(-28, terrainHeight(-28, 94), 94),
    new Vector3(105, terrainHeight(105, -25), -25),
    new Vector3(-105, terrainHeight(-105, -50), -50),
  ]

  return {
    obstacles,
    pickups,
    enemySpawnPoints,
    spawnPosition: new Vector3(0, terrainHeight(0, -14), -14),
    treePoints,
  }
}

export function isBlocked(x, z, radius, obstacles) {
  return obstacles.some(obstacle =>
    Math.abs(x - obstacle.x) < obstacle.halfWidth + radius &&
    Math.abs(z - obstacle.z) < obstacle.halfDepth + radius,
  )
}
