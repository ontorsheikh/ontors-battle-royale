import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData,
} from '@babylonjs/core'

const MAP_EXTENT = 560
const MAP_RADIUS = 240
const TERRAIN_SEGMENTS = 128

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
  const segments = quality.terrainSegments ?? TERRAIN_SEGMENTS
  const step = MAP_EXTENT / segments

  for (let row = 0; row <= segments; row++) {
    const z = -MAP_EXTENT / 2 + row * step
    for (let column = 0; column <= segments; column++) {
      const x = -MAP_EXTENT / 2 + column * step
      const naturalHeight = terrainHeight(x, z)
      // Level 1 runway sits on a deliberately flattened terrain corridor.
      // Blend the surrounding shoulders smoothly so hills cannot poke through
      // the asphalt or leave a sudden terrain wall beside the airstrip.
      const runwayBaseHeight = terrainHeight(0, -90)
      const runwayXBlend = 1 - smoothstep((Math.abs(x) - 22) / 16)
      const runwayZBlend = 1 - smoothstep((Math.abs(z + 90) - 70) / 16)
      const runwayBlend = runwayXBlend * runwayZBlend
      const height = naturalHeight * (1 - runwayBlend) + runwayBaseHeight * runwayBlend
      positions.push(x, height, z)
      uvs.push(column / segments * 18, row / segments * 18)

      const broadNoise = Math.sin(x * 0.13 + z * 0.08) * 0.035
      const fineNoise = (Math.sin(x * 0.71 + z * 0.43) + Math.cos(z * 0.59 - x * 0.22)) * 0.018
      const noise = broadNoise + fineNoise
      const grassPatch = Math.sin(x * 0.19) * Math.cos(z * 0.17) * 0.018
      if (height < 1.6) {
        colors.push(0.58 + noise, 0.49 + noise, 0.34 + noise, 1)
      } else if (height > 10) {
        colors.push(0.38 + noise, 0.39 + noise, 0.35 + noise, 1)
      } else if (x < -72 && z > 8) {
        // Amber autumn woodland.
        colors.push(0.30 + noise, 0.29 + noise, 0.12 + noise, 1)
      } else if (x > 72 && z > 12) {
        // Dry golden grassland.
        colors.push(0.34 + noise, 0.34 + noise, 0.17 + noise, 1)
      } else if (x < -72 && z < -28) {
        // Deep shadowy evergreen forest.
        colors.push(0.11 + noise, 0.19 + noise, 0.14 + noise, 1)
      } else if (z < -82) {
        // Lush jungle clearing.
        colors.push(0.13 + noise, 0.31 + noise, 0.17 + noise, 1)
      } else {
        colors.push(0.18 + noise + grassPatch, 0.27 + noise + grassPatch, 0.15 + noise, 1)
      }

      if (row < segments && column < segments) {
        const a = row * (segments + 1) + column
        const b = a + 1
        const c = a + segments + 1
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
  groundMaterial.diffuseTexture = createNaturalGroundTexture(scene, quality, 'level-1-ground-detail')
  groundMaterial.diffuseTexture.uScale = 1
  groundMaterial.diffuseTexture.vScale = 1
  groundMaterial.specularPower = 18
  terrain.material = groundMaterial

  // A lightly undulating water surface catches highlights without a costly shader.
  const ocean = MeshBuilder.CreateGround('open-water', {
    width: 600,
    height: 600,
    subdivisions: quality.waterSegments ?? 48,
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

function createEnvironment(scene, quality = {}) {
  // Full-size sky dome with a photographic-style blue-to-horizon gradient.
  const sky = MeshBuilder.CreateSphere('island-sky-dome', {
    diameter: 900,
    segments: quality.skySegments ?? 32,
    sideOrientation: Mesh.BACKSIDE,
  }, scene)
  const skyTextureWidth = quality.textureSize ?? 512
  const skyTextureHeight = skyTextureWidth / 2
  const skyTexture = new DynamicTexture('natural-blue-sky-gradient', {
    width: skyTextureWidth,
    height: skyTextureHeight,
  }, scene, false)
  const skyContext = skyTexture.getContext()
  skyContext.scale(skyTextureWidth / 512, skyTextureHeight / 256)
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
  const cloudTextureWidth = Math.min(1024, (quality.textureSize ?? 512) * 2)
  const cloudTextureHeight = cloudTextureWidth / 2
  const cloudTexture = new DynamicTexture('procedural-cumulus-cloud-texture', {
    width: cloudTextureWidth,
    height: cloudTextureHeight,
  }, scene, false)
  const cloudContext = cloudTexture.getContext()
  cloudContext.clearRect(0, 0, cloudTextureWidth, cloudTextureHeight)
  cloudContext.scale(cloudTextureWidth / 1024, cloudTextureHeight / 512)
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
    segments: quality.cloudSegments ?? 48,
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
      diameter: 396 + index * 5,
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
  const species = [
    { name: 'pine', trunk: [2.8, 0.46], crown: 'cone', crownSize: 4.0, color: new Color3(0.12, 0.23, 0.14) },
    { name: 'broadleaf', trunk: [3.1, 0.58], crown: 'sphere', crownSize: 3.7, color: new Color3(0.20, 0.34, 0.16) },
    { name: 'autumn', trunk: [3.0, 0.52], crown: 'sphere', crownSize: 3.5, color: new Color3(0.55, 0.25, 0.08) },
    { name: 'jungle', trunk: [3.4, 0.42], crown: 'sphere', crownSize: 3.2, color: new Color3(0.09, 0.30, 0.19) },
    { name: 'drywood', trunk: [2.5, 0.62], crown: 'cone', crownSize: 2.8, color: new Color3(0.38, 0.31, 0.17) },
  ]
  const prototypes = species.map((type, index) => {
    const bark = new StandardMaterial('tree-bark-' + type.name, scene)
    bark.diffuseColor = new Color3(0.23 + index * 0.012, 0.16 + index * 0.006, 0.10)
    bark.specularColor = Color3.Black()
    const leaves = new StandardMaterial('tree-leaves-' + type.name, scene)
    leaves.diffuseColor = type.color
    leaves.specularColor = Color3.Black()
    const trunk = MeshBuilder.CreateCylinder('tree-prototype-trunk-' + type.name, {
      height: type.trunk[0], diameter: type.trunk[1], tessellation: 6,
    }, scene)
    trunk.position.y = -1000
    trunk.material = bark
    trunk.isPickable = false
    const crownParts = []
    if (type.crown === 'cone') {
      const crown = MeshBuilder.CreateCylinder('tree-prototype-crown-' + type.name, {
        height: type.crownSize, diameterTop: 0.08, diameterBottom: type.crownSize,
        tessellation: 6,
      }, scene)
      crown.position.y = -1000
      crown.material = leaves
      crown.isPickable = false
      crownParts.push({ mesh: crown, y: type.trunk[0] * 0.72, scale: 1 })
      if (index === 0) {
        const upper = MeshBuilder.CreateCylinder('tree-prototype-upper-' + type.name, {
          height: 2.3, diameterTop: 0.04, diameterBottom: 2.6, tessellation: 6,
        }, scene)
        upper.position.y = -1000
        upper.material = leaves
        upper.isPickable = false
        crownParts.push({ mesh: upper, y: type.trunk[0] * 0.72 + 1.25, scale: 0.78 })
      }
    } else {
      const crown = MeshBuilder.CreateSphere('tree-prototype-crown-' + type.name, {
        diameter: type.crownSize, segments: 5,
      }, scene)
      crown.position.y = -1000
      crown.material = leaves
      crown.isPickable = false
      crownParts.push({ mesh: crown, y: type.trunk[0] * 0.82, scale: 1 })
      if (type.name === 'jungle') {
        const upper = MeshBuilder.CreateSphere('tree-prototype-upper-' + type.name, {
          diameter: type.crownSize * 0.68, segments: 5,
        }, scene)
        upper.position.y = -1000
        upper.material = leaves
        upper.isPickable = false
        crownParts.push({ mesh: upper, y: type.trunk[0] * 1.18, scale: 0.9 })
      }
    }
    return { trunk, crownParts }
  })

  let seed = 7391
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
  while (placed < 235 && attempts < 1550) {
    attempts += 1
    const angle = random() * Math.PI * 2
    const radius = 22 + random() * 188
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    if (Math.hypot(x, z + 14) < 17) continue
    if (Math.abs(x + 75) < 5.2) continue // Keep the relocated railway and passing train corridor clear.
    if (Math.abs(x) < 23 && z > -162 && z < -18) continue // Keep the Level 1 aircraft runway unobstructed.
    if (settlements.some(place => Math.hypot(x - place.x, z - place.z) < 20)) continue
    if (terrainHeight(x, z) < -0.2) continue

    let speciesIndex = Math.floor(random() * species.length)
    if (x < -72 && z > 8) speciesIndex = 2
    else if (x > 72 && z > 12) speciesIndex = 4
    else if (x < -72 && z < -28) speciesIndex = 0
    else if (z < -82) speciesIndex = 3
    const type = prototypes[speciesIndex]
    const ground = terrainHeight(x, z)
    const scale = 0.72 + random() * 0.62
    const trunk = type.trunk.createInstance('tree-' + placed + '-trunk')
    trunk.position.set(x, ground + species[speciesIndex].trunk[0] * scale / 2, z)
    trunk.scaling.setAll(scale)
    trunk.isPickable = true
    trunk.metadata = { blocksShot: true }
    for (let part = 0; part < type.crownParts.length; part += 1) {
      const crownSpec = type.crownParts[part]
      const crown = crownSpec.mesh.createInstance('tree-' + placed + '-crown-' + part)
      crown.position.set(x, ground + crownSpec.y * scale, z)
      crown.scaling.setAll(scale * crownSpec.scale)
      crown.isPickable = false
    }
    addObstacle(obstacles, x, z, 0.9, 0.9, 0.2)
    points.push({ x, z, species: species[speciesIndex].name })
    placed += 1
  }
}

function createIslandGroundDetails(scene, quality = {}, obstacles = []) {
  // Lightweight instanced vegetation: a few shared meshes keep draw calls low.
  const profile = quality.name || 'low'
  const bladeCount = profile === 'low' ? 420 : profile === 'medium' ? 760 : 1180
  const grassMaterials = [
    new StandardMaterial('island-grass-blade-deep', scene),
    new StandardMaterial('island-grass-blade-bright', scene),
    new StandardMaterial('island-grass-blade-dry', scene),
  ]
  grassMaterials[0].diffuseColor = new Color3(0.10, 0.25, 0.09)
  grassMaterials[1].diffuseColor = new Color3(0.22, 0.38, 0.12)
  grassMaterials[2].diffuseColor = new Color3(0.38, 0.34, 0.13)
  grassMaterials.forEach(material => { material.specularColor = Color3.Black(); material.backFaceCulling = false })

  const grassPrototypes = grassMaterials.map((material, index) => {
    const blade = MeshBuilder.CreatePlane('island-grass-prototype-' + index, {
      width: index === 2 ? 0.20 : 0.16,
      height: index === 2 ? 0.78 : 0.95,
      sideOrientation: Mesh.DOUBLESIDE,
    }, scene)
    blade.material = material
    blade.isPickable = false
    blade.position.y = -1000
    return blade
  })

  let seed = 918273
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  let made = 0
  let attempts = 0
  while (made < bladeCount && attempts < bladeCount * 5) {
    attempts += 1
    const angle = random() * Math.PI * 2
    const radius = 18 + random() * 202
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const ground = terrainHeight(x, z)
    // Leave the runway, railway, settlements and shoreline gameplay areas clear.
    if (ground < 0.15 || Math.abs(x) < 25 && z > -164 && z < -16) continue
    if (Math.abs(x + 75) < 7 || Math.hypot(x, z + 14) < 18) continue
    if (obstacles.some(item => Math.abs(x - item.x) < item.halfWidth + 1.5 && Math.abs(z - item.z) < item.halfDepth + 1.5)) continue
    const species = Math.floor(random() * grassPrototypes.length)
    const blade = grassPrototypes[species].createInstance('island-grass-blade-' + made)
    blade.position.set(x, ground + 0.34, z)
    blade.rotation.y = random() * Math.PI
    const scale = 0.55 + random() * 0.85
    blade.scaling.set(scale, scale, scale)
    blade.isPickable = false
    made += 1
  }

  // Small rock and shrub clusters add readable ground-level detail without
  // introducing individual materials or expensive high-poly meshes.
  const rockMaterial = new StandardMaterial('island-rock-material', scene)
  rockMaterial.diffuseColor = new Color3(0.31, 0.32, 0.29)
  rockMaterial.specularColor = new Color3(0.035, 0.035, 0.03)
  const rockPrototype = MeshBuilder.CreatePolyhedron('island-rock-prototype', {
    type: 1, size: 1,
  }, scene)
  rockPrototype.material = rockMaterial
  rockPrototype.position.y = -1000
  rockPrototype.isPickable = false

  const shrubMaterial = new StandardMaterial('island-shrub-material', scene)
  shrubMaterial.diffuseColor = new Color3(0.13, 0.27, 0.11)
  shrubMaterial.specularColor = Color3.Black()
  const shrubPrototype = MeshBuilder.CreateSphere('island-shrub-prototype', {
    diameter: 1, segments: 5,
  }, scene)
  shrubPrototype.material = shrubMaterial
  shrubPrototype.position.y = -1000
  shrubPrototype.isPickable = false

  const propCount = profile === 'low' ? 64 : profile === 'medium' ? 110 : 160
  let props = 0
  attempts = 0
  while (props < propCount && attempts < propCount * 8) {
    attempts += 1
    const angle = random() * Math.PI * 2
    const radius = 24 + random() * 196
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const ground = terrainHeight(x, z)
    if (ground < 0.2 || Math.abs(x) < 27 && z > -164 && z < -16) continue
    if (Math.abs(x + 75) < 8 || Math.hypot(x, z + 14) < 19) continue
    if (obstacles.some(item => Math.abs(x - item.x) < item.halfWidth + 2 && Math.abs(z - item.z) < item.halfDepth + 2)) continue
    const rock = rockPrototype.createInstance('island-rock-' + props)
    rock.position.set(x, ground + 0.22, z)
    rock.scaling.set(0.45 + random() * 0.9, 0.25 + random() * 0.5, 0.4 + random() * 0.8)
    rock.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.4)
    rock.isPickable = false
    if (props % 2 === 0) {
      const shrub = shrubPrototype.createInstance('island-shrub-' + props)
      shrub.position.set(x + 1.1, ground + 0.42, z - 0.7)
      shrub.scaling.set(1.0 + random() * 0.7, 0.65 + random() * 0.45, 0.9 + random() * 0.6)
      shrub.isPickable = false
    }
    props += 1
  }

  // The prototypes stay hidden; instances share their geometry and materials.
  grassPrototypes.forEach(mesh => mesh.setEnabled(false))
  rockPrototype.setEnabled(false)
  shrubPrototype.setEnabled(false)
}

function createFieldProps(scene, materials, obstacles) {
  const coverLocations = [
    [-15, -34], [18, -42], [-36, 22], [28, 36], [72, -20],
    [-102, -15], [12, 93], [-24, -98], [111, 12], [-117, 61],
  ]
  coverLocations.forEach(([x, z], index) => {
    if (Math.abs(x) < 25 && z > -162 && z < -18) return // Keep the aircraft runway clear.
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

function createWildlife(scene) {
  const coat = new StandardMaterial('wildlife-deer-coat', scene)
  coat.diffuseColor = new Color3(0.48, 0.29, 0.15)
  coat.specularColor = new Color3(0.06, 0.05, 0.04)
  const darkCoat = new StandardMaterial('wildlife-deer-dark-coat', scene)
  darkCoat.diffuseColor = new Color3(0.20, 0.12, 0.07)
  darkCoat.specularColor = Color3.Black()
  const antler = new StandardMaterial('wildlife-antler', scene)
  antler.diffuseColor = new Color3(0.62, 0.52, 0.36)
  antler.specularColor = Color3.Black()
  const birdFeather = new StandardMaterial('wildlife-bird-feather', scene)
  birdFeather.diffuseColor = new Color3(0.12, 0.17, 0.15)
  birdFeather.specularColor = Color3.Black()
  const birdWing = new StandardMaterial('wildlife-bird-wing', scene)
  birdWing.diffuseColor = new Color3(0.075, 0.10, 0.095)
  birdWing.specularColor = Color3.Black()

  const deerHerd = [
    { x: -36, z: 4, radius: 7, speed: 0.18, phase: 0.4 },
    { x: 25, z: 58, radius: 9, speed: 0.14, phase: 2.2 },
    { x: -108, z: 76, radius: 8, speed: 0.16, phase: 4.1 },
  ].map((spec, index) => {
    const root = new TransformNode('roaming-deer-' + index, scene)
    const body = MeshBuilder.CreateSphere('deer-body-' + index, { diameter: 1, segments: 8 }, scene)
    body.scaling.set(0.88, 0.48, 0.42)
    body.position.set(0, 1.18, 0)
    body.parent = root
    body.material = coat
    body.isPickable = false

    const neck = MeshBuilder.CreateCylinder('deer-neck-' + index, {
      height: 0.82, diameterTop: 0.19, diameterBottom: 0.31, tessellation: 7,
    }, scene)
    neck.position.set(0, 1.55, 0.29)
    neck.rotation.x = -0.22
    neck.rotation.z = -0.18
    neck.parent = root
    neck.material = coat
    neck.isPickable = false

    const head = MeshBuilder.CreateSphere('deer-head-' + index, { diameter: 0.42, segments: 7 }, scene)
    head.scaling.set(0.78, 0.78, 1)
    head.position.set(0, 1.91, 0.55)
    head.parent = root
    head.material = coat
    head.isPickable = false

    const muzzle = MeshBuilder.CreateSphere('deer-muzzle-' + index, { diameter: 0.19, segments: 6 }, scene)
    muzzle.position.set(0, 1.83, 0.76)
    muzzle.parent = root
    muzzle.material = darkCoat
    muzzle.isPickable = false

    const legs = []
    for (const side of [-1, 1]) {
      for (const along of [-1, 1]) {
        const leg = MeshBuilder.CreateCylinder('deer-leg-' + index + '-' + side + '-' + along, {
          height: 0.72, diameterTop: 0.095, diameterBottom: 0.12, tessellation: 6,
        }, scene)
        leg.position.set(side * 0.27, 0.53, along * 0.25)
        leg.parent = root
        leg.material = darkCoat
        leg.isPickable = false
        legs.push({ mesh: leg, phase: (side + along) * 0.8 })
      }
    }

    const tail = MeshBuilder.CreateSphere('deer-tail-' + index, { diameter: 0.25, segments: 6 }, scene)
    tail.position.set(0, 1.35, -0.43)
    tail.parent = root
    tail.material = darkCoat
    tail.isPickable = false

    // Small branching antlers give the deer a recognizable silhouette.
    if (index !== 1) {
      for (const side of [-1, 1]) {
        const antlerStem = MeshBuilder.CreateCylinder('deer-antler-stem-' + index + '-' + side, {
          height: 0.48, diameter: 0.055, tessellation: 5,
        }, scene)
        antlerStem.position.set(side * 0.13, 2.18, 0.48)
        antlerStem.rotation.z = side * -0.28
        antlerStem.parent = root
        antlerStem.material = antler
        antlerStem.isPickable = false
        const tine = MeshBuilder.CreateCylinder('deer-antler-tine-' + index + '-' + side, {
          height: 0.23, diameter: 0.04, tessellation: 5,
        }, scene)
        tine.position.set(side * 0.22, 2.32, 0.47)
        tine.rotation.z = side * -0.7
        tine.parent = root
        tine.material = antler
        tine.isPickable = false
      }
    }

    root.position.set(spec.x, terrainHeight(spec.x, spec.z), spec.z)
    return { ...spec, root, legs }
  })

  const birds = Array.from({ length: 6 }, (_, index) => {
    const root = new TransformNode('circling-bird-' + index, scene)
    const body = MeshBuilder.CreateSphere('bird-body-' + index, { diameter: 0.42, segments: 6 }, scene)
    body.scaling.set(0.7, 0.48, 1.45)
    body.parent = root
    body.material = birdFeather
    body.isPickable = false

    const beak = MeshBuilder.CreateCylinder('bird-beak-' + index, {
      height: 0.2, diameterTop: 0, diameterBottom: 0.11, tessellation: 5,
    }, scene)
    beak.rotation.x = Math.PI / 2
    beak.position.z = 0.28
    beak.parent = root
    beak.material = antler
    beak.isPickable = false

    const wings = [-1, 1].map(side => {
      const wing = MeshBuilder.CreateBox('bird-wing-' + index + '-' + side, {
        width: 0.72, height: 0.055, depth: 0.34,
      }, scene)
      wing.position.set(side * 0.28, 0.04, 0)
      wing.parent = root
      wing.material = birdWing
      wing.isPickable = false
      return { mesh: wing, side }
    })
    return { root, wings, phase: index * 1.05, radius: 30 + index * 8, speed: 0.055 + index * 0.003, height: 13 + (index % 3) * 2 }
  })

  let elapsed = 0
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05)
    elapsed += dt
    for (const deer of deerHerd) {
      const angle = deer.phase + elapsed * deer.speed
      const x = deer.x + Math.cos(angle) * deer.radius
      const z = deer.z + Math.sin(angle) * deer.radius
      deer.root.position.set(x, terrainHeight(x, z), z)
      deer.root.rotation.y = -angle
      const stride = Math.sin(elapsed * 5.2 + deer.phase) * 0.38
      deer.legs.forEach((leg, index) => {
        leg.mesh.rotation.x = Math.sin(elapsed * 5.2 + deer.phase + leg.phase + index * 0.5) * 0.34
      })
      deer.root.position.y += Math.abs(stride) * 0.025
    }
    for (const bird of birds) {
      const angle = bird.phase + elapsed * bird.speed
      bird.root.position.set(
        Math.cos(angle) * bird.radius,
        bird.height + Math.sin(elapsed * 1.4 + bird.phase) * 1.1,
        Math.sin(angle) * bird.radius,
      )
      bird.root.rotation.y = -angle
      const flap = Math.sin(elapsed * 8 + bird.phase) * 0.72
      bird.wings.forEach(wing => {
        wing.mesh.rotation.z = wing.side * flap
      })
    }
  })
}


function createAircraftFlyovers(scene) {
  const bodyMat = new StandardMaterial('aircraft-body-material', scene)
  bodyMat.diffuseColor = new Color3(0.23, 0.28, 0.27)
  bodyMat.specularColor = new Color3(0.12, 0.13, 0.12)
  const glassMat = new StandardMaterial('aircraft-glass-material', scene)
  glassMat.diffuseColor = new Color3(0.08, 0.22, 0.28)
  glassMat.emissiveColor = new Color3(0.025, 0.06, 0.07)
  const rotorMat = new StandardMaterial('aircraft-rotor-material', scene)
  rotorMat.diffuseColor = new Color3(0.08, 0.09, 0.08)

  const helicopterRoot = new TransformNode('passing-helicopter', scene)
  const heliBody = MeshBuilder.CreateSphere('heli-body', { diameter: 1, segments: 7 }, scene)
  heliBody.parent = helicopterRoot
  heliBody.scaling.set(1.05, 0.62, 1.8)
  heliBody.material = bodyMat
  const heliCabin = MeshBuilder.CreateSphere('heli-cabin', { diameter: 1, segments: 7 }, scene)
  heliCabin.parent = helicopterRoot
  heliCabin.position.set(0, 0.12, 0.72)
  heliCabin.scaling.set(0.82, 0.54, 0.78)
  heliCabin.material = glassMat
  const heliTail = MeshBuilder.CreateCylinder('heli-tail', { height: 3.1, diameter: 0.18, tessellation: 6 }, scene)
  heliTail.parent = helicopterRoot
  heliTail.rotation.x = Math.PI / 2
  heliTail.position.z = -2.2
  heliTail.material = bodyMat
  const heliFin = MeshBuilder.CreateBox('heli-tail-fin', { width: 0.13, height: 0.9, depth: 0.6 }, scene)
  heliFin.parent = helicopterRoot
  heliFin.position.set(0, 0.3, -3.4)
  heliFin.material = bodyMat
  const heliRotor = new TransformNode('heli-main-rotor', scene)
  heliRotor.parent = helicopterRoot
  heliRotor.position.y = 0.92
  for (let i = 0; i < 2; i += 1) {
    const blade = MeshBuilder.CreateBox('heli-rotor-blade-' + i, { width: 0.16, height: 0.045, depth: 8 }, scene)
    blade.parent = heliRotor
    blade.rotation.y = i * Math.PI / 2
    blade.material = rotorMat
  }
  const heliTailRotor = MeshBuilder.CreateBox('heli-tail-rotor', { width: 0.95, height: 0.07, depth: 0.12 }, scene)
  heliTailRotor.parent = helicopterRoot
  heliTailRotor.position.set(0.22, 0.34, -3.45)
  heliTailRotor.material = rotorMat

  const planeRoot = new TransformNode('passing-airplane', scene)
  const fuselage = MeshBuilder.CreateCylinder('plane-fuselage', { height: 7.2, diameterTop: 0.16, diameterBottom: 0.48, tessellation: 7 }, scene)
  fuselage.parent = planeRoot
  fuselage.rotation.x = Math.PI / 2
  fuselage.material = bodyMat
  const cockpit = MeshBuilder.CreateSphere('plane-cockpit', { diameter: 0.48, segments: 6 }, scene)
  cockpit.parent = planeRoot
  cockpit.position.set(0, 0.08, 3.5)
  cockpit.scaling.z = 1.5
  cockpit.material = glassMat
  const wings = MeshBuilder.CreateBox('plane-wings', { width: 9.2, height: 0.13, depth: 1.15 }, scene)
  wings.parent = planeRoot
  wings.position.z = 0.35
  wings.material = bodyMat
  const tailWing = MeshBuilder.CreateBox('plane-tail-wing', { width: 3.0, height: 0.12, depth: 0.72 }, scene)
  tailWing.parent = planeRoot
  tailWing.position.z = -2.85
  tailWing.material = bodyMat
  const fin = MeshBuilder.CreateBox('plane-tail-fin', { width: 0.13, height: 1.0, depth: 0.85 }, scene)
  fin.parent = planeRoot
  fin.position.set(0, 0.42, -2.85)
  fin.material = bodyMat
  const engineLeft = MeshBuilder.CreateCylinder('plane-engine-left', { height: 1.2, diameter: 0.38, tessellation: 6 }, scene)
  engineLeft.parent = planeRoot
  engineLeft.rotation.x = Math.PI / 2
  engineLeft.position.set(-2.35, -0.16, 0.15)
  engineLeft.material = rotorMat
  const engineRight = engineLeft.clone('plane-engine-right')
  engineRight.parent = planeRoot
  engineRight.position.x = 2.35
  helicopterRoot.setEnabled(false)
  planeRoot.setEnabled(false)

  // Genuine field recordings hosted on Wikimedia Commons (CC0 / CC BY-SA).
  // HTMLAudioElement is used instead of oscillators so no synthetic vehicle tone is generated.
  const audioSources = {
    helicopter: 'https://upload.wikimedia.org/wikipedia/commons/3/3c/Chinook_helicopter_flying_over_Greenwich_in_London.ogg',
    airplane: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Jet_airliner_overhead.ogg',
  }
  const vehicleAudio = Object.fromEntries(Object.entries(audioSources).map(([type, src]) => {
    const element = new Audio(src)
    element.preload = 'auto'
    element.volume = 0
    return [type, element]
  }))
  let sound = null
  let active = null
  let nextFlight = 10
  const playVehicleSound = type => {
    const element = vehicleAudio[type]
    if (!element) return
    element.pause()
    try { element.currentTime = 0 } catch {}
    element.volume = 0
    element.play().catch(() => {})
    sound = element
  }
  const stopSound = () => {
    if (!sound) return
    sound.pause()
    sound.volume = 0
    try { sound.currentTime = 0 } catch {}
    sound = null
  }

  const launch = () => {
    const isHeli = Math.random() < 0.55
    const root = isHeli ? helicopterRoot : planeRoot
    const angle = Math.random() * Math.PI * 2
    const direction = new Vector3(-Math.cos(angle), 0, -Math.sin(angle))
    const speed = isHeli ? 17 : 43
    const radius = 270
    root.position.set(Math.cos(angle) * radius, isHeli ? 47 : 68, Math.sin(angle) * radius)
    root.rotation.y = Math.atan2(direction.x, direction.z)
    root.setEnabled(true)
    if (isHeli) { heliRotor.rotation.y = 0; heliTailRotor.rotation.z = 0 }
    active = { root, direction, speed, type: isHeli ? 'helicopter' : 'airplane', elapsed: 0, duration: radius * 2 / speed }
    playVehicleSound(active.type)
  }

  const observer = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05)
    if (!active) {
      nextFlight -= dt
      if (nextFlight <= 0) {
        launch()
        nextFlight = 23 + Math.random() * 25
      }
      return
    }
    active.elapsed += dt
    active.root.position.addInPlace(active.direction.scale(active.speed * dt))
    if (active.type === 'helicopter') {
      heliRotor.rotation.y += dt * 30
      heliTailRotor.rotation.z += dt * 36
    }
    const progress = Math.min(1, active.elapsed / active.duration)
    if (sound) {
      const envelope = Math.min(1, progress * 5, (1 - progress) * 5)
      sound.volume = Math.min(1, 0.92 * envelope)
    }
    if (active.elapsed >= active.duration) {
      active.root.setEnabled(false)
      active = null
      stopSound()
      nextFlight = 17 + Math.random() * 22
    }
  })

  scene.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(observer)
    stopSound()
    Object.values(vehicleAudio).forEach(element => { element.pause(); element.removeAttribute('src'); element.load() })
    helicopterRoot.dispose(false, false)
    planeRoot.dispose(false, false)
    bodyMat.dispose()
    glassMat.dispose()
    rotorMat.dispose()
  })
}


