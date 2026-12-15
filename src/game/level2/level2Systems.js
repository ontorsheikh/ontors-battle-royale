import {
  Color3,
  Color4,
  MeshBuilder,
  StandardMaterial,
} from '@babylonjs/core'

const lerp = (from, to, amount) => from + (to - from) * amount

// Lightweight Level 2 atmosphere and surveillance effects.
// No external textures, models, post-processing, or runtime downloads are used.
export function createLevel2Systems(scene) {
  const ambient = scene.getLightByName('sky-fill')
  const sun = scene.getLightByName('late-afternoon-sun')
  const originalFogDensity = scene.fogDensity
  const originalFogColor = scene.fogColor.clone()
  const originalClearColor = scene.clearColor.clone()
  const originalAmbientIntensity = ambient?.intensity
  const originalSunIntensity = sun?.intensity
  const originalSunDiffuse = sun?.diffuse?.clone()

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

    if (ambient) ambient.intensity = 0.2 + daylight * 0.56
    if (sun) {
      sun.intensity = 0.025 + daylight * 0.95
      sun.diffuse = new Color3(
        lerp(0.38, 1, daylight) + twilightGlow * 0.16,
        lerp(0.43, 0.91, daylight) - twilightGlow * 0.12,
        lerp(0.68, 0.78, daylight) - twilightGlow * 0.22,
      )
      // The sun slowly travels across the sky and drops below the horizon at night.
      const sunHeight = Math.sin(solarAngle + Math.PI / 2)
      sun.direction = new (sun.direction.constructor)(
        -Math.cos(solarAngle) * 0.45,
        -Math.max(0.035, sunHeight),
        0.32,
      )
    }

    const skyNight = new Color3(0.018, 0.027, 0.065)
    const skyDay = new Color3(0.52, 0.66, 0.78)
    const skyDusk = new Color3(0.78, 0.34, 0.2)
    const sky = Color3.Lerp(skyNight, skyDay, daylight)
    sky.r = lerp(sky.r, skyDusk.r, twilightGlow * 0.72)
    sky.g = lerp(sky.g, skyDusk.g, twilightGlow * 0.72)
    sky.b = lerp(sky.b, skyDusk.b, twilightGlow * 0.72)
    scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1)
    scene.fogColor = sky.clone()
    // No rain, dew, snow, or falling-particle effects.
    scene.fogDensity = lerp(0.0024, 0.0018, daylight)

    // A small quadcopter follows at a safe height and performs a visible scan.
    const orbit = elapsed * 0.22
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
    droneMaterial.dispose()
    rotorMaterial.dispose()
    scanMaterial.dispose()
    if (!scene.isDisposed) {
      if (ambient && originalAmbientIntensity !== undefined) ambient.intensity = originalAmbientIntensity
      if (sun && originalSunIntensity !== undefined) {
        sun.intensity = originalSunIntensity
        if (originalSunDiffuse) sun.diffuse = originalSunDiffuse
      }
      scene.fogDensity = originalFogDensity
      scene.fogColor = originalFogColor
      scene.clearColor = originalClearColor
    }
  }

  return { update, dispose }
}
