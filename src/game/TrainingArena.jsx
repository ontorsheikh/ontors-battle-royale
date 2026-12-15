import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Ray,
  Scene,
  Vector3,
} from '@babylonjs/core'
import {
  ArrowLeft,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Target,
  Trophy,
} from 'lucide-react'
import { createEnemies, damageEnemy, disposeEnemies, updateEnemy } from './enemies'
import { createIsland, isBlocked, terrainHeight } from './island'
import { animatePlayerCharacter, createPlayerCharacter, flashPlayerWeapon, setPlayerAction, setPlayerCharacterVisible, updateVictoryDancePose } from './playerCharacter'
import { createGameAudio } from './gameAudio'
import { createLevel2Island, level2TerrainHeight } from './level2/level2Island'
import { createLevel2Systems } from './level2/level2Systems'
import { createMilitaryTransportPlane } from './level2/militaryTransportPlane'
import { createLevel3Airbase, level3TerrainHeight } from './level3/militaryAirbase'
import {
  createAdaptiveQualityController,
  detectHardwareProfile,
  getQualityProfile,
  getWebGLRenderer,
} from './performanceProfile'
import { mergeStaticMeshes } from './renderOptimizer'

const MAGAZINE_SIZE = 30
const INITIAL_RESERVE = 120
const INITIALIZING = {
  status: 'loading',
  stage: 'Initializing WebGL',
  progress: null,
  error: '',
}

function describeError(error) {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  return String(error)
}

function describeWebGLError(error) {
  return `${describeError(error)}\n\nThis game needs WebGL. Enable browser hardware acceleration, update your graphics driver, and retry in a current version of Chrome or Edge.`
}

