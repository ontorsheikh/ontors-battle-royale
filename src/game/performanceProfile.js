export const QUALITY_PROFILES = Object.freeze([
  Object.freeze({
    name: 'low',
    hardwareScale: 2.2,
    targetFPS: 30,
    renderDistance: 1200,
    enemyVisualDistance: 85,
    enemyAiDistance: 90,
    enemyAiInterval: 0.16,
    terrainSegments: 64,
    waterSegments: 24,
    skySegments: 24,
    cloudSegments: 32,
    textureSize: 256,
    starCount: 0,
    pointLights: 4,
  }),
  Object.freeze({
    name: 'medium',
    hardwareScale: 1.6,
    targetFPS: 45,
    renderDistance: 1800,
    enemyVisualDistance: 120,
    enemyAiDistance: 120,
    enemyAiInterval: 0.12,
    terrainSegments: 96,
    waterSegments: 32,
    skySegments: 28,
    cloudSegments: 40,
    textureSize: 512,
    starCount: 1200,
    pointLights: 6,
  }),
  Object.freeze({
    name: 'high',
    hardwareScale: 1.25,
    targetFPS: 60,
    renderDistance: 2600,
    enemyVisualDistance: 185,
    enemyAiDistance: 150,
    enemyAiInterval: 0.08,
    terrainSegments: 128,
    waterSegments: 48,
    skySegments: 32,
    cloudSegments: 48,
    textureSize: 1024,
    starCount: 2600,
    pointLights: 8,
  }),
  Object.freeze({
    name: 'ultra',
    hardwareScale: 1,
    targetFPS: 60,
    renderDistance: 3200,
    enemyVisualDistance: 220,
    enemyAiDistance: 170,
    enemyAiInterval: 0.06,
    terrainSegments: 128,
    waterSegments: 48,
    skySegments: 32,
    cloudSegments: 48,
    textureSize: 1024,
    starCount: 3000,
    pointLights: 8,
  }),
])

export function getQualityProfile(level) {
  const safeLevel = Math.max(0, Math.min(QUALITY_PROFILES.length - 1, Math.round(level)))
  return QUALITY_PROFILES[safeLevel]
}

export function detectHardwareProfile(overrides = {}) {
  const nav = overrides.navigator || (typeof navigator === 'undefined' ? {} : navigator)
  const userAgent = overrides.userAgent || nav.userAgent || ''
  const mobile = overrides.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)
  const memory = overrides.memory ?? nav.deviceMemory ?? 8
  const cores = overrides.cores ?? nav.hardwareConcurrency ?? 8
  const renderer = (overrides.renderer || '').toLowerCase()
  const lowGpu = /intel|swiftshader|llvmpipe|adreno|mali|powervr|apple gpu/.test(renderer)
  const highGpu = /nvidia|geforce|radeon|amd/.test(renderer)

  let level = 2
  if (memory <= 4 || cores <= 4) {
    level = 0
  } else if (mobile && memory <= 6) {
    level = 1
  } else if (highGpu && memory >= 16 && cores >= 12) {
    level = 3
  } else if (highGpu) {
    level = 2
  } else if (!mobile && lowGpu && memory <= 8) {
    level = 0
  } else if (!mobile && lowGpu && (memory <= 12 || cores <= 8)) {
    level = 1
  } else if (!mobile && memory <= 8 && cores <= 8) {
    level = 0
  } else if (!mobile && memory <= 12 && cores <= 8) {
    level = 1
  } else if (mobile && memory >= 8 && cores >= 8) {
    level = 2
  } else if (!mobile && memory >= 16 && cores >= 12) {
    level = 3
  } else if (highGpu || (!mobile && memory >= 16)) {
    level = 2
  }

  return {
    level,
    mobile,
    memory,
    cores,
    renderer,
    settings: getQualityProfile(level),
  }
}

export function getWebGLRenderer(canvas) {
  const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl')
  if (!gl) return ''
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  return debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : ''
}

export function createAdaptiveQualityController({ initialLevel, maxLevel, onChange }) {
  let level = Math.max(0, Math.min(maxLevel, initialLevel))
  let elapsed = 0
  let frameCount = 0

  const update = delta => {
    if (!Number.isFinite(delta) || delta <= 0) return null
    elapsed += delta
    frameCount += 1
    if (elapsed < 4) return null

    const averageFPS = frameCount / elapsed
    const targetFPS = getQualityProfile(level).targetFPS
    let nextLevel = level
    if (averageFPS < targetFPS * 0.82 && level > 0) {
      nextLevel = level - 1
    } else if (averageFPS > targetFPS * 0.96 && level < maxLevel) {
      nextLevel = level + 1
    }

    elapsed = 0
    frameCount = 0
    if (nextLevel === level) return null

    level = nextLevel
    const settings = getQualityProfile(level)
    onChange?.(settings)
    return settings
  }

  return {
    update,
    getSettings: () => getQualityProfile(level),
  }
}
