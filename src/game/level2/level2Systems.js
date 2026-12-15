import {
  Color3,
  Color4,
  Matrix,
  Quaternion,
  DirectionalLight,
  MeshBuilder,
  PointLight,
  Vector3,
  StandardMaterial,
} from '@babylonjs/core'
import { level2TerrainHeight } from './level2Island'

const lerp = (from, to, amount) => from + (to - from) * amount

// Lightweight Level 2 atmosphere and surveillance effects.
// No external textures, models, post-processing, or runtime downloads are used.
export function createLevel2Systems(scene, quality = {}) {
  const ambient = scene.getLightByName('sky-fill')
  const sun = scene.getLightByName('late-afternoon-sun')
  const originalFogDensity = scene.fogDensity
  const originalFogColor = scene.fogColor.clone()
  const originalClearColor = scene.clearColor.clone()
  const originalAmbientIntensity = ambient?.intensity
  const originalSunIntensity = sun?.intensity
  const originalSunDiffuse = sun?.diffuse?.clone()
  const moonLight = new DirectionalLight('level2-moonlight', new Vector3(0.35, -0.8, -0.25), scene)
  moonLight.diffuse = new Color3(0.34, 0.43, 0.72)
  moonLight.specular = new Color3(0.18, 0.22, 0.38)
  moonLight.intensity = 0.16
  const nightCityLights = []
  for (const [x, z] of [[-160,-145],[-72,-12],[112,72],[178,158],[-160,158],[112,-145],[-72,158],[178,-12]]) {
    const lamp = new PointLight('level2-night-city-light-' + x + '-' + z, new Vector3(x, 8, z), scene)
    lamp.diffuse = new Color3(1, 0.72, 0.42)
    lamp.range = 34
    lamp.intensity = 0
    nightCityLights.push(lamp)
  }
  // Dense procedural starfield rendered with thin instances (only two draw calls).
  // The main layer fills the whole sky; the second layer creates a tilted Milky Way band.
  const starMaterial = new StandardMaterial('level2-night-stars-material', scene)
  starMaterial.emissiveColor = new Color3(0.78, 0.84, 1)
  starMaterial.disableLighting = true
  const milkyWayMaterial = new StandardMaterial('level2-milky-way-stars-material', scene)
  milkyWayMaterial.emissiveColor = new Color3(0.62, 0.72, 0.98)
  milkyWayMaterial.disableLighting = true

  const createStarLayer = (name, count, material, bandOnly = false) => {
    const mesh = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 4 }, scene)
    mesh.material = material
    mesh.isPickable = false
    mesh.isVisible = false
    const matrices = new Float32Array(count * 16)
    const radius = 390
    const seeded = (value) => {
      const n = Math.sin(value * 127.1 + 311.7) * 43758.5453
      return n - Math.floor(n)
    }
    for (let i = 0; i < count; i += 1) {
      const longitude = seeded(i + (bandOnly ? 9001 : 1)) * Math.PI * 2
      let y
      if (bandOnly) {
        const bandCenter = 0.32 * Math.sin(longitude * 1.35 + 0.4)
        const spread = (seeded(i + 17003) + seeded(i + 23003) - 1) * 0.19
        y = bandCenter + spread
      } else {
        // Uniformly distribute stars over the visible upper celestial hemisphere.
        y = 0.035 + seeded(i + 3701) * 0.94
      }
      y = Math.max(0.025, Math.min(0.985, y))
      const horizontal = Math.sqrt(1 - y * y)
      const position = new Vector3(
        Math.cos(longitude) * horizontal * radius,
        y * radius,
        Math.sin(longitude) * horizontal * radius,
      )
      const size = bandOnly
        ? 0.34 + seeded(i + 5101) * 0.5
        : 0.42 + Math.pow(seeded(i + 7103), 2.4) * 1.25
      const matrix = Matrix.Compose(
        new Vector3(size, size, size),
        Quaternion.Identity(),
        position,
      )
      matrix.copyToArray(matrices, i * 16)
    }
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
    return mesh
  }

  const starField = createStarLayer('level2-dense-starfield', Math.max(1, quality.starCount ?? 2600), starMaterial)
  const milkyWay = createStarLayer('level2-milky-way-band', Math.max(1, Math.round((quality.starCount ?? 2600) * 0.92)), milkyWayMaterial, true)
  const moonMaterial = new StandardMaterial('level2-moon-material', scene)
  moonMaterial.emissiveColor = new Color3(0.62, 0.68, 0.82)
  moonMaterial.disableLighting = true
  const moon = MeshBuilder.CreateSphere('level2-night-moon', { diameter: 13, segments: 12 }, scene)
  moon.position.set(150, 210, -330)
  moon.material = moonMaterial
  moon.isPickable = false
  moon.isVisible = false

  const droneMaterial = new StandardMaterial('level2-surveillance-drone-material', scene)
  droneMaterial.diffuseColor = new Color3(0.12, 0.17, 0.2)
  droneMaterial.emissiveColor = new Color3(0.015, 0.035, 0.045)
  const rotorMaterial = new StandardMaterial('level2-drone-rotor-material', scene)
  rotorMaterial.diffuseColor = new Color3(0.18, 0.22, 0.24)
  const scanMaterial = new StandardMaterial('level2-drone-scan-material', scene)
  scanMaterial.diffuseColor = new Color3(0.08, 0.75, 0.95)
  scanMaterial.emissiveColor = new Color3(0.04, 0.42, 0.7)
  scanMaterial.alpha = 0.42

  const drone = MeshBuilder.CreateBox('level2-surveillance-drone-body', {
    width: 1.35, height: 0.28, depth: 0.9,
  }, scene)
  drone.material = droneMaterial
  drone.isPickable = false

  const droneParts = []
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const arm = MeshBuilder.CreateBox('level2-drone-arm-' + x + '-' + z, {
        width: 0.12, height: 0.1, depth: 1.25,
      }, scene)
      arm.position.set(x * 0.48, 0, z * 0.42)
      arm.rotation.y = x * z * 0.62
      arm.material = rotorMaterial
      arm.parent = drone
      droneParts.push(arm)

      const rotor = MeshBuilder.CreateCylinder('level2-drone-rotor-' + x + '-' + z, {
        height: 0.045, diameter: 0.72, tessellation: 8,
      }, scene)
      rotor.position.set(x * 0.88, 0.12, z * 0.82)
      rotor.material = scanMaterial
      rotor.parent = drone
      droneParts.push(rotor)
    }
  }

  const scanRing = MeshBuilder.CreateTorus('level2-drone-radar-pulse', {
    diameter: 1, thickness: 0.12, tessellation: 32,
  }, scene)
  scanRing.rotation.x = Math.PI / 2
  scanRing.material = scanMaterial
  scanRing.isPickable = false
  scanRing.isVisible = false

  let elapsed = 0
  let scanElapsed = 0
  let disposed = false
  let currentQuality = {
    starCount: quality.starCount ?? 2600,
    pointLights: quality.pointLights ?? 8,
  }

  const setQuality = nextQuality => {
    currentQuality = {
      starCount: nextQuality?.starCount ?? currentQuality.starCount,
      pointLights: nextQuality?.pointLights ?? currentQuality.pointLights,
    }
    nightCityLights.forEach((lamp, index) => lamp.setEnabled(index < currentQuality.pointLights))
  }

  const update = (delta, player) => {
    if (disposed || !player || scene.isDisposed) return
    const dt = Math.min(Math.max(delta, 0), 0.05)
    elapsed += dt
    scanElapsed += dt

    // A six-minute continuous day/night cycle: three minutes from noon
    // through sunset to midnight, then sunrise back to noon. Smooth lighting
    // and sky colour transitions avoid abrupt scene changes.
    const cycle = (elapsed % 360) / 360
    const solarAngle = cycle * Math.PI * 2
    const daylight = 0.5 + 0.5 * Math.cos(solarAngle)
    const night = 1 - daylight
    const twilight = Math.max(0, 1 - Math.abs(daylight - 0.12) / 0.22)
    const twilightGlow = twilight * twilight * (3 - 2 * twilight)

    if (ambient) {
      ambient.intensity = 0.055 + daylight * 0.68
      ambient.groundColor = Color3.Lerp(new Color3(0.018, 0.025, 0.055), new Color3(0.24, 0.27, 0.23), daylight)
    }
    moonLight.intensity = night * 0.22
    nightCityLights.forEach((lamp, index) => {
      lamp.position.y = 7 + level2TerrainHeight(lamp.position.x, lamp.position.z)
      lamp.intensity = index < currentQuality.pointLights
        ? night * (0.7 + (index % 3) * 0.12)
        : 0
    })
    const starVisibility = night > 0.58
    const starsEnabled = currentQuality.starCount > 0
    starField.isVisible = starsEnabled && starVisibility
    milkyWay.isVisible = starsEnabled && starVisibility
    moon.isVisible = night > 0.48
    if (sun) {
      sun.intensity = 0.005 + daylight * 1.02
      sun.diffuse = new Color3(
        lerp(0.38, 1, daylight) + twilightGlow * 0.16,
        lerp(0.43, 0.91, daylight) - twilightGlow * 0.12,
        lerp(0.68, 0.78, daylight) - twilightGlow * 0.22,
      )
      // The sun slowly travels across the sky and drops below the horizon at night.
      const sunHeight = Math.sin(solarAngle + Math.PI / 2)
      sun.direction.set(
        -Math.cos(solarAngle) * 0.45,
        -sunHeight,
        0.32,
      ).normalize()
    }

    const skyNight = new Color3(0.003, 0.006, 0.022)
    const skyDay = new Color3(0.52, 0.66, 0.78)
    const skyDusk = new Color3(0.78, 0.34, 0.2)
    const sky = Color3.Lerp(skyNight, skyDay, daylight)
    sky.r = lerp(sky.r, skyDusk.r, twilightGlow * 0.72)
    sky.g = lerp(sky.g, skyDusk.g, twilightGlow * 0.72)
    sky.b = lerp(sky.b, skyDusk.b, twilightGlow * 0.72)
    scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1)
    scene.fogColor = sky.clone()
    // No rain, dew, snow, or falling-particle effects.
    scene.fogDensity = lerp(0.00135, 0.0018, daylight)
    const windowMaterial = scene.getMaterialByName('city-building-window-glass')
    if (windowMaterial) {
      windowMaterial.emissiveColor = new Color3(0.012 + night * 0.12, 0.028 + night * 0.095, 0.045 + night * 0.045)
    }
    const streetLampMaterial = scene.getMaterialByName('city-streetlight-lamp')
    if (streetLampMaterial) {
      streetLampMaterial.emissiveColor = new Color3(0.22 + night * 0.75, 0.17 + night * 0.48, 0.09 + night * 0.18)
    }

    // A small quadcopter follows at a safe height and performs a visible scan.
    const orbit = elapsed * 0.22
    // Keep the night sky details centred around the player as they travel.
    // Keep the procedural sky dome centred on the player without moving thousands of instances.
    starField.position.set(player.position.x, 0, player.position.z)
    milkyWay.position.set(player.position.x, 0, player.position.z)
    moon.position.x = player.position.x + 150
    moon.position.z = player.position.z - 330
    drone.position.set(
      player.position.x + Math.cos(orbit) * 11,
      player.position.y + 15 + Math.sin(elapsed * 1.7) * 0.55,
      player.position.z + Math.sin(orbit) * 11,
    )
    drone.rotation.y = -orbit + Math.PI / 2
    droneParts.forEach((part, index) => {
      if (index % 2 === 1) part.rotation.y += dt * 24
    })

    const scanProgress = (scanElapsed % 7) / 7
    scanRing.isVisible = scanProgress < 0.82
    const pulse = Math.max(0.01, scanProgress / 0.82)
    scanRing.position.set(player.position.x, player.position.y + 0.12, player.position.z)
    scanRing.scaling.setAll(1 + pulse * 28)
    scanMaterial.alpha = 0.48 * (1 - pulse)

    // Subtle night bias on the drone's scan light; no additional lights needed.
    scanMaterial.emissiveColor = new Color3(0.025 + night * 0.04, 0.28 + night * 0.18, 0.48 + night * 0.18)
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    drone.dispose(false, false)
    scanRing.dispose()
    moonLight.dispose()
    nightCityLights.forEach(light => light.dispose())
    starField.dispose()
    milkyWay.dispose()
    moon.dispose()
    starMaterial.dispose()
    milkyWayMaterial.dispose()
    moonMaterial.dispose()
    droneMaterial.dispose()
    rotorMaterial.dispose()
    scanMaterial.dispose()
    if (!scene.isDisposed) {
      if (ambient && originalAmbientIntensity !== undefined) ambient.intensity = originalAmbientIntensity
      if (ambient) ambient.groundColor = new Color3(0.24, 0.27, 0.23)
      if (sun && originalSunIntensity !== undefined) {
        sun.intensity = originalSunIntensity
        if (originalSunDiffuse) sun.diffuse = originalSunDiffuse
      }
      scene.fogDensity = originalFogDensity
      scene.fogColor = originalFogColor
      scene.clearColor = originalClearColor
    }
  }

  setQuality(currentQuality)
  return { update, dispose, setQuality }
}
