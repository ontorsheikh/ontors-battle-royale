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

  const rainMaterial = new StandardMaterial('level2-rain-material', scene)
  rainMaterial.diffuseColor = new Color3(0.55, 0.72, 0.86)
  rainMaterial.emissiveColor = new Color3(0.08, 0.12, 0.16)
  rainMaterial.alpha = 0.62
  const rainDrops = Array.from({ length: 22 }, (_, index) => {
    const drop = MeshBuilder.CreateCylinder('level2-rain-drop-' + index, {
      height: 0.9, diameter: 0.018, tessellation: 4,
    }, scene)
    drop.material = rainMaterial
    drop.rotation.x = 0.18
    drop.isPickable = false
    drop.setEnabled(false)
    return drop
  })

  let elapsed = 0
  let scanElapsed = 0
  let weatherPhase = 0
  let disposed = false

  const update = (delta, player) => {
    if (disposed || !player || scene.isDisposed) return
    const dt = Math.min(Math.max(delta, 0), 0.05)
    elapsed += dt
    scanElapsed += dt

    // A four-minute full daylight cycle with restrained lighting changes.
    const daylight = 0.5 + 0.5 * Math.cos((elapsed / 240) * Math.PI * 2)
    const night = 1 - daylight
    if (ambient) ambient.intensity = 0.34 + daylight * 0.42
    if (sun) {
      sun.intensity = 0.12 + daylight * 0.92
      sun.diffuse = new Color3(
        lerp(0.42, 1, daylight),
        lerp(0.5, 0.91, daylight),
        lerp(0.72, 0.78, daylight),
      )
    }
    scene.clearColor = new Color4(
      lerp(0.025, 0.52, daylight),
      lerp(0.045, 0.61, daylight),
      lerp(0.09, 0.68, daylight),
      1,
    )
    scene.fogColor = new Color3(
      lerp(0.035, 0.52, daylight),
      lerp(0.055, 0.61, daylight),
      lerp(0.095, 0.6, daylight),
    )

    // Weather rotates through clear, overcast and rain without expensive
    // particle systems. The rain uses a small pool of reusable meshes.
    const nextWeather = Math.floor(elapsed / 75) % 3
    if (nextWeather !== weatherPhase) weatherPhase = nextWeather
    const raining = weatherPhase === 2
    scene.fogDensity = weatherPhase === 1 ? 0.0032 : raining ? 0.0042 : 0.0018
    rainDrops.forEach((drop, index) => {
      drop.setEnabled(raining)
      if (!raining) return
      if (drop.position.y <= player.position.y - 2) {
        const angle = (index / rainDrops.length) * Math.PI * 2
        const radius = 5 + (index % 5) * 1.8
        drop.position.set(
          player.position.x + Math.cos(angle) * radius,
          player.position.y + 13 + (index % 4) * 2,
          player.position.z + Math.sin(angle) * radius,
        )
      } else {
        drop.position.y -= 19 * dt
        drop.position.x -= 2.4 * dt
      }
    })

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
    rainDrops.forEach(drop => drop.dispose())
    droneMaterial.dispose()
    rotorMaterial.dispose()
    scanMaterial.dispose()
    rainMaterial.dispose()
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