function createRailwayTrain(scene) {
  const railMat = new StandardMaterial('rail-steel-material', scene)
  railMat.diffuseColor = new Color3(0.28, 0.31, 0.32)
  railMat.specularColor = new Color3(0.48, 0.5, 0.52)
  const sleeperMat = new StandardMaterial('railway-sleeper-material', scene)
  sleeperMat.diffuseColor = new Color3(0.19, 0.13, 0.085)
  const trainMat = new StandardMaterial('train-deep-green-material', scene)
  trainMat.diffuseColor = new Color3(0.12, 0.22, 0.19)
  const trimMat = new StandardMaterial('train-trim-material', scene)
  trimMat.diffuseColor = new Color3(0.68, 0.48, 0.19)
  const glassMat = new StandardMaterial('train-window-material', scene)
  glassMat.diffuseColor = new Color3(0.035, 0.12, 0.15)
  const wheelMat = new StandardMaterial('train-wheel-material', scene)
  wheelMat.diffuseColor = new Color3(0.075, 0.08, 0.08)

  const trackX = -75
  const trackZMin = -245
  const trackZMax = 245
  // Match the rail gauge to the scaled train's wheel centres (1.13 × 1.28).
  // Keep the train root on x=0 so every wheel remains directly over its rail.
  const railGaugeHalf = 1.13 * 1.28
  const rails = [-railGaugeHalf, railGaugeHalf].map(x => {
    const path = []
    for (let z = trackZMin; z <= trackZMax; z += 5) path.push(new Vector3(trackX + x, terrainHeight(trackX + x, z) + 0.19, z))
    const rail = MeshBuilder.CreateTube('continuous-rail-' + x, { path, radius: 0.105, tessellation: 5 }, scene)
    rail.material = railMat
    rail.isPickable = false
    return rail
  })
  const sleeperProto = MeshBuilder.CreateBox('railway-sleeper-prototype', { width: 4.0, height: 0.2, depth: 0.48 }, scene)
  sleeperProto.material = sleeperMat
  sleeperProto.isVisible = false
  const sleepers = []
  for (let z = trackZMin; z <= trackZMax; z += 5.1) {
    const sleeper = sleeperProto.createInstance('railway-sleeper')
    sleeper.position.set(trackX, terrainHeight(trackX, z) + 0.08, z)
    sleeper.isPickable = false
    sleepers.push(sleeper)
  }

  const root = new TransformNode('north-south-moving-train', scene)
  const wheelProto = MeshBuilder.CreateCylinder('train-wheel-prototype', { height: 0.2, diameter: 0.82, tessellation: 10 }, scene)
  wheelProto.material = wheelMat
  wheelProto.isVisible = false
  const wheels = []
  const box = (name, size, pos, material) => {
    const mesh = MeshBuilder.CreateBox(name, size, scene)
    mesh.parent = root; mesh.position.copyFrom(pos); mesh.material = material; mesh.isPickable = false
    return mesh
  }
  const cylinder = (name, height, diameter, pos, material) => {
    const mesh = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 8 }, scene)
    mesh.parent = root; mesh.position.copyFrom(pos); mesh.material = material; mesh.isPickable = false
    return mesh
  }
  const wheelSet = (z, halfLength) => {
    for (const axleZ of [z - halfLength, z + halfLength]) for (const side of [-1, 1]) {
      const wheel = wheelProto.createInstance('train-wheel')
      wheel.parent = root
      wheel.position.set(side * 1.13, 0.64, axleZ)
      wheel.rotation.z = Math.PI / 2
      wheel.isPickable = false
      wheels.push(wheel)
    }
  }

  box('train-locomotive-underframe', { width: 2.45, height: 0.42, depth: 6.8 }, new Vector3(0, 0.86, 0), wheelMat)
  box('train-locomotive-boiler', { width: 1.85, height: 1.35, depth: 3.7 }, new Vector3(0, 1.68, 0.72), trainMat)
  box('train-locomotive-cab', { width: 2.25, height: 2.15, depth: 2.25 }, new Vector3(0, 2.05, -2.25), trainMat)
  box('train-locomotive-front-grille', { width: 1.35, height: 0.72, depth: 0.12 }, new Vector3(0, 1.55, 2.61), trimMat)
  box('train-locomotive-window-front', { width: 1.45, height: 0.72, depth: 0.08 }, new Vector3(0, 2.48, -1.08), glassMat)
  box('train-locomotive-window-left', { width: 0.08, height: 0.9, depth: 1.25 }, new Vector3(-1.14, 2.42, -2.25), glassMat)
  box('train-locomotive-window-right', { width: 0.08, height: 0.9, depth: 1.25 }, new Vector3(1.14, 2.42, -2.25), glassMat)
  cylinder('train-smokestack', 0.78, 0.48, new Vector3(0, 2.72, 1.55), wheelMat)
  cylinder('train-smokestack-cap', 0.14, 0.68, new Vector3(0, 3.12, 1.55), trimMat)
  box('train-front-bumper', { width: 2.55, height: 0.35, depth: 0.38 }, new Vector3(0, 0.62, 3.25), wheelMat)
  box('train-headlamp', { width: 0.42, height: 0.42, depth: 0.16 }, new Vector3(0, 1.92, 2.63), trimMat)
  wheelSet(0, 2.35)

  // Six full-size passenger coaches behind the enlarged locomotive.
  for (let car = 0; car < 10; car += 1) {
    const z = -9.2 - car * 8.6
    box('train-car-underframe-' + car, { width: 2.35, height: 0.4, depth: 7 }, new Vector3(0, 0.88, z), wheelMat)
    box('train-car-body-' + car, { width: 2.5, height: 2.25, depth: 6.7 }, new Vector3(0, 2.12, z), trainMat)
    for (const side of [-1, 1]) for (let window = 0; window < 3; window += 1) {
      box('train-car-window-' + car + '-' + side + '-' + window, { width: 0.08, height: 0.72, depth: 1.15 },
        new Vector3(side * 1.27, 2.45, z - 2 + window * 2), glassMat)
    }
    box('train-car-stripe-' + car, { width: 2.54, height: 0.13, depth: 6.75 }, new Vector3(0, 1.62, z), trimMat)
    wheelSet(z, 2.35)
  }
  root.scaling.setAll(1.28)
  root.setEnabled(false)

  // Real train pass-by field recording (CC0), not generated oscillator audio.
  const trainAudio = new Audio('https://upload.wikimedia.org/wikipedia/commons/transcoded/6/67/Train_passing_by_in_the_Wirikuta_Desert_%28Mexico%2C_SLP%29.wav/Train_passing_by_in_the_Wirikuta_Desert_%28Mexico%2C_SLP%29.wav.ogg')
  trainAudio.preload = 'auto'
  trainAudio.volume = 0
  let sound = null
  let active = null
  let nextDeparture = 3 + Math.random() * 3
  let direction = Math.random() < 0.5 ? -1 : 1
  const unlockAudio = () => {
    // Playback is started only during a vehicle pass; this gesture primes the browser's media policy.
    trainAudio.load()
  }
  document.addEventListener('pointerdown', unlockAudio, { once: true })
  window.addEventListener('keydown', unlockAudio, { once: true })
  const stopSound = () => {
    if (!sound) return
    sound.pause()
    sound.volume = 0
    try { sound.currentTime = 0 } catch {}
    sound = null
  }
  const startSound = () => {
    if (sound) return
    trainAudio.pause()
    try { trainAudio.currentTime = 0 } catch {}
    trainAudio.volume = 0
    sound = trainAudio
    trainAudio.play().catch(() => { sound = null })
  }

  const launch = () => {
    direction *= -1
    // Ten coaches extend roughly 86 units behind the locomotive; keep the entire train on-track until its tail clears the map.
    const trainClearance = 100
    const startZ = direction > 0 ? trackZMin - trainClearance : trackZMax + trainClearance
    root.rotation.y = direction > 0 ? 0 : Math.PI
    root.position.set(trackX, terrainHeight(trackX, startZ), startZ)
    root.rotation.x = 0
    root.setEnabled(true)
    active = { direction, startZ, speed: 34 + Math.random() * 6, distance: trackZMax - trackZMin + trainClearance * 2, elapsed: 0 }
    startSound()
  }
  const observer = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05)
    if (!active) {
      nextDeparture -= dt
      if (nextDeparture <= 0) { launch(); nextDeparture = 3 + Math.random() * 4 }
      return
    }
    active.elapsed += dt
    const travelled = Math.min(active.distance, active.elapsed * active.speed)
    const z = active.startZ + active.direction * travelled
    // The track rises and falls with the island. Pitch the complete train to the
    // local rail grade so the distant coaches do not cut through the rails.
    const gradeSpan = 24
    const railGrade = (terrainHeight(trackX, z + gradeSpan / 2) - terrainHeight(trackX, z - gradeSpan / 2)) / gradeSpan
    root.position.set(trackX, terrainHeight(trackX, z), z)
    root.rotation.x = -active.direction * Math.atan(railGrade)
    wheels.forEach(wheel => { wheel.rotation.x += dt * active.speed * 1.7 })
    if (sound) {
      const envelope = 0.30 + Math.sin((travelled / active.distance) * Math.PI) * 0.38
      sound.volume = Math.min(1, 0.9 * envelope)
    } else startSound()
    if (travelled >= active.distance) { root.setEnabled(false); active = null; stopSound(); nextDeparture = 27 + Math.random() * 34 }
  })
  let cleanedUp = false
  let disposeObserver = null
  const dispose = () => {
    if (cleanedUp) return
    cleanedUp = true
    scene.onBeforeRenderObservable.remove(observer)
    if (disposeObserver) scene.onDisposeObservable.remove(disposeObserver)
    document.removeEventListener('pointerdown', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
    stopSound()
    trainAudio.pause()
    trainAudio.removeAttribute('src')
    trainAudio.load()
    root.getChildMeshes().forEach(mesh => mesh.dispose(false, false))
    root.dispose(false, false)
    sleepers.forEach(sleeper => sleeper.dispose())
    wheelProto.dispose()
    sleeperProto.dispose()
    rails.forEach(rail => rail.dispose())
    railMat.dispose()
    sleeperMat.dispose()
    trainMat.dispose()
    trimMat.dispose()
    glassMat.dispose()
    wheelMat.dispose()
  }
  disposeObserver = scene.onDisposeObservable.add(dispose)
  return { dispose }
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
    { x: -164, z: 24, type: 'medkit' },
    { x: 172, z: -18, type: 'ammo' },
    { x: 8, z: 188, type: 'armor' },
    { x: -72, z: -178, type: 'medkit' },
    { x: 188, z: 82, type: 'ammo' },
    { x: -190, z: -86, type: 'armor' },
    { x: 142, z: 164, type: 'medkit' },
    { x: -150, z: 158, type: 'ammo' },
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

export function createIsland(scene, quality = {}) {
  createTerrain(scene, quality)
  createEnvironment(scene, quality)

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
  createIslandGroundDetails(scene, quality, obstacles)
  createFieldProps(scene, materials, obstacles)
  createWildlife(scene)
  createAircraftFlyovers(scene)
  const railwayTrain = createRailwayTrain(scene)
  const pickups = createPickups(scene, materials)

  // Level 1 coastal airstrip. The railway now runs west of the airfield,
  // while this northern-south runway stays clear of trees and structures.
  const runway = { x: 0, z: -90, width: 44, length: 140 }
  const runwayMeshes = []
  runway.surfaceY = terrainHeight(runway.x, runway.z) + 0.18
  const runwayAsphalt = new StandardMaterial('level-one-runway-asphalt', scene)
  runwayAsphalt.diffuseColor = new Color3(0.105, 0.12, 0.135)
  runwayAsphalt.specularColor = new Color3(0.18, 0.19, 0.2)
  const runwayDeck = MeshBuilder.CreateGround('level-one-airport-runway', {
    width: runway.width, height: runway.length, subdivisions: 1,
  }, scene)
  runwayDeck.position.set(runway.x, runway.surfaceY, runway.z)
  runwayDeck.material = runwayAsphalt
  runwayDeck.isPickable = false
  runwayMeshes.push(runwayDeck)
  const runwayPaint = new StandardMaterial('level-one-runway-markings', scene)
  runwayPaint.diffuseColor = new Color3(0.92, 0.93, 0.88)
  runwayPaint.emissiveColor = new Color3(0.08, 0.08, 0.07)
  for (const side of [-1, 1]) {
    const edge = MeshBuilder.CreateBox('level-one-runway-edge-' + side, {
      width: 0.34, height: 0.035, depth: runway.length - 8,
    }, scene)
    edge.position.set(runway.x + side * (runway.width / 2 - 2.2), runway.surfaceY + 0.035, runway.z)
    edge.material = runwayPaint
    edge.isPickable = false
    runwayMeshes.push(edge)
  }
  const centerLine = MeshBuilder.CreateBox('level-one-runway-centerline', {
    width: 0.34, height: 0.04, depth: runway.length - 16,
  }, scene)
  centerLine.position.set(runway.x, runway.surfaceY + 0.04, runway.z)
  centerLine.material = runwayPaint
  centerLine.isPickable = false
  runwayMeshes.push(centerLine)
  for (const side of [-1, 1]) {
    for (let index = 0; index < 12; index += 1) {
      const light = MeshBuilder.CreateSphere('level-one-runway-light-' + side + '-' + index, {
        diameter: 0.48, segments: 6,
      }, scene)
      light.position.set(
        runway.x + side * (runway.width / 2 + 1.8),
        runway.surfaceY + 0.28,
        runway.z - runway.length / 2 + 8 + index * ((runway.length - 16) / 11),
      )
      const lightMaterial = new StandardMaterial('level-one-runway-light-material-' + side + '-' + index, scene)
      lightMaterial.diffuseColor = new Color3(0.62, 0.82, 0.95)
      lightMaterial.emissiveColor = new Color3(0.22, 0.48, 0.72)
      light.material = lightMaterial
      light.isPickable = false
      runwayMeshes.push(light)
    }
  }
  // The airstrip is intentionally revealed only after the Level 1 mission.
  runway.setVisible = visible => runwayMeshes.forEach(mesh => mesh.setEnabled(Boolean(visible)))
  runway.setVisible(false)

  const enemyCoordinates = [
    [-38, -70], [44, -58], [-88, 10], [88, 16], [45, 70],
    [-28, 94], [105, -25], [-105, -50],
    [132, -54], [-138, -42], [142, 48], [-142, 58],
    [8, 132], [-68, 126], [76, 126], [18, -142],
    [-116, -112], [116, -116], [-12, 158], [154, -8],
    [-158, -12], [96, 86], [-96, 88], [54, -132], [-52, -136],
    [178, -112], [-182, -104], [194, 18], [-198, 42], [166, 126],
    [-174, 142], [22, 202], [-42, -202], [112, -184], [-124, -176],
    [202, -54], [-204, -28], [72, 198], [-82, 194], [152, -158],
    [216, -90], [-218, 86], [-18, 220], [42, -216], [-208, -116],
  ]
  const enemySpawnPoints = enemyCoordinates.map(([x, z]) =>
    new Vector3(x, terrainHeight(x, z), z),
  )

  return {
    obstacles,
    pickups,
    enemySpawnPoints,
    spawnPosition: new Vector3(-7, terrainHeight(-7, -14), -14),
    treePoints,
    runway,
    railwayTrain,
  }
}

export function isBlocked(x, z, radius, obstacles) {
  return obstacles.some(obstacle =>
    Math.abs(x - obstacle.x) < obstacle.halfWidth + radius &&
    Math.abs(z - obstacle.z) < obstacle.halfDepth + radius,
  )
}