function TrainingArena({ onExit }) {
  const canvasRef = useRef(null)
  const radarRef = useRef(null)
  const cameraRef = useRef(null)
  const playerRef = useRef(null)
  const playerCarRef = useRef(null)
  const gameAudioRef = useRef(null)
  const drivingCarRef = useRef(false)
  const shootRef = useRef(null)
  const reloadRef = useRef(null)
  const touchKeysRef = useRef(new Set())
  const joystickRef = useRef({ x: 0, y: 0 })
  const reloadTimerRef = useRef(null)
  const damageTimerRef = useRef(null)
  const ammoRef = useRef(MAGAZINE_SIZE)
  const reserveAmmoRef = useRef(INITIAL_RESERVE)
  const healthRef = useRef(100)
  const armorRef = useRef(0)
  const pausedRef = useRef(true)
  const aimingRef = useRef(false)
  const crouchedRef = useRef(false)
  const proneRef = useRef(false)
  const reloadingRef = useRef(false)
  const firingRef = useRef(false)
  const gameStateRef = useRef('playing')

  const [health, setHealth] = useState(100)
  const [drivingCar, setDrivingCar] = useState(false)
  const [nearestEnemyArrow, setNearestEnemyArrow] = useState({ visible: false, angle: 0, distance: 0 })
  const [armor, setArmor] = useState(0)
  const [kills, setKills] = useState(0)
  const [enemiesLeft, setEnemiesLeft] = useState(45)
  const [levelEnemyTotal, setLevelEnemyTotal] = useState(45)
  const [ammo, setAmmo] = useState(MAGAZINE_SIZE)
  const [reserveAmmo, setReserveAmmo] = useState(INITIAL_RESERVE)
  const [reloading, setReloading] = useState(false)
  const [paused, setPaused] = useState(false)
  const [aiming, setAiming] = useState(false)
  const [crouched, setCrouched] = useState(false)
  const [prone, setProne] = useState(false)
  const [damagePulse, setDamagePulse] = useState(false)
  const [hitConfirm, setHitConfirm] = useState(false)
  const [joystickOffset, setJoystickOffset] = useState({ x: 0, y: 0 })
  const hitConfirmTimerRef = useRef(null)
  const [gameState, setGameState] = useState('playing')
  const [activeLevel, setActiveLevel] = useState(1)
  const activeLevelRef = useRef(1)
  const [levelTransition, setLevelTransition] = useState('')
  const [planeStatus, setPlaneStatus] = useState('')
  const [initialization, setInitialization] = useState(INITIALIZING)
  const [retryAttempt, setRetryAttempt] = useState(0)
  const [useWebGL1, setUseWebGL1] = useState(false)
  const [notice, setNotice] = useState('WASD দৌড় • Space লাফ • Z উপুড় • ডান মাউস চেপে লক্ষ্য • বামে গুলি')

  const reload = useCallback(() => {
    if (
      reloadingRef.current ||
      ammoRef.current >= MAGAZINE_SIZE ||
      reserveAmmoRef.current <= 0 ||
      !playerRef.current ||
      gameStateRef.current !== 'playing'
    ) return

    reloadingRef.current = true
    setReloading(true)
    setNotice('ম্যাগাজিন রিলোড হচ্ছে...')
    setPlayerAction(playerRef.current, 'reload')
    reloadTimerRef.current = setTimeout(() => {
      const loaded = Math.min(MAGAZINE_SIZE - ammoRef.current, reserveAmmoRef.current)
      ammoRef.current += loaded
      reserveAmmoRef.current -= loaded
      setAmmo(ammoRef.current)
      setReserveAmmo(reserveAmmoRef.current)
      reloadingRef.current = false
      setReloading(false)
      setNotice('রিলোড সম্পন্ন')
    }, 1450)
  }, [])

  useEffect(() => {
    reloadRef.current = reload
    const canvas = canvasRef.current
    if (!canvas) {
      const errorTimer = setTimeout(() => {
        setInitialization({
          status: 'error',
          stage: 'Game canvas initialization failed',
          progress: null,
          error: 'The game canvas was not mounted.',
        })
      }, 0)
      return () => clearTimeout(errorTimer)
    }

    let engine
    try {
      const engineOptions = {
        preserveDrawingBuffer: false,
        stencil: false,
        adaptToDeviceRatio: false,
        disableWebGL2Support: useWebGL1,
      }
      engine = new Engine(canvas, false, engineOptions)
    } catch (error) {
      if (!useWebGL1) {
        console.warn('WebGL2 initialization failed; retrying on a fresh WebGL1 canvas:', error)
        setUseWebGL1(true)
        return
      }
      console.error('Babylon.js could not initialize WebGL graphics:', error)
      const errorTimer = setTimeout(() => {
        setInitialization({
          status: 'error',
          stage: 'WebGL initialization failed',
          progress: null,
          error: describeWebGLError(error),
        })
      }, 0)
      return () => clearTimeout(errorTimer)
    }
    let disposed = false
    let contextLost = false
    const onContextLost = event => {
      event.preventDefault()
      if (disposed) return
      contextLost = true
      pausedRef.current = true
      firingRef.current = false
      playerRef.current = null
      engine.stopRenderLoop()
      const status = event.statusMessage?.trim()
      setInitialization({
        status: 'error',
        stage: 'WebGL context lost',
        progress: null,
        error: status || 'The browser lost the WebGL context. This can happen when the GPU runs out of graphics memory or its driver resets.',
      })
    }
    canvas.addEventListener('webglcontextlost', onContextLost)
    let scene
    let camera
    let world
    let enemies
    let activeTerrainHeight = terrainHeight
    let levelOneMeshes = null
    let level2Meshes = null
    let level2Systems = null
    let level2Plane = null
    let qualityController = null
    let qualitySettings = null
    let planePhase = 'inactive'
    let planePilotMode = false
    let planeBoarding = false
    let planeBoardingElapsed = 0
    let planeAirborne = false
    let planeFlightElapsed = 0
    let planeSpeed = 0
    let planeVerticalSpeed = 0
    let planePitch = 0
    let planeBank = 0
    let planeHasTransferredToLevel2 = false
    let playerEnemyScale = 1
    try {
      const hardwareProfile = detectHardwareProfile({ renderer: getWebGLRenderer(canvas) })
      qualitySettings = getQualityProfile(hardwareProfile.level)
      engine.setHardwareScalingLevel(qualitySettings.hardwareScale)
      scene = new Scene(engine)
      scene.clearColor = new Color4(0.52, 0.61, 0.60, 1)
      scene.fogMode = Scene.FOGMODE_EXP2
      scene.fogColor = new Color3(0.52, 0.61, 0.60)
      scene.fogDensity = 0.0018
      scene.skipPointerMovePicking = true

      camera = new ArcRotateCamera(
        'third-person-camera',
        -Math.PI / 2,
        1.1,
        10,
        new Vector3(0, 1.65, -14),
        scene,
      )
      cameraRef.current = camera
      camera.attachControl(canvas, true)
      camera.lowerRadiusLimit = 5.2
      camera.upperRadiusLimit = 15
      camera.wheelPrecision = 55
      camera.panningSensibility = 0
      camera.inertia = 0.72
      if (camera.inputs.attached.pointers) camera.inputs.attached.pointers.buttons = [2]

      const applyQualitySettings = settings => {
        qualitySettings = settings
        engine.setHardwareScalingLevel(settings.hardwareScale)
        camera.maxZ = settings.renderDistance
        level2Systems?.setQuality(settings)
      }
      qualityController = createAdaptiveQualityController({
        initialLevel: hardwareProfile.level,
        maxLevel: hardwareProfile.level,
        onChange: applyQualitySettings,
      })
      applyQualitySettings(qualitySettings)

      const ambient = new HemisphericLight('sky-fill', new Vector3(0, 1, 0), scene)
      ambient.intensity = 0.72
      ambient.diffuse = new Color3(0.77, 0.82, 0.78)
      ambient.groundColor = new Color3(0.24, 0.27, 0.23)
      const sun = new DirectionalLight('late-afternoon-sun', new Vector3(-0.45, -1, 0.32), scene)
      sun.position = new Vector3(80, 110, -65)
      sun.intensity = 1.0
      sun.diffuse = new Color3(1, 0.91, 0.77)

      world = createIsland(scene, qualitySettings)
      levelOneMeshes = new Set(mergeStaticMeshes(scene.meshes).meshes)
      enemies = []
    } catch (error) {
      console.error('Babylon.js could not initialize the game scene:', error)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      scene?.dispose()
      engine.dispose()
      const errorTimer = setTimeout(() => {
        setInitialization({
          status: 'error',
          stage: 'Game scene initialization failed',
          progress: null,
          error: describeError(error),
        })
      }, 0)
      return () => clearTimeout(errorTimer)
    }
    let player = null
    let loadedPlayer = null
    let abandonCharacterLoad = false
    let characterLoadTimeout = null
    let verticalVelocity = 0
    let grounded = true
    let lastShot = 0
    let transitionTimer = null
    let victoryDanceTimer = null
    let lastFootstepAt = 0
    const gameAudio = createGameAudio()
    gameAudioRef.current = gameAudio
    const unlockGameAudio = () => gameAudio.unlock()
    canvas.addEventListener('pointerdown', unlockGameAudio)
    window.addEventListener('keydown', unlockGameAudio)
    let lastUiUpdate = 0
    let lastRadarUpdate = 0
    let lastEnemyArrowUpdate = 0
    let touchLook = null
    // User-controlled orbit offsets are layered over the vehicle heading so
    // the chase camera can be freely dragged without snapping back each frame.
    let vehicleLookAlphaOffset = 0
    let vehicleLookBetaOffset = 0
    let aimLockedEnemyId = null
    const keys = new Set()
    const touchKeys = touchKeysRef.current

    const setPlayerHealth = amount => {
      if (gameStateRef.current !== 'playing' || drivingCarRef.current) return
      const absorbed = Math.min(armorRef.current, amount * 0.7)
      armorRef.current = Math.max(0, armorRef.current - absorbed)
      healthRef.current = Math.max(0, Math.min(100, healthRef.current - (amount - absorbed)))
      setArmor(Math.round(armorRef.current))
      setHealth(healthRef.current)
      setDamagePulse(true)
      if (damageTimerRef.current) clearTimeout(damageTimerRef.current)
      damageTimerRef.current = setTimeout(() => setDamagePulse(false), 180)
      if (healthRef.current <= 0) {
        gameStateRef.current = 'lost'
        gameAudio.playOutcome('lost')
        setGameState('lost')
        firingRef.current = false
        setNotice('আপনি যুদ্ধক্ষেত্রে পরাজিত হয়েছেন')
      }
    }

    const canSeePlayer = (enemy, distance) => {
      if (!player) return false
      const from = enemy.root.position.add(new Vector3(0, 1.45, 0))
      const to = player.position.add(new Vector3(0, proneRef.current ? 0.4 : crouchedRef.current ? 0.82 : 1.15, 0))
      const direction = to.subtract(from)
      const length = direction.length()
      const terrainSteps = Math.ceil(length / 3)
      for (let step = 1; step < terrainSteps; step += 1) {
        const amount = step / terrainSteps
        const x = from.x + direction.x * amount
        const z = from.z + direction.z * amount
        const y = from.y + direction.y * amount
        if (y < activeTerrainHeight(x, z) + 0.25) return false
      }
      direction.normalize()
      const obstruction = scene.pickWithRay(
        new Ray(from, direction, Math.min(distance + 1, length)),
        mesh => mesh.metadata?.blocksShot === true,
      )
      return !obstruction?.hit
    }

    const getReticleEnemyId = () => {
      const ray = camera.getForwardRay(180)
      const impact = scene.pickWithRay(
        ray,
        mesh => mesh.isEnabled() && mesh.metadata?.enemyId !== undefined,
      )
      return impact?.pickedMesh?.metadata?.enemyId
    }

    const startLevel2Transition = () => {
      if (disposed || activeLevelRef.current !== 1 || gameStateRef.current !== 'playing') return
      firingRef.current = false
      aimingRef.current = false
      pausedRef.current = true
      gameStateRef.current = 'transition'
      setGameState('transition')
      setLevelTransition('MISSION SUCCESS • 45/45 ENEMIES ELIMINATED')
      gameAudio.playVictoryMusic?.()
      transitionTimer = setTimeout(() => {
        if (disposed || scene.isDisposed || !player) return
        try {
          // Clear the defeated squad before moving the player to the airport.
          disposeEnemies(enemies)
          // Reveal the Level 1 airstrip only after all enemies are defeated.
          world.runway?.setVisible?.(true)
          // Keep Level 1 alive after the victory card. The player now returns
          // to the airstrip and personally boards the parked ONTORS AIR jet.
          level2Plane = createMilitaryTransportPlane(
            scene,
            new Vector3(world.runway.x, 0, world.runway.z - world.runway.length / 2 + 18),
            world.runway.surfaceY,
          )
          player.parent = null
          player.position.set(world.runway.x + 10, world.runway.surfaceY, world.runway.z - world.runway.length / 2 + 28)
          player.rotation.set(0, 0, 0)
          camera.setTarget(player.position.add(new Vector3(0, 1.6, 0)))
          camera.alpha = -Math.PI / 2
          camera.beta = 1.1
          camera.radius = 12
          camera.inertia = 0.72
          camera.update()
          planePhase = 'approach'
          planePilotMode = false
          vehicleLookAlphaOffset = 0
          vehicleLookBetaOffset = 0
          planeBoarding = false
          planeBoardingElapsed = 0
          planeAirborne = false
          planeSpeed = 0
          planeVerticalSpeed = 0
          planePitch = 0
          planeBank = 0
          setPlaneStatus('approach')
          setNotice('LEVEL 1 AIRPORT • ONTORS AIR বিমানের পাশে যান, E চাপুন')
          setLevelTransition('')
          gameStateRef.current = 'playing'
          pausedRef.current = false
          setGameState('playing')
        } catch (error) {
          console.error('Level 1 airport transition failed:', error)
          setLevelTransition('AIRPORT LOAD FAILED')
          setNotice('বিমানবন্দর লোড করা যায়নি • আবার চেষ্টা করুন')
          gameStateRef.current = 'won'
          setGameState('won')
        }
      }, 3600)
    }

    const startLevel3Transition = () => {
      if (disposed || activeLevelRef.current !== 2 || gameStateRef.current !== 'playing') return
      firingRef.current = false
      aimingRef.current = false
      pausedRef.current = true
      gameStateRef.current = 'transition'
      setGameState('transition')
      setLevelTransition('LEVEL 2 SECURED • CITY CLEARED')
      gameAudio.playVictoryMusic?.()
      transitionTimer = setTimeout(() => {
        if (disposed || scene.isDisposed || !player) return
        setLevelTransition('LEVEL 3 LOADING • MILITARY AIRBASE')
        try {
          gameAudio.stopJetEngine?.()
      gameAudio.stopCarEngine?.()
      level2Systems?.dispose()
      level2Systems = null
      gameAudioRef.current = null
      playerCarRef.current?.dispose(false, true)
      playerCarRef.current = null
      drivingCarRef.current = false
          level2Plane?.dispose()
          level2Plane = null
          for (const mesh of level2Meshes || []) {
            if (!mesh.isDisposed()) mesh.setEnabled(false)
          }
          disposeEnemies(enemies)
          const previousMeshes = new Set(scene.meshes)
          world = createLevel3Airbase(scene, qualitySettings)
          level2Meshes = mergeStaticMeshes(
            scene.meshes.filter(mesh => !previousMeshes.has(mesh)),
          ).meshes
          activeTerrainHeight = level3TerrainHeight
          player.parent = null
          player.position.copyFrom(world.spawnPosition)
          player.rotation.set(0, Math.PI, 0)
          camera.setTarget(player.position.add(new Vector3(0, 1.6, 0)))
          camera.alpha = -Math.PI / 2
          camera.beta = 1.1
          camera.radius = 10
          camera.inertia = 0.72
          camera.update()
          activeLevelRef.current = 3
          setActiveLevel(3)
          setKills(0)
          setLevelEnemyTotal(world.enemySpawnPoints.length)
          setEnemiesLeft(world.enemySpawnPoints.length)
          planePhase = 'inactive'
          planePilotMode = false
          planeBoarding = false
          planeAirborne = false
          planeSpeed = 0
          planeVerticalSpeed = 0
          planePitch = 0
          planeBank = 0
          setPlaneStatus('')
          enemies = createEnemies(scene, world.enemySpawnPoints)
          enemies.ready.then(() => {
            if (disposed || scene.isDisposed) return
            for (const enemy of enemies) enemy.root.scaling.setAll(playerEnemyScale)
            setEnemiesLeft(enemies.filter(enemy => !enemy.dead).length)
            setLevelTransition('')
            setNotice('LEVEL 3 • MILITARY AIRBASE — শত্রু ঘাঁটি দখল করুন')
            gameStateRef.current = 'playing'
            pausedRef.current = false
            setGameState('playing')
          }).catch(error => {
            console.error('Level 3 enemy initialization failed:', error)
            setLevelTransition('LEVEL 3 ENEMY DEPLOYMENT FAILED')
            setNotice('Level 3 শত্রু মোতায়েন করা যায়নি')
            gameStateRef.current = 'won'
            setGameState('won')
          })
        } catch (error) {
          console.error('Level 3 transition failed:', error)
          setLevelTransition('LEVEL 3 LOAD FAILED')
          setNotice('Level 3 লোড করা যায়নি • আবার চেষ্টা করুন')
          gameStateRef.current = 'won'
          setGameState('won')
        }
      }, 3600)
    }
    const shoot = () => {
      if (
        !player ||
        pausedRef.current ||
        gameStateRef.current !== 'playing' ||
        reloadingRef.current ||
        ammoRef.current <= 0
      ) return
      const now = performance.now()
      if (now - lastShot < 165) return
      lastShot = now
      gameAudio.playShot()
      flashPlayerWeapon(player)
      ammoRef.current = Math.max(0, ammoRef.current - 1)
      setAmmo(ammoRef.current)
      if (ammoRef.current === 0) setNotice('গুলি শেষ — R চাপুন রিলোড করতে')

      // Build the shot from the exact center pixel of the game canvas.
      // The HUD crosshair is centered on this same viewport coordinate.
      const shot = camera.getForwardRay(180)
      // Use Babylon's scene ray picker for the invisible enemy hitboxes.
      // It returns the nearest hit along the reticle ray, so hits cannot be
      // registered on an enemy behind a wall or another blocking object.
      const impact = scene.pickWithRay(
        shot,
        mesh => mesh.isEnabled() && mesh.metadata?.enemyId !== undefined,
      )
      if (!impact?.hit || !impact.pickedMesh) {
        setNotice('MISS — ক্রসহেয়ারের নিচে শত্রু নেই')
        return
      }
      const obstruction = scene.pickWithRay(shot, mesh => mesh.metadata?.blocksShot === true)
      if (obstruction?.hit && obstruction.distance < impact.distance) {
        setNotice('BLOCKED — মাঝখানে বাধা আছে')
        return
      }
      const enemyId = impact.pickedMesh.metadata?.enemyId
      if (enemyId === undefined) return

      const enemy = enemies[enemyId]
      const damage = enemy.health
      const killed = damageEnemy(enemy, damage)
      setHitConfirm(killed ? 'kill' : impact.pickedMesh.metadata?.head ? 'head' : 'hit')
      if (hitConfirmTimerRef.current) clearTimeout(hitConfirmTimerRef.current)
      hitConfirmTimerRef.current = setTimeout(() => setHitConfirm(false), killed ? 900 : 420)
      if (killed) {
        gameAudio.playElimination()
        aimLockedEnemyId = null
        const remaining = enemies.filter(candidate => !candidate.dead).length
        setKills(value => value + 1)
        setEnemiesLeft(remaining)
        setNotice(remaining === 0 ? 'ELIMINATION! এলাকা পরিষ্কার — আপনি জয়ী!' : 'ELIMINATION! শত্রু নিস্ক্রিয় • লক্ষ্য পরবর্তী শত্রু')
        if (remaining === 0) {
          firingRef.current = false
          aimingRef.current = false
          pausedRef.current = true
          if (activeLevelRef.current === 1) {
            startLevel2Transition()
          } else if (activeLevelRef.current === 2) {
            startLevel3Transition()
          } else {
            // Keep the 3D scene visible while the player celebrates.
            // The result card is shown only after the full 30-second dance.
            gameStateRef.current = 'transition'
            setGameState('transition')
            setNotice('MISSION COMPLETE • VICTORY CELEBRATION')
            setPlayerAction(player, 'dance')
            gameAudio.playVictoryDanceMusic?.()
            if (victoryDanceTimer) clearTimeout(victoryDanceTimer)
            victoryDanceTimer = setTimeout(() => {
              gameAudio.stopVictoryDanceMusic?.()
              if (disposed) return
              if (player && !player.isDisposed()) setPlayerAction(player, 'idle')
              gameStateRef.current = 'won'
              setGameState('won')
              setNotice('MISSION COMPLETE • ALL LEVELS CLEARED')
            }, 30000)
          }
        }
      } else {
        setNotice(impact.pickedMesh.metadata?.head
          ? `HEADSHOT! ${enemy.health} HP বাকি`
          : `HIT! ${enemy.health} HP বাকি`)
      }
    }
    shootRef.current = shoot

    const fireDown = event => {
      if (event.target !== canvas || event.pointerType === 'touch' || event.button !== 0
        || drivingCarRef.current || planePilotMode) return
      firingRef.current = true
      shootRef.current?.()
    }
    const pointerUp = event => {
      if (event.button === 0) firingRef.current = false
      if (event.button === 2) {
        aimingRef.current = false
        setAiming(false)
      }
    }
    const aimDown = event => {
      if (event.target !== canvas || event.pointerType === 'touch' || event.button !== 2) return
      event.preventDefault()
      aimingRef.current = true
      setAiming(true)
      const reticleEnemyId = getReticleEnemyId()
      if (reticleEnemyId !== undefined) aimLockedEnemyId = reticleEnemyId
    }
    const touchLookStart = event => {
      const vehicleMode = drivingCarRef.current || (planePilotMode && !planeBoarding)
      const isTouch = event.pointerType === 'touch'
      const isVehicleMouseDrag = vehicleMode && event.pointerType === 'mouse' && event.button === 0
      if (event.target !== canvas || (!isTouch && !isVehicleMouseDrag)) return
      if (vehicleMode) event.preventDefault()
      touchLook = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, vehicleMode }
      canvas.setPointerCapture(event.pointerId)
    }
    const touchLookMove = event => {
      if (!touchLook || touchLook.id !== event.pointerId) return
      const deltaX = event.clientX - touchLook.x
      const deltaY = event.clientY - touchLook.y
      if (Math.abs(deltaX) + Math.abs(deltaY) > 2) touchLook.moved = true
      if (touchLook.vehicleMode && (drivingCarRef.current || (planePilotMode && !planeBoarding))) {
        // Drag-to-look works with one finger or left mouse, independently of steering.
        vehicleLookAlphaOffset = Math.max(-1.55, Math.min(1.55, vehicleLookAlphaOffset - deltaX * 0.0045))
        vehicleLookBetaOffset = Math.max(-0.48, Math.min(0.48, vehicleLookBetaOffset + deltaY * 0.0035))
      } else {
        camera.alpha -= deltaX * 0.0045
        camera.beta = Math.max(0.62, Math.min(1.38, camera.beta + deltaY * 0.0035))
      }
      touchLook.x = event.clientX
      touchLook.y = event.clientY
    }
    const touchLookEnd = event => {
      if (!touchLook || touchLook.id !== event.pointerId) return
      if (!touchLook.moved && !touchLook.vehicleMode) shootRef.current?.()
      touchLook = null
    }
    const contextMenu = event => event.preventDefault()
    const clearKeys = () => {
      keys.clear()
      touchKeysRef.current.clear()
      joystickRef.current = { x: 0, y: 0 }
      setJoystickOffset({ x: 0, y: 0 })
      firingRef.current = false
      aimingRef.current = false
      setAiming(false)
    }
    const keyDown = event => {
      const key = event.key.toLowerCase()
      keys.add(key)
      keys.add(event.code)
      if (['w', 'a', 's', 'd', ' ', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
      }
      if (event.repeat) return
      if (key === 'h' && activeLevelRef.current === 2 && drivingCarRef.current) gameAudio.playCarHorn?.()
      if (key === 'e' && (activeLevelRef.current === 1 || activeLevelRef.current === 2) && player && level2Plane && !pausedRef.current) {
        if (planePhase === 'approach') {
          // Use a forgiving horizontal boarding radius around the whole aircraft.
          // The old 3D distance to one offset point was unreliable on uneven terrain.
          const planePosition = level2Plane.root.getAbsolutePosition()
          const dx = player.getAbsolutePosition().x - planePosition.x
          const dz = player.getAbsolutePosition().z - planePosition.z
          const horizontalDistance = Math.hypot(dx, dz)
          const verticalDistance = Math.abs(player.getAbsolutePosition().y - planePosition.y)
          if (horizontalDistance > 24 || verticalDistance > 9) {
            setNotice('বিমানের একদম পাশে যান • তারপর E চাপুন')
            return
          }
          player.parent = level2Plane.root
          player.position.set(0, -0.55, -10.2)
          player.rotation.set(0, 0, 0)
          planePilotMode = true
          vehicleLookAlphaOffset = 0
          vehicleLookBetaOffset = 0
          planeBoarding = true
          planeBoardingElapsed = 0
          planePhase = 'boarding'
          planeSpeed = 0
          planeAirborne = false
          camera.setTarget(level2Plane.root.position.add(new Vector3(0, 1.8, 0)))
          camera.alpha = -Math.PI / 2 - level2Plane.root.rotation.y
          camera.beta = 1.2
          camera.radius = 23
          camera.update()
          setPlaneStatus('boarding')
          setNotice('বিমানে উঠছেন • কেবিন দিয়ে ককপিটে যাচ্ছেন...')
          return
        }
        if (planePhase === 'landed' && planePilotMode) {
          // Place the player clear of the aircraft wing, on the runway surface.
          // The camera was in long-range flight mode (radius 23); restore the
          // normal third-person follow camera before combat begins.
          const exitX = level2Plane.root.position.x + 22
          const exitZ = level2Plane.root.position.z
          // Detach from the aircraft before applying world-space coordinates.
          player.parent = null
          player.position.set(exitX, activeTerrainHeight(exitX, exitZ), exitZ)
          player.rotation.set(0, level2Plane.root.rotation.y, 0)
          player.computeWorldMatrix(true)

          // Re-enable the complete city world at the exit boundary. This is a
          // defensive handoff: no Level 1 mesh is reused by Level 2, and the
          // player must never be left looking at an empty/disabled scene.
          for (const mesh of level2Meshes || []) {
            if (!mesh.isDisposed()) mesh.setEnabled(true)
          }

          planePilotMode = false
          gameAudio.stopJetEngine?.()
          planePhase = 'battle'
          camera.detachControl()
          camera.minZ = 0.1
          camera.maxZ = qualitySettings.renderDistance
          camera.inertialAlphaOffset = 0
          camera.inertialBetaOffset = 0
          camera.inertialRadiusOffset = 0
          camera.setTarget(player.position.add(new Vector3(0, 1.6, 0)))
          camera.alpha = -Math.PI / 2
          camera.beta = 1.1
          camera.radius = 10
          camera.lowerRadiusLimit = 5.2
          camera.upperRadiusLimit = 15
          camera.inertia = 0
          camera.update()
          camera.getViewMatrix(true)
          camera.inertia = 0.72
          camera.attachControl(canvas, true)
          setPlaneStatus('battle')
          setLevelEnemyTotal(world.enemySpawnPoints.length)
          setEnemiesLeft(world.enemySpawnPoints.length)
          setNotice('RUNWAY LANDING COMPLETE • LEVEL 2 BATTLE STARTING')
          enemies = createEnemies(scene, world.enemySpawnPoints)
          enemies.ready.then(() => {
            if (disposed || scene.isDisposed) return
            for (const enemy of enemies) enemy.root.scaling.setAll(playerEnemyScale)
            setEnemiesLeft(enemies.filter(enemy => !enemy.dead).length)
            setPlaneStatus('')
            setNotice('LEVEL 2 • URBAN WARZONE — ২০০ জন শত্রু মোতায়েন')
          }).catch(error => {
            console.error('Level 2 enemy initialization failed:', error)
            setNotice('শত্রু মোতায়েন করা যায়নি • আবার চেষ্টা করুন')
          })
          return
        }
      }
      if (import.meta.env.DEV) {
        if (key === 'l' && activeLevelRef.current === 1 && gameStateRef.current === 'playing') {
          event.preventDefault()
          setKills(45)
          setEnemiesLeft(0)
          setNotice('DEV TEST MODE • Level 2 চালু হচ্ছে...')
          startLevel2Transition()
          return
        }
      }
      if (key === 'r') reloadRef.current?.()
      if (key === 'c' || key === 'control') {
        proneRef.current = false
        setProne(false)
        crouchedRef.current = !crouchedRef.current
        setCrouched(crouchedRef.current)
      }
      if (key === 'z') {
        proneRef.current = !proneRef.current
        setProne(proneRef.current)
        if (proneRef.current) { crouchedRef.current = false; setCrouched(false) }
      }
      if (key === 'escape') {
        pausedRef.current = !pausedRef.current
        setPaused(pausedRef.current)
        if (pausedRef.current) {
          firingRef.current = false
          touchKeys.clear()
        }
      }
    }
    const keyUp = event => {
      keys.delete(event.key.toLowerCase())
      keys.delete(event.code)
    }
    const onVisibilityChange = () => {
      if (document.hidden) clearKeys()
    }

    canvas.addEventListener('pointerdown', fireDown)
    canvas.addEventListener('pointerdown', aimDown)
    canvas.addEventListener('pointerdown', touchLookStart)
    canvas.addEventListener('pointermove', touchLookMove)
    canvas.addEventListener('pointerup', touchLookEnd)
    canvas.addEventListener('pointercancel', touchLookEnd)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('contextmenu', contextMenu)
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', clearKeys)
    document.addEventListener('visibilitychange', onVisibilityChange)

    const characterLoadTimer = setTimeout(() => {
      if (disposed || contextLost) return
      setInitialization({
        status: 'loading',
        stage: 'Loading Athletic_man.glb',
        progress: 0,
        error: '',
      })
      const playerLoadPromise = createPlayerCharacter(scene, world.spawnPosition, event => {
        if (disposed) return
        const progress = event.lengthComputable && event.total > 0
          ? Math.min(1, event.loaded / event.total)
          : null
        setInitialization({
          status: 'loading',
          stage: 'Loading Athletic_man.glb',
          progress,
          error: '',
        })
      }).then(loaded => {
        loadedPlayer = loaded
        if (abandonCharacterLoad) {
          loaded.dispose()
          loadedPlayer = null
        }
        return loaded
      })
      characterLoadTimeout = setTimeout(() => {
        abandonCharacterLoad = true
        loadedPlayer?.dispose()
        loadedPlayer = null
        if (disposed || contextLost) return
        pausedRef.current = true
        firingRef.current = false
        engine.stopRenderLoop()
        setInitialization({
          status: 'error',
          stage: 'Character model loading timed out',
          progress: null,
          error: 'The 39 MB character asset took too long to load. Check your internet connection or try again on a faster network.',
        })
      }, 60000)

      playerLoadPromise.then(loadedCharacter => {
        clearTimeout(characterLoadTimeout)
        if (abandonCharacterLoad) return
        if (disposed || contextLost || scene.isDisposed) {
          loadedCharacter.dispose()
          loadedPlayer = null
          return
        }
        player = loadedCharacter
        loadedPlayer = null
        playerRef.current = loadedCharacter
        pausedRef.current = false
        gameStateRef.current = 'playing'
        camera.setTarget(loadedCharacter.position.add(new Vector3(0, 1.65, 0)))
        camera.rebuildAnglesAndRadius()
        camera.update()
        setInitialization({ status: 'ready', stage: '', progress: 1, error: '' })
        setNotice('শত্রুরা মোতায়েন হচ্ছে — প্রস্তুত থাকুন')
        // Lightweight enemy meshes are created after the player is ready.
        enemies = createEnemies(scene, world.enemySpawnPoints)
        // Match the procedural enemy's visible height to the loaded player rig.
        // The enemy's authored geometry is 2.03 world units tall before scaling.
        loadedCharacter.computeWorldMatrix(true)
        let playerMinY = Infinity
        let playerMaxY = -Infinity
        for (const mesh of loadedCharacter.getChildMeshes(false)) {
          if (mesh.getTotalVertices?.() > 0) {
            mesh.computeWorldMatrix(true)
            const bounds = mesh.getBoundingInfo().boundingBox
            playerMinY = Math.min(playerMinY, bounds.minimumWorld.y)
            playerMaxY = Math.max(playerMaxY, bounds.maximumWorld.y)
          }
        }
        const playerHeight = playerMaxY - playerMinY
        const enemyScale = Number.isFinite(playerHeight) && playerHeight > 0.5
          ? playerHeight / 2.03
          : 1
        playerEnemyScale = enemyScale
        enemies.ready.then(() => {
          if (disposed || scene.isDisposed) return
          for (const enemy of enemies) enemy.root.scaling.setAll(enemyScale)
          if (!disposed && !scene.isDisposed) {
            setEnemiesLeft(enemies.filter(enemy => !enemy.dead).length)
            setNotice('শত্রুরা চলে এসেছে — বেঁচে থাকুন')
          }
        }).catch(error => {
          console.error('Unable to initialize enemies:', error)
          if (!disposed && !scene.isDisposed) {
            setNotice('শত্রুদের প্রস্তুত করা যায়নি — আবার চেষ্টা করুন')
          }
        })
      }).catch(error => {
        clearTimeout(characterLoadTimeout)
        abandonCharacterLoad = true
        loadedPlayer?.dispose()
        loadedPlayer = null
        if (disposed || contextLost) return
        console.error('Unable to load the player character:', error)
        pausedRef.current = true
        firingRef.current = false
        engine.stopRenderLoop()
        setInitialization({
          status: 'error',
          stage: 'Character model loading failed',
          progress: null,
          error: describeError(error),
        })
      })
    }, 0)

    const drawRadar = () => {
      const radar = radarRef.current
      const ctx = radar?.getContext('2d')
      if (!ctx || !player || !radar) return
      const size = radar.width
      const center = size / 2
      const aircraftView = Boolean(planePilotMode && level2Plane)
      const flyingView = Boolean(aircraftView && planeAirborne)
      const focus = aircraftView ? level2Plane.root.getAbsolutePosition() : player.getAbsolutePosition()
      const viewSpan = flyingView ? 190 : 240
      const scale = (size - 18) / viewSpan
      const mapX = x => center + (x - focus.x) * scale
      const mapY = z => center + (z - focus.z) * scale
      ctx.clearRect(0, 0, size, size)
      ctx.fillStyle = flyingView && activeLevelRef.current === 2 ? '#c8d5c3' : 'rgba(5, 13, 11, 0.96)'
      ctx.fillRect(0, 0, size, size)
      ctx.save()
      ctx.beginPath()
      ctx.arc(center, center, size * 0.48, 0, Math.PI * 2)
      ctx.clip()
      if (flyingView) {
        // Local live drone view follows the aircraft; it never displays the complete city.
        ctx.fillStyle = activeLevelRef.current === 2 ? '#c8d5c3' : '#667d55'
        ctx.fillRect(0, 0, size, size)
        if (activeLevelRef.current === 2) {
          ctx.fillStyle = '#b4c5ad'
          const blocks = [
            [-150,-120],[-65,-120],[35,-120],[135,-120],
            [-150,-35],[-65,-35],[35,-35],[135,-35],
            [-150,55],[-65,55],[35,55],[135,55],
            [-150,145],[-65,145],[35,145],[135,145],
          ]
          for (const [x,z] of blocks) ctx.fillRect(mapX(x-27), mapY(z-28), 54*scale, 56*scale)
          ctx.strokeStyle = '#f5f5ed'
          ctx.lineWidth = Math.max(2, size * 0.045)
          ctx.lineCap = 'round'
          for (const x of [-108,-22,78,178]) {
            ctx.beginPath(); ctx.moveTo(mapX(x),mapY(focus.z-145)); ctx.lineTo(mapX(x),mapY(focus.z+145)); ctx.stroke()
          }
          for (const z of [-148,-63,27,117,207]) {
            ctx.beginPath(); ctx.moveTo(mapX(focus.x-145),mapY(z)); ctx.lineTo(mapX(focus.x+145),mapY(z)); ctx.stroke()
          }
          ctx.strokeStyle = 'rgba(218,183,105,0.75)'
          ctx.lineWidth = 1
          ctx.setLineDash([3,4])
          for (const x of [-108,-22,78,178]) {
            ctx.beginPath(); ctx.moveTo(mapX(x),mapY(focus.z-145)); ctx.lineTo(mapX(x),mapY(focus.z+145)); ctx.stroke()
          }
          for (const z of [-148,-63,27,117,207]) {
            ctx.beginPath(); ctx.moveTo(mapX(focus.x-145),mapY(z)); ctx.lineTo(mapX(focus.x+145),mapY(z)); ctx.stroke()
          }
          ctx.setLineDash([])
        } else {
          ctx.fillStyle = 'rgba(30,53,31,0.42)'
          for (const point of (world.treePoints || [])) {
            if (Math.abs(point.x-focus.x)>100 || Math.abs(point.z-focus.z)>100) continue
            ctx.beginPath(); ctx.arc(mapX(point.x),mapY(point.z),1.2,0,Math.PI*2); ctx.fill()
          }
          ctx.strokeStyle = 'rgba(210,210,190,0.8)'
          ctx.lineWidth = 2
          ctx.beginPath(); ctx.moveTo(mapX(0),mapY(focus.z-140)); ctx.lineTo(mapX(0),mapY(focus.z+140)); ctx.stroke()
        }
      } else {
        // On foot, retain the clean Level 1-style enemy radar without city-map clutter.
        ctx.fillStyle = 'rgba(82,111,77,0.48)'
        ctx.fillRect(0,0,size,size)
        ctx.strokeStyle = 'rgba(209,219,183,0.58)'
        ctx.lineWidth = 1
        ctx.beginPath(); ctx.arc(center,center,size*0.47,0,Math.PI*2); ctx.stroke()
      }
      // Runway and its arrow are aligned with the runway's length (+Z).
      if (flyingView && world.runway) {
        const {x,z,width,length}=world.runway
        const left=mapX(x-width/2), right=mapX(x+width/2)
        const near=mapY(z-length/2), far=mapY(z+length/2)
        if (right>0 && left<size && far>0 && near<size) {
          ctx.fillStyle='#56616a'; ctx.fillRect(left,near,right-left,far-near)
          ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.4; ctx.strokeRect(left,near,right-left,far-near)
          ctx.strokeStyle='#f5f3e9'; ctx.lineWidth=1; ctx.setLineDash([4,4])
          ctx.beginPath(); ctx.moveTo(mapX(x),near+3); ctx.lineTo(mapX(x),far-3); ctx.stroke()
          ctx.setLineDash([])
          const ax=mapX(x), ay=far-5
          ctx.fillStyle='#ffd66b'; ctx.beginPath()
          ctx.moveTo(ax,ay+7); ctx.lineTo(ax-5,ay-1); ctx.lineTo(ax+5,ay-1); ctx.closePath(); ctx.fill()
        }
      }
      let visibleHostiles=0
      for (const enemy of enemies) {
        if (enemy.dead || enemy.root.isDisposed() || !enemy.root.isEnabled()) continue
        const dx=enemy.root.position.x-focus.x, dz=enemy.root.position.z-focus.z
        if (Math.abs(dx)>viewSpan/2 || Math.abs(dz)>viewSpan/2) continue
        const ex=mapX(enemy.root.position.x), ey=mapY(enemy.root.position.z)
        ctx.beginPath(); ctx.arc(ex,ey,5.5,0,Math.PI*2); ctx.fillStyle='#050505'; ctx.fill()
        ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.3; ctx.stroke()
        ctx.beginPath(); ctx.arc(ex,ey,3.8,0,Math.PI*2); ctx.fillStyle='#ff2424'; ctx.fill()
        visibleHostiles+=1
      }
      ctx.fillStyle='#ff6860'; ctx.font='bold 10px Arial'; ctx.textAlign='left'
      ctx.fillText('● '+visibleHostiles,7,13)
      const heading=aircraftView?level2Plane.root.rotation.y:player.rotation.y
      // Level 1 aircraft's radar marker was mirrored against its actual flight direction.
      // Reverse only the Level 1 aircraft marker; Level 2 and on-foot radar stay unchanged.
      const radarArrowRotation = aircraftView && activeLevelRef.current === 1 ? heading : -heading
      ctx.save(); ctx.translate(center,center); ctx.rotate(radarArrowRotation)
      ctx.beginPath(); ctx.moveTo(0,7); ctx.lineTo(5,-5); ctx.lineTo(-5,-5); ctx.closePath()
      ctx.fillStyle='#d7ff8b'; ctx.fill(); ctx.strokeStyle='#ffffff'; ctx.lineWidth=1; ctx.stroke()
      ctx.restore(); ctx.restore()
      ctx.strokeStyle='rgba(210,230,196,0.3)'; ctx.lineWidth=1; ctx.strokeRect(0.5,0.5,size-1,size-1)
    }

    const movement = scene.onBeforeRenderObservable.add(() => {
      // Keep physics steps bounded, but let real elapsed frame time drive mission timers.
      // Capping dt at 40ms made the 30-second flight timer run too slowly on low-FPS PCs.
      const frameDt = engine.getDeltaTime() / 1000
      const dt = Math.min(frameDt, 0.04)
      qualityController?.update(frameDt)
      if (activeLevelRef.current !== 2 || !drivingCarRef.current || pausedRef.current) gameAudio.stopCarEngine?.()
      if (drivingCarRef.current && playerCarRef.current && player && activeLevelRef.current === 2 && !pausedRef.current) {
        const car = playerCarRef.current
        const wheel = joystickRef.current
        const steer = Math.abs(wheel.x) > 0.12 ? wheel.x : ((keys.has('d') || keys.has('arrowright') || touchKeys.has('d') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') || touchKeys.has('a') ? 1 : 0))
        const throttle = wheel.y < -0.15 || keys.has('w') || keys.has('arrowup') || touchKeys.has('w')
        const brake = wheel.y > 0.15 || keys.has('s') || keys.has('arrowdown') || touchKeys.has('s')
        const speed = throttle ? 19 : brake ? -7 : 0
        gameAudio.updateCarEngine?.(Math.abs(speed))
        // This GLB's visible bonnet/front points along local -Z, not +Z.
        // Reverse steering yaw and travel vector together so W drives nose-first.
        // Left input must yaw left and right input yaw right.
        car.rotation.y += steer * dt * (Math.abs(speed) > 0 ? 0.9 : 0.25)
        const forward = new Vector3(-Math.sin(car.rotation.y), 0, -Math.cos(car.rotation.y))
        const nextX = car.position.x + forward.x * speed * dt
        const nextZ = car.position.z + forward.z * speed * dt
        if (Math.hypot(nextX, nextZ) < 820) { car.position.x = nextX; car.position.z = nextZ }
        car.position.y = level2TerrainHeight(car.position.x, car.position.z) + (car.metadata?.groundOffset ?? 0.82)
        // The player must never render on top of the jeep. Keep the rig disabled
        // for the entire driving session; EXIT CAR explicitly re-enables it.
        setPlayerCharacterVisible(player, false)
        // Keep the jeep framed from a stable rear chase camera. The old target
        // was placed behind the jeep, which pushed the camera much too far back.
        const target = car.position.add(new Vector3(0, 2.35, 0)).add(forward.scale(1.8))
        camera.target.copyFrom(Vector3.Lerp(camera.target, target, Math.min(1, dt * 6)))
        const desiredAlpha = car.rotation.y + Math.PI / 2 + vehicleLookAlphaOffset
        let alphaDelta = desiredAlpha - camera.alpha
        while (alphaDelta > Math.PI) alphaDelta -= Math.PI * 2
        while (alphaDelta < -Math.PI) alphaDelta += Math.PI * 2
        camera.alpha += alphaDelta * Math.min(1, dt * 4.5)
        camera.beta += (Math.max(0.62, Math.min(1.38, 1.08 + vehicleLookBetaOffset)) - camera.beta) * Math.min(1, dt * 3)
        camera.radius += (11.5 - camera.radius) * Math.min(1, dt * 3)
      }
      if (player && planeBoarding && level2Plane && gameStateRef.current === 'playing' && !pausedRef.current) {
        planeBoardingElapsed += dt
        const boardingT = Math.min(1, planeBoardingElapsed / 3.0)
        const boardingStartZ = -10.2
        const boardingEndZ = level2Plane.pilotPosition.z
        player.position.set(0, -0.55, boardingStartZ + (boardingEndZ - boardingStartZ) * boardingT)
        animatePlayerCharacter(player, boardingT < 1, boardingT < 1, false, false, false)
        const boardingTarget = level2Plane.root.position.add(new Vector3(0, 1.8, 0))
        camera.target.copyFrom(Vector3.Lerp(camera.target, boardingTarget, Math.min(1, dt * 5)))
        camera.alpha = -Math.PI / 2 - level2Plane.root.rotation.y
        camera.beta = 1.2
        camera.radius = 23
        if (boardingT >= 1) {
          planeBoarding = false
          planePhase = 'taxi'
          setPlaneStatus('pilot')
          setNotice('PILOT SEAT • W গতি • A/D মোড় • SPACE উড্ডয়ন')
        }
      }
      if (player && planePilotMode && !planeBoarding && level2Plane && gameStateRef.current === 'playing' && !pausedRef.current) {
        const plane = level2Plane.root
        // Clamp frame time so a dropped frame cannot produce a sudden aircraft teleport/jolt.
        const flightDt = Math.min(dt, 0.05)
        if (activeLevelRef.current === 1 && planeAirborne) {
          // Count actual elapsed time (up to 250ms/frame after a stall), not capped physics time.
          planeFlightElapsed += Math.min(frameDt, 0.25)
        }
        const smooth = 1 - Math.exp(-flightDt * 3.2)
        const flightWheel = joystickRef.current
        const throttle = flightWheel.y < -0.15 || keys.has('w')
        const brake = flightWheel.y > 0.15 || keys.has('s')
        const groundDeceleration = planeAirborne ? 2.2 : 12
        const targetSpeed = throttle ? 18 : brake ? 0 : Math.max(0, planeSpeed - groundDeceleration * flightDt)
        planeSpeed += (targetSpeed - planeSpeed) * Math.min(1, flightDt * (brake ? 3.8 : planeAirborne ? 1.35 : 3.2))
        gameAudio.updateJetEngine?.(planeSpeed, planeAirborne)
        const steering = Math.abs(flightWheel.x) > 0.12 ? flightWheel.x : ((keys.has('d') || keys.has('arrowright') ? 1 : 0)
          - (keys.has('a') || keys.has('arrowleft') ? 1 : 0))
        plane.rotation.y += steering * (planeAirborne ? 0.16 : 0.11) * (0.25 + planeSpeed / 50) * flightDt
        const forward = new Vector3(Math.sin(plane.rotation.y), 0, Math.cos(plane.rotation.y))
        plane.position.x += forward.x * planeSpeed * flightDt
        plane.position.z += forward.z * planeSpeed * flightDt
        plane.position.x = Math.max(-225, Math.min(225, plane.position.x))
        plane.position.z = Math.max(-225, Math.min(225, plane.position.z))

        // Transfer to Level 2 exactly 30 seconds after takeoff.
        // Do not depend on altitude or reaching a particular world coordinate.
        if (activeLevelRef.current === 1 && planeAirborne && !planeHasTransferredToLevel2
          && planeFlightElapsed >= 30) {
          try {
            // Fully remove the Level 1 sky dome and cloud shell during the
            // city handoff. Their large transparent/infinite-distance spheres
            // can cover the Level 2 camera with a flat pale haze on some GPUs.
            // Level 2 uses the scene clear colour as its sky instead.
            for (const mesh of levelOneMeshes || []) {
              if (mesh.isDisposed()) continue
              mesh.setEnabled(false)
            }
            scene.clearColor = new Color4(0.52, 0.68, 0.82, 1)
            scene.fogColor = new Color3(0.52, 0.68, 0.82)
            scene.fogDensity = 0.00065
            // Stop the Level 1 train loop and its real pass-by recording before the city loads.
            world?.railwayTrain?.dispose?.()
            disposeEnemies(enemies)
            const previousMeshes = new Set(scene.meshes)
            world = createLevel2Island(scene, qualitySettings)
            level2Meshes = mergeStaticMeshes(
              scene.meshes.filter(mesh => !previousMeshes.has(mesh)),
            ).meshes
            level2Systems?.dispose()
            level2Systems = createLevel2Systems(scene, qualitySettings)
            playerCarRef.current = world.playerCar
            drivingCarRef.current = false
            setDrivingCar(false)
            activeTerrainHeight = level2TerrainHeight
            activeLevelRef.current = 2
            setActiveLevel(2)
            setKills(0)
            setEnemiesLeft(0)
            setLevelEnemyTotal(world.enemySpawnPoints.length)
            // The cloud layer masks the world handoff; preserve heading and speed
            // so the aircraft continues a single approach rather than restarting.
            plane.position.set(world.runway.x, Math.max(42, plane.position.y), world.runway.z - 150)
            plane.rotation.y = 0
            planePitch = 0
            planeBank = 0
            planeHasTransferredToLevel2 = true
            setNotice('LEVEL 2 • MODERN CITY APPROACH — runway-তে নিরাপদে অবতরণ করুন')
          } catch (error) {
            console.error('Mid-flight city transition failed:', error)
            setNotice('CITY APPROACH LOAD FAILED • বিমান নিরাপদ উচ্চতায় রাখুন')
          }
        }

        const runway = world.runway || { x: 0, z: -8, width: 34, length: 178 }
        const runwaySurfaceY = Number.isFinite(runway.surfaceY)
          ? runway.surfaceY
          : activeTerrainHeight(runway.x, runway.z) + 0.16
        const insideRunwayFootprint = Math.abs(plane.position.x - runway.x) <= runway.width / 2
          && Math.abs(plane.position.z - runway.z) <= runway.length / 2
        // The runway is flat; use its actual surface height while taxiing/landing.
        // The 3.41m root offset places the bottom of the main wheels on that surface.
        const groundY = insideRunwayFootprint
          ? runwaySurfaceY + 3.41
          : activeTerrainHeight(plane.position.x, plane.position.z) + 3.41
        const climb = (planeAirborne && flightWheel.y < -0.15) || keys.has('arrowup') || keys.has('i')
        const descend = (planeAirborne && flightWheel.y > 0.15) || keys.has('arrowdown') || keys.has('k')
        if (!planeAirborne) {
          plane.position.y = groundY
          if (keys.has(' ') && planeSpeed > 12) {
            planeAirborne = true
            planeFlightElapsed = 0
            plane.position.y = groundY + 2.5
            planeVerticalSpeed = 1.4
            planePhase = 'flight'
            setPlaneStatus('flight')
            setNotice('TAKEOFF • ↑ দিয়ে উপরে উঠুন, ↓ দিয়ে নামুন • runway-তে অবতরণ করুন')
          }
        } else {
          // Aircraft climbs and descends with gradual vertical acceleration, not instant up/down jumps.
          const targetVerticalSpeed = climb ? 3.8 : descend ? -2.0 : 0
          planeVerticalSpeed += (targetVerticalSpeed - planeVerticalSpeed) * Math.min(1, flightDt * 1.8)
          plane.position.y += planeVerticalSpeed * flightDt
          if (plane.position.y <= groundY) {
            // A 737 must be aligned with the runway, centered over it, and slowed before touchdown.
            // Keep the aircraft in a shallow, stable flare if any condition is not yet met.
            const runwayHeadingError = Math.atan2(Math.sin(plane.rotation.y), Math.cos(plane.rotation.y))
            const runwayLanding = Math.abs(plane.position.x - runway.x) <= Math.min(10.5, runway.width * 0.32)
              && Math.abs(plane.position.z - runway.z) <= runway.length / 2 - 12
              && Math.abs(runwayHeadingError) <= 0.20
              && planeSpeed <= 22
            if (runwayLanding) {
              plane.position.y = groundY
              planeAirborne = false
              planeVerticalSpeed = 0
              planePhase = 'landed'
              gameAudio.playJetLanding?.()
              setPlaneStatus('landed')
              setNotice('SMOOTH RUNWAY TOUCHDOWN • ব্রেক ধরে বিমান থামান • E চাপুন নামতে')
            } else {
              plane.position.y = groundY + 1.8
              planeVerticalSpeed = 0
              if (planeSpeed > 22) {
                setNotice('LANDING APPROACH • S ধরে গতি কমান, তারপর ↓ চাপুন')
              } else if (Math.abs(runwayHeadingError) > 0.20) {
                setNotice('RUNWAY ALIGNMENT • runway-র সঙ্গে বিমান সোজা করুন')
              } else {
                setNotice('RUNWAY ALIGNMENT • runway-র মাঝখানে নামুন')
              }
            }
          }
        }
        const targetPitch = planeAirborne
          ? (climb ? -0.055 : descend ? 0.045 : 0)
          : (planeSpeed > 10 ? -0.012 : 0)
        const targetBank = planeAirborne ? -steering * 0.12 : -steering * 0.035
        planePitch += (targetPitch - planePitch) * smooth
        planeBank += (targetBank - planeBank) * (1 - Math.exp(-flightDt * 2.4))
        plane.rotation.x = planePitch
        plane.rotation.z = planeBank
        // Lock the chase camera to a damped aircraft heading. Orbit-camera inertia
        // fighting a per-frame alpha assignment caused visible micro-jitter.
        const cameraTarget = plane.position.add(new Vector3(0, 2.2, 0))
        const cameraBlend = 1 - Math.exp(-flightDt * 4.5)
        camera.target.copyFrom(Vector3.Lerp(camera.target, cameraTarget, cameraBlend))
        camera.inertia = 0
        const desiredCameraAlpha = -Math.PI / 2 - plane.rotation.y + vehicleLookAlphaOffset
        const cameraAngleDelta = Math.atan2(
          Math.sin(desiredCameraAlpha - camera.alpha),
          Math.cos(desiredCameraAlpha - camera.alpha),
        )
        camera.alpha += cameraAngleDelta * (1 - Math.exp(-flightDt * 5.5))
        camera.beta = Math.max(0.72, Math.min(1.68, 1.2 + vehicleLookBetaOffset))
        camera.radius = 23
      }
      if (player && gameStateRef.current === 'playing' && !pausedRef.current && !planePilotMode && !drivingCarRef.current) {
        const forward = camera.getForwardRay().direction.clone()
        forward.y = 0
        if (forward.lengthSquared() > 0) forward.normalize()
        const right = Vector3.Cross(Vector3.Up(), forward).normalize()
        const move = Vector3.Zero()
        if (keys.has('w') || keys.has('arrowup') || touchKeys.has('w')) move.addInPlace(forward)
        if (keys.has('s') || keys.has('arrowdown') || touchKeys.has('s')) move.subtractInPlace(forward)
        if (keys.has('d') || keys.has('arrowright') || touchKeys.has('d')) move.addInPlace(right)
        if (keys.has('a') || keys.has('arrowleft') || touchKeys.has('a')) move.subtractInPlace(right)
        const joystick = joystickRef.current
        if (Math.abs(joystick.x) > 0.08 || Math.abs(joystick.y) > 0.08) {
          move.addInPlace(right.scale(joystick.x)).addInPlace(forward.scale(-joystick.y))
        }

        const moving = move.lengthSquared() > 0.01
        if (moving && grounded) {
          const stepInterval = proneRef.current ? 620 : crouchedRef.current ? 470 : 330
          const now = performance.now()
          if (now - lastFootstepAt >= stepInterval) {
            gameAudio.playFootstep(proneRef.current || crouchedRef.current)
            lastFootstepAt = now
          }
        } else {
          lastFootstepAt = 0
        }
        const isProne = proneRef.current
        const isCrouched = crouchedRef.current || isProne
        const sprinting = moving && !isCrouched
        if (moving) {
          move.normalize()
          const speed = isProne ? 1.45 : isCrouched ? 3.2 : 9.4
          const step = move.scale(speed * dt)
          const nextX = player.position.x + step.x
          const nextZ = player.position.z + step.z
          if (Math.hypot(nextX, player.position.z) < 222 && !isBlocked(nextX, player.position.z, 0.62, world.obstacles)) {
            player.position.x = nextX
          }
          if (Math.hypot(player.position.x, nextZ) < 222 && !isBlocked(player.position.x, nextZ, 0.62, world.obstacles)) {
            player.position.z = nextZ
          }
          player.rotation.y = Math.atan2(move.x, move.z)
        } else if (aimingRef.current) {
          const direction = camera.getForwardRay().direction
          player.rotation.y = Math.atan2(direction.x, direction.z)
        }

        const jumpPressed = keys.has(' ') || keys.has('Space') || touchKeys.has(' ')
        if (jumpPressed && grounded && !isCrouched && !isProne) {
          verticalVelocity = 7.2
          grounded = false
        }
        if (!grounded) {
          verticalVelocity -= 18 * dt
          player.position.y += verticalVelocity * dt
          const floor = (world.runway && Math.abs(player.position.x - world.runway.x) <= world.runway.width / 2 && Math.abs(player.position.z - world.runway.z) <= world.runway.length / 2 ? world.runway.surfaceY : activeTerrainHeight(player.position.x, player.position.z)) + (isProne ? 0.42 : 0)
          if (player.position.y <= floor) {
            player.position.y = floor
            verticalVelocity = 0
            grounded = true
          }
        } else {
          player.position.y = (world.runway && Math.abs(player.position.x - world.runway.x) <= world.runway.width / 2 && Math.abs(player.position.z - world.runway.z) <= world.runway.length / 2 ? world.runway.surfaceY : activeTerrainHeight(player.position.x, player.position.z)) + (isProne ? 0.42 : 0)
        }

        // Keep the player below/left of the reticle by looking ahead of the
        // character instead of aiming the camera at the player's torso.
        // This creates a lightweight over-the-shoulder aiming view without
        // adding meshes, post-processing, or extra GPU cost.
        const isAiming = aimingRef.current
        if (isAiming) {
          const reticleEnemyId = getReticleEnemyId()
          if (reticleEnemyId !== undefined) aimLockedEnemyId = reticleEnemyId
        } else {
          aimLockedEnemyId = null
        }

        const lockedEnemy = aimLockedEnemyId === null ? null : enemies[aimLockedEnemyId]
        if (isAiming && lockedEnemy && !lockedEnemy.dead) {
          const target = lockedEnemy.root.position.add(new Vector3(0, 1.05, 0))
          camera.setTarget(target, false, false, true)
        } else {
          aimLockedEnemyId = null
          const viewForward = camera.getForwardRay().direction.clone()
          viewForward.y = 0
          if (viewForward.lengthSquared() > 0) viewForward.normalize()
          const viewRight = Vector3.Cross(Vector3.Up(), viewForward).normalize()
          const lookAhead = isAiming ? 3.4 : 2.0
          const shoulderOffset = isAiming ? 0.9 : 0
          const target = player.position
            .add(new Vector3(0, isProne ? 0.42 : isCrouched ? 1.05 : 1.5, 0))
            .add(viewForward.scale(lookAhead))
            .add(viewRight.scale(shoulderOffset))
          camera.target.copyFrom(Vector3.Lerp(camera.target, target, Math.min(1, dt * (isAiming ? 12 : 7))))
        }
        const desiredRadius = isAiming ? 5.2 : 9.5
        camera.radius += (desiredRadius - camera.radius) * Math.min(1, dt * (isAiming ? 9 : 4))
        animatePlayerCharacter(player, moving, sprinting, !grounded, isCrouched, aimingRef.current)
        player.rotation.x = isProne ? Math.PI / 2 : 0

        for (const enemy of enemies) {
          updateEnemy(enemy, dt, player.position, {
            terrainHeight: activeTerrainHeight,
            isBlocked: (x, z, radius) => isBlocked(x, z, radius, world.obstacles),
            playerCrouched: isCrouched,
            canSeePlayer,
            damagePlayer: setPlayerHealth,
            visualDistance: qualitySettings?.enemyVisualDistance,
            aiDistance: qualitySettings?.enemyAiDistance,
            aiInterval: qualitySettings?.enemyAiInterval,
            onEnemyFire: (enemy, targetPosition) => {
              if (scene.isDisposed) return
              gameAudio.playEnemyShot(Vector3.Distance(enemy.root.position, player.position))
              const yaw = enemy.root.rotation.y
              const start = enemy.root.position.add(new Vector3(Math.sin(yaw) * 0.42, 1.42, Math.cos(yaw) * 0.42))
              const end = targetPosition.add(new Vector3(0, proneRef.current ? 0.4 : crouchedRef.current ? 0.82 : 1.15, 0))
              const tracer = MeshBuilder.CreateLines('enemy-bullet-tracer', {
                points: [start, end],
              }, scene)
              tracer.color = new Color3(1, 0.28, 0.08)
              tracer.alpha = 0.88
              setTimeout(() => {
                if (!scene.isDisposed) tracer.dispose()
              }, 95)
            },
          })
        }

        for (const pickup of world.pickups) {
          if (!pickup.mesh.isEnabled()) continue
          if (Vector3.DistanceSquared(player.position, pickup.mesh.position) > 4) continue
          if (pickup.type === 'medkit' && healthRef.current >= 100) continue
          if (pickup.type === 'ammo' && reserveAmmoRef.current >= 240) continue
          if (pickup.type === 'armor' && armorRef.current >= 100) continue
          if (pickup.type === 'medkit') {
            healthRef.current = Math.min(100, healthRef.current + 35)
            setHealth(healthRef.current)
            setNotice('মেডিকিট সংগ্রহ করেছেন • স্বাস্থ্য পুনরুদ্ধার')
          } else if (pickup.type === 'ammo') {
            reserveAmmoRef.current += 30
            setReserveAmmo(reserveAmmoRef.current)
            setNotice('অ্যামুনিশন সংগ্রহ করেছেন • +৩০ রাউন্ড')
          } else {
            armorRef.current = Math.min(100, armorRef.current + 50)
            setArmor(Math.round(armorRef.current))
            setNotice('আর্মার ভেস্ট সংগ্রহ করেছেন • সুরক্ষা +৫০')
          }
          pickup.mesh.setEnabled(false)
          pickup.marker?.setEnabled(false)
        }

        if (firingRef.current) shootRef.current?.()
      }

      if (activeLevelRef.current === 2 && level2Systems && player && gameStateRef.current === 'playing' && !pausedRef.current) {
        level2Systems.update(dt, player)
      }

      const now = performance.now()
      if (now - lastRadarUpdate > 150 && player) {
        lastRadarUpdate = now
        drawRadar()
      }
      if (now - lastUiUpdate > 350) {
        lastUiUpdate = now
        setHealth(Math.round(healthRef.current))
      }
      if (now - lastEnemyArrowUpdate > 100 && player && enemies?.length) {
        lastEnemyArrowUpdate = now
        let closest = null
        let closestDistance = Infinity
        for (const enemy of enemies) {
          if (enemy.dead || !enemy.root.isEnabled()) continue
          const dx = enemy.root.position.x - player.position.x
          const dz = enemy.root.position.z - player.position.z
          const distance = Math.hypot(dx, dz)
          if (distance < closestDistance) {
            closestDistance = distance
            closest = { dx, dz }
          }
        }
        if (closest) {
          const view = camera.getForwardRay().direction
          const viewYaw = Math.atan2(view.x, view.z)
          const targetYaw = Math.atan2(closest.dx, closest.dz)
          let angle = targetYaw - viewYaw
          angle = Math.atan2(Math.sin(angle), Math.cos(angle)) * 180 / Math.PI
          setNearestEnemyArrow({ visible: true, angle, distance: Math.round(closestDistance) })
        } else {
          setNearestEnemyArrow({ visible: false, angle: 0, distance: 0 })
        }
      }
    })

    scene.onBeforeRenderObservable.add(() => {
      if (gameStateRef.current === 'transition') updateVictoryDancePose(playerRef.current)
    })
    if (!contextLost) engine.runRenderLoop(() => scene.render())
    let resizeFrame = 0
    const resize = () => {
      if (resizeFrame) cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0
        if (!disposed && !engine.isDisposed) engine.resize()
      })
    }
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('orientationchange', resize, { passive: true })
    window.visualViewport?.addEventListener('resize', resize, { passive: true })

    return () => {
      disposed = true
      abandonCharacterLoad = true
      if (resizeFrame) cancelAnimationFrame(resizeFrame)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      window.removeEventListener('resize', resize)
      window.removeEventListener('orientationchange', resize)
      window.visualViewport?.removeEventListener('resize', resize)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', clearKeys)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      canvas.removeEventListener('pointerdown', fireDown)
      canvas.removeEventListener('pointerdown', aimDown)
      canvas.removeEventListener('pointerdown', touchLookStart)
      canvas.removeEventListener('pointermove', touchLookMove)
      canvas.removeEventListener('pointerup', touchLookEnd)
      canvas.removeEventListener('pointercancel', touchLookEnd)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('contextmenu', contextMenu)
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current)
      if (damageTimerRef.current) clearTimeout(damageTimerRef.current)
      if (hitConfirmTimerRef.current) clearTimeout(hitConfirmTimerRef.current)
      clearTimeout(characterLoadTimer)
      if (transitionTimer) clearTimeout(transitionTimer)
      if (victoryDanceTimer) clearTimeout(victoryDanceTimer)
      gameAudio.stopJetEngine?.()
      gameAudio.stopVictoryDanceMusic?.()
      level2Systems?.dispose()
      level2Systems = null
      level2Plane?.dispose()
      if (characterLoadTimeout) clearTimeout(characterLoadTimeout)
      if (player?.metadata?.flashTimer) clearTimeout(player.metadata.flashTimer)
      loadedPlayer?.dispose()
      touchKeys.clear()
      firingRef.current = false
      shootRef.current = null
      playerRef.current = null
      scene.onBeforeRenderObservable.remove(movement)
      disposeEnemies(enemies)
      scene.dispose()
      engine.dispose()
      cameraRef.current = null
    }
  }, [reload, retryAttempt, useWebGL1])

  const retryGame = () => {
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current)
    if (damageTimerRef.current) clearTimeout(damageTimerRef.current)
    if (hitConfirmTimerRef.current) clearTimeout(hitConfirmTimerRef.current)
    setHitConfirm(false)
    playerRef.current = null
    shootRef.current = null
    firingRef.current = false
    pausedRef.current = true
    aimingRef.current = false
    crouchedRef.current = false
    reloadingRef.current = false
    gameStateRef.current = 'playing'
    ammoRef.current = MAGAZINE_SIZE
    reserveAmmoRef.current = INITIAL_RESERVE
    healthRef.current = 100
    armorRef.current = 0
    touchKeysRef.current.clear()
    setInitialization(INITIALIZING)
    setHealth(100)
    setArmor(0)
    setKills(0)
    setEnemiesLeft(45)
    setLevelEnemyTotal(45)
    activeLevelRef.current = 1
    setActiveLevel(1)
    setLevelTransition('')
    setPlaneStatus('')
    setAmmo(MAGAZINE_SIZE)
    setReserveAmmo(INITIAL_RESERVE)
    setReloading(false)
    setPaused(false)
    setAiming(false)
    setCrouched(false)
    setDamagePulse(false)
    setGameState('playing')
    setNotice('WASD চলাফেরা • ডান মাউস চেপে লক্ষ্য করুন • বামে গুলি করুন')
    setUseWebGL1(false)
    setRetryAttempt(attempt => attempt + 1)
  }

  const pressTouch = key => event => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    touchKeysRef.current.add(key)
  }
  const tapVirtualKey = key => {
    const down = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    window.dispatchEvent(down);
    window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
  }
  const releaseTouch = key => event => {
    event.preventDefault()
    touchKeysRef.current.delete(key)
  }
  const updateJoystick = event => {
    const element = event.currentTarget
    const rect = element.getBoundingClientRect()
    const radius = rect.width * 0.31
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    const distance = Math.hypot(dx, dy)
    const scale = distance > radius ? radius / distance : 1
    const x = dx * scale
    const y = dy * scale
    joystickRef.current = { x: x / radius, y: y / radius }
    setJoystickOffset({ x, y })
  }
  const startJoystick = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.currentTarget.dataset.pointerId = String(event.pointerId)
    updateJoystick(event)
  }
  const moveJoystick = event => {
    if (event.currentTarget.dataset.pointerId !== String(event.pointerId)) return
    event.preventDefault()
    updateJoystick(event)
  }
  const stopJoystick = event => {
    if (event.currentTarget.dataset.pointerId !== String(event.pointerId)) return
    event.preventDefault()
    delete event.currentTarget.dataset.pointerId
    joystickRef.current = { x: 0, y: 0 }
    setJoystickOffset({ x: 0, y: 0 })
  }
  const fireTouch = event => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    firingRef.current = true
    shootRef.current?.()
  }
  const stopFireTouch = event => {
    event.preventDefault()
    firingRef.current = false
  }
  const aimTouch = event => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    aimingRef.current = true
    setAiming(true)
  }
  const stopAimTouch = event => {
    event.preventDefault()
    aimingRef.current = false
    setAiming(false)
  }
  const togglePause = () => {
    setPaused(value => {
      const next = !value
      pausedRef.current = next
      if (next) {
        firingRef.current = false
        touchKeysRef.current.clear()
        joystickRef.current = { x: 0, y: 0 }
        setJoystickOffset({ x: 0, y: 0 })
      }
      return next
    })
  }

  return <main className={'arena-screen' + (aiming ? ' is-aiming' : '') + (damagePulse ? ' taking-damage' : '')}>
    <canvas key={`${retryAttempt}-${useWebGL1 ? 'webgl1' : 'auto'}`} ref={canvasRef} className="game-canvas" aria-label="Third-person island battle game" />
    {initialization.status !== 'ready' && <div className="game-init-overlay" role={initialization.status === 'error' ? 'alert' : 'status'} aria-live="polite">
      <div className="game-init-card">
        {initialization.status === 'loading'
          ? <>
            <span className="eyebrow">{initialization.stage}</span>
            <div className="init-spinner" aria-hidden="true"/>
            <h2>যুদ্ধক্ষেত্র প্রস্তুত হচ্ছে</h2>
            <p>WebGL দৃশ্য এবং Athletic_man.glb চরিত্র লোড হচ্ছে।</p>
            {initialization.progress !== null && <div
              className="init-progress"
              role="progressbar"
              aria-label="Character loading progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(initialization.progress * 100)}
            >
              <i style={{ width: Math.round(initialization.progress * 100) + '%' }}/>
              <span>{Math.round(initialization.progress * 100)}%</span>
            </div>}
          </>
          : <>
            <span className="eyebrow">{initialization.stage}</span>
            <h2>গেম শুরু করা যায়নি</h2>
            <p>ব্যর্থ ধাপের আসল error:</p>
            <pre className="init-error-details">{initialization.error}</pre>
            <button className="primary-btn" onClick={retryGame}><RotateCcw size={15}/> আবার চেষ্টা করুন</button>
          </>}
        <button className="text-btn" onClick={onExit}>লবিতে ফিরে যান</button>
      </div>
    </div>}
    {initialization.status === 'ready' && <>
    <header className="arena-top">
      <button className="icon-btn" onClick={onExit} aria-label="Return to lobby"><ArrowLeft size={19}/></button>
      <div className="arena-title"><span className="eyebrow">ONTORS • ISLAND OPERATIONS</span><strong>{activeLevel === 1 ? 'THE WILDS / SECTOR 07' : activeLevel === 2 ? 'MODERN CITY / LEVEL 02' : 'MILITARY AIRBASE / LEVEL 03'}</strong></div>
      <div className="arena-top-right"><span className="live-dot"/> LIVE COMBAT <button className="icon-btn" onClick={togglePause} aria-label="Pause game"><Pause size={17}/></button></div>
    </header>

    <div className="arena-stats">
      <div className="stat-chip health-stat"><Heart size={17}/><span>স্বাস্থ্য</span><b>{health}</b><div className="health-track"><i style={{ width: health + '%' }}/></div></div>
      <div className="stat-chip armor-stat"><Shield size={17}/><span>ARMOR</span><b>{armor}</b><div className="armor-track"><i style={{ width: armor + '%' }}/></div></div>
      <div className="stat-chip"><Skull size={17}/><span>শত্রু</span><b>{enemiesLeft}</b></div>
      <div className="stat-chip"><Trophy size={17}/><span>এলিমিনেশন</span><b>{kills}</b></div>
    </div>

    <div className={'crosshair' + (hitConfirm ? ' crosshair-hit' : '')} style={hitConfirm ? {
      color: hitConfirm === 'kill' ? '#ff4d4d' : hitConfirm === 'head' ? '#ffd166' : '#ff7777',
      transform: 'scale(1.35)',
    } : undefined}><Crosshair size={aiming ? 19 : 25}/></div>
    {hitConfirm && <div className={'hit-feedback hit-feedback-' + hitConfirm} style={{
      position: 'absolute', left: '50%', top: 'calc(50% + 28px)',
      transform: 'translateX(-50%)', zIndex: 12, pointerEvents: 'none',
      color: hitConfirm === 'kill' ? '#ff4d4d' : hitConfirm === 'head' ? '#ffd166' : '#ff7777',
      fontWeight: 900, fontSize: hitConfirm === 'kill' ? 18 : 15,
      letterSpacing: '0.12em', textShadow: '0 2px 8px #000',
      whiteSpace: 'nowrap',
    }}>
      {hitConfirm === 'kill' ? '✖ ELIMINATED' : hitConfirm === 'head' ? '✕ HEADSHOT' : '✕ HIT'}
    </div>}
    <div className="aim-label">{aiming ? 'AIMING' : 'HIP FIRE'}</div>
    {nearestEnemyArrow.visible && <div className="nearest-enemy-indicator" aria-label={`Nearest enemy ${nearestEnemyArrow.distance} meters`}>
      <div className="nearest-enemy-arrow" style={{ transform: `rotate(${nearestEnemyArrow.angle}deg)` }}>
        <span className="arrow-shaft" />
        <span className="arrow-head" />
      </div>
      <span className="nearest-enemy-distance">{nearestEnemyArrow.distance}m</span>
    </div>}

    <aside className="battle-radar">
      <canvas ref={radarRef} width="176" height="176" aria-label="Enemy radar map" />
      <div className="radar-label"><span/> HOSTILES / {enemiesLeft}</div>
    </aside>

    <div className="weapon-card">
      <div className="weapon-icon"><Target size={26}/></div>
      <div className="weapon-ammo"><small>5.56 × 45 / ASSAULT RIFLE</small><strong>{String(ammo).padStart(2, '0')} <em>/ 30</em></strong></div>
      <span className="reserve-ammo">+{reserveAmmo}</span>
      <button onClick={reload} disabled={reloading || ammo >= MAGAZINE_SIZE || reserveAmmo <= 0}>
        <RotateCcw size={14}/> {reloading ? 'রিলোড...' : 'রিলোড [R]'}
      </button>
    </div>
    <div className="controls-hint">
      <span className="control-group"><kbd>W A S D</kbd><span>চলাফেরা</span></span>
      <span className="control-group"><kbd>SHIFT</kbd><span>স্প্রিন্ট</span></span>
      <span className="control-group"><kbd>SPACE</kbd><span>লাফ</span></span>
      <span className="control-group"><kbd>C</kbd><span>ক্রাউচ</span></span>
      {import.meta.env.DEV && <span className="control-group"><kbd>L</kbd><span>LEVEL 2</span></span>}
      <span className="control-group"><kbd>RMB</kbd><span>লক্ষ্য</span></span>
      <span className="control-group"><kbd>LMB</kbd><span>গুলি</span></span>
    </div>

    <div className="mobile-controls" aria-label="Game controls">
      <div className="touch-actions" aria-label="Action buttons">
        <button className="touch-action jump-touch" onPointerDown={pressTouch(' ')} onPointerUp={releaseTouch(' ')} onPointerCancel={releaseTouch(' ')} onLostPointerCapture={releaseTouch(' ')}>JUMP</button>
        <button className={'touch-action ' + (prone ? 'touch-active' : '')} onClick={() => {
          proneRef.current = !proneRef.current
          setProne(proneRef.current)
          if (proneRef.current) { crouchedRef.current = false; setCrouched(false) }
        }}>{prone ? 'উঠুন' : 'PRONE'}</button>
        <button className={'touch-action ' + (aiming ? 'touch-active' : '')} onPointerDown={aimTouch} onPointerUp={stopAimTouch} onPointerCancel={stopAimTouch} onLostPointerCapture={stopAimTouch}>AIM</button>
        <button className="touch-action fire-touch" onPointerDown={fireTouch} onPointerUp={stopFireTouch} onPointerCancel={stopFireTouch} onLostPointerCapture={stopFireTouch}>FIRE</button>
        <button className="touch-action reload-touch" onClick={reload} disabled={reloading || ammo >= MAGAZINE_SIZE || reserveAmmo <= 0} aria-label="Reload weapon">
          <RotateCcw size={13}/> {reloading ? 'রিলোড...' : 'RELOAD'}
        </button>
        <button className="touch-action" onClick={() => tapVirtualKey('e')} aria-label="Interact, board or exit">USE</button>
        <button className={'touch-action ' + (crouched ? 'touch-active' : '')} onClick={() => tapVirtualKey('c')} aria-label="Toggle crouch">CROUCH</button>
        {activeLevel === 2 && drivingCar && <button className="touch-action" onClick={() => tapVirtualKey('h')}>HORN</button>}
      </div>
      <div className="virtual-joystick" role="application" aria-label={activeLevel === 2 && (drivingCar || planeStatus === 'pilot' || planeStatus === 'flight') ? "Vehicle control wheel" : "Movement joystick"}
        onPointerDown={startJoystick} onPointerMove={moveJoystick} onPointerUp={stopJoystick}
        onPointerCancel={stopJoystick} onLostPointerCapture={stopJoystick}>
        <span className="joystick-ring" aria-hidden="true" />
        {activeLevel === 2 && (drivingCar || planeStatus === 'pilot' || planeStatus === 'flight') && <span className="joystick-mode-label">UP: GO / DOWN: BRAKE<br/>LEFT • RIGHT: STEER</span>}
        <span className="joystick-thumb" style={{ transform: `translate(calc(-50% + ${joystickOffset.x}px), calc(-50% + ${joystickOffset.y}px))` }} aria-hidden="true" />
      </div>
    </div>

    {activeLevel === 2 && <div className="level2-car-controls"><button className={'car-entry-btn' + (drivingCar ? ' car-active' : '')} onClick={() => {
      if (!playerCarRef.current || !playerRef.current || paused || gameState !== 'playing') return
      const car = playerCarRef.current
      if (!drivingCarRef.current) {
        car.position.set(playerRef.current.position.x + 2, level2TerrainHeight(playerRef.current.position.x + 2, playerRef.current.position.z) + (car.metadata?.groundOffset ?? 0.82), playerRef.current.position.z)
        car.rotation.y = playerRef.current.rotation.y
        // Drag-look is handled independently from steering and firing.
        const gameCamera = cameraRef.current
        if (!gameCamera) return
        vehicleLookAlphaOffset = 0
        vehicleLookBetaOffset = 0
        if (gameCamera.inputs.attached.pointers) gameCamera.inputs.attached.pointers.buttons = [2]
        gameCamera.inertia = 0
        const initialForward = new Vector3(-Math.sin(car.rotation.y), 0, -Math.cos(car.rotation.y))
        gameCamera.alpha = car.rotation.y + Math.PI / 2
        gameCamera.beta = 1.08
        gameCamera.radius = 11.5
        gameCamera.setTarget(car.position.add(new Vector3(0, 2.35, 0)).add(initialForward.scale(1.8)))
        gameCamera.update()
        // Hide the complete player rig while driving; keep its world position
        // synced in the render loop so exit restores it at the vehicle.
        setPlayerCharacterVisible(playerRef.current, false)
        drivingCarRef.current = true
        setDrivingCar(true)
        setNotice('ONTORS MILITARY 4x4 • W গতি • A/D মোড় • H হর্ন • বুলেটপ্রুফ আর্মি 4×4')
      } else {
        setPlayerCharacterVisible(playerRef.current, true)
        playerRef.current.position.set(car.position.x + 3, level2TerrainHeight(car.position.x + 3, car.position.z), car.position.z)
        playerRef.current.rotation.set(0, car.rotation.y, 0)
        animatePlayerCharacter(playerRef.current, false, false, false, false, false)
        drivingCarRef.current = false
        gameAudioRef.current?.stopCarEngine?.()
        const gameCamera = cameraRef.current
        if (!gameCamera) return
        if (gameCamera.inputs.attached.pointers) gameCamera.inputs.attached.pointers.buttons = [2]
        gameCamera.inertia = 0.72
        vehicleLookAlphaOffset = 0
        vehicleLookBetaOffset = 0
        gameCamera.setTarget(playerRef.current.position.add(new Vector3(0, 1.6, 0)))
        gameCamera.radius = 10
        gameCamera.update()
        setDrivingCar(false)
        setNotice('মিলিটারি জিপ থেকে নেমেছেন')
      }
    }}>{drivingCar ? 'EXIT CAR' : '🪖 MILITARY JEEP'}</button>{drivingCar && <button className="car-horn-btn" onClick={() => gameAudioRef.current?.playCarHorn?.()}>HORN</button>}</div>}
    <div className="arena-notice" role="status">{notice}</div>
    {activeLevel === 2 && planeStatus && <div className="plane-flight-panel" role="status">
      <strong>{planeStatus === 'approach' ? 'AIRBASE • BOARDING' : planeStatus === 'boarding' ? 'AIRCRAFT • BOARDING' : planeStatus === 'pilot' ? 'PASSENGER JET • TAXI' : planeStatus === 'flight' ? 'PASSENGER JET • AIRBORNE' : planeStatus === 'landed' ? 'RUNWAY • LANDED' : 'MODERN CITY'}</strong>
      <span>{planeStatus === 'approach' ? 'বিমানের কাছে হাঁটুন • কাছে পৌঁছে E চাপুন' : planeStatus === 'boarding' ? 'কেবিন দিয়ে ককপিটে ওঠার অ্যানিমেশন চলছে...' : planeStatus === 'pilot' ? 'W গতি • S ব্রেক • A/D দিক • SPACE উড্ডয়ন' : planeStatus === 'flight' ? 'A/D দিক • ↑/I উপরে • ↓/K নিচে • runway-তে নামুন' : planeStatus === 'landed' ? 'বিমান থেকে নামতে E চাপুন • তারপর যুদ্ধ শুরু' : ''}</span>
    </div>}
    {levelTransition && <div className="level-transition-overlay" role="status" aria-live="assertive"><div className="level-transition-card"><span className="eyebrow">ONTORS • OPERATION CONTROL</span><div className="level-transition-mark">✦</div><h2>{levelTransition}</h2><p>{activeLevel === 1 ? 'প্রথম দ্বীপ সফলভাবে সুরক্ষিত। পরবর্তী যুদ্ধক্ষেত্র প্রস্তুত হচ্ছে।' : 'নতুন দ্বীপে অবতরণ সম্পন্ন হলে যুদ্ধ শুরু হবে।'}</p><div className="level-transition-progress"><i/></div></div></div>}
    {paused && gameState === 'playing' && <div className="pause-overlay"><div className="pause-card">
      <span className="eyebrow">FIELD PAUSED</span><h2>অপারেশন বিরতিতে</h2><p>প্রস্তুত হলে আবার যুদ্ধ শুরু করুন।</p>
      <button className="primary-btn" onClick={togglePause}><Play size={16} fill="currentColor"/> আবার শুরু</button>
      <button className="text-btn" onClick={onExit}>লবিতে ফিরে যান</button>
    </div></div>}
    {(gameState === 'lost' || gameState === 'won') && <div className="pause-overlay"><div className="pause-card result-card">
      {gameState === 'won' ? <Trophy size={33}/> : <Heart size={33}/>}
      <span className="eyebrow">{gameState === 'won' ? 'MISSION COMPLETE' : 'MISSION FAILED'}</span>
      <h2>{gameState === 'won' ? 'দ্বীপ নিরাপদ' : 'যুদ্ধ শেষ'}</h2>
      <p>{kills} / {levelEnemyTotal} শত্রু নিস্ক্রিয় • {gameState === 'won' ? 'আপনি সব মিশন সফলভাবে সম্পন্ন করেছেন।' : 'আবার চেষ্টা করুন।'}</p>
      <button className="primary-btn" onClick={onExit}>লবিতে ফিরে যান</button>
    </div></div>}
    </>}
  </main>
}

export default TrainingArena
