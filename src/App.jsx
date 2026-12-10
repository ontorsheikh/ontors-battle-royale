import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine, Scene, ArcRotateCamera, Vector3, HemisphericLight, DirectionalLight, MeshBuilder, StandardMaterial, Color3, Color4, Ray } from '@babylonjs/core'
import { Crosshair, Gamepad2, Trophy, Users, Settings, Volume2, Maximize2, Shield, Zap, Target, ArrowLeft, Play, RotateCcw } from 'lucide-react'
import { animatePlayerCharacter, createPlayerCharacter, flashPlayerWeapon, setPlayerAction } from './game/playerCharacter'
import './App.css'

const makeMat = (scene, name, color, emissive = false) => {
  const mat = new StandardMaterial(name, scene)
  mat.diffuseColor = Color3.FromHexString(color)
  if (emissive) mat.emissiveColor = Color3.FromHexString(color).scale(0.45)
  return mat
}

function TrainingArena({ onExit }) {
  const canvasRef = useRef(null)
  const [health, setHealth] = useState(100)
  const [kills, setKills] = useState(0)
  const [ammo, setAmmo] = useState(30)
  const [reloading, setReloading] = useState(false)
  const [reserveAmmo, setReserveAmmo] = useState(90)
  const reloadTimerRef = useRef(null)
  const reloadingRef = useRef(false)
  const reserveAmmoRef = useRef(90)
  const [notice, setNotice] = useState('WASD দিয়ে চলাফেরা করুন • লক্ষ্যবস্তুতে ক্লিক করে গুলি করুন')
  const [paused, setPaused] = useState(false)
  const touchKeysRef = useRef(new Set())
  const shootRef = useRef(null)
  const playerRef = useRef(null)
  const pausedRef = useRef(false)
  const ammoRef = useRef(30)
  pausedRef.current = paused
  ammoRef.current = ammo

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, adaptToDeviceRatio: true })
    const scene = new Scene(engine)
    scene.clearColor = new Color4(0.035, 0.075, 0.09, 1)
    scene.collisionsEnabled = true
    const camera = new ArcRotateCamera('player-camera', -Math.PI / 2, 1.12, 13, new Vector3(0, 1.3, 0), scene)
    camera.attachControl(canvas, true)
    camera.lowerRadiusLimit = 7
    camera.upperRadiusLimit = 19
    camera.wheelPrecision = 45
    camera.panningSensibility = 0
    camera.inertia = 0.72
    new HemisphericLight('ambient', new Vector3(0, 1, 0), scene).intensity = 0.82
    const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, 0.4), scene)
    sun.position = new Vector3(15, 25, -10)
    sun.intensity = 1.1

    const ground = MeshBuilder.CreateGround('island-ground', { width: 100, height: 100, subdivisions: 2 }, scene)
    const grass = makeMat(scene, 'grass', '#263f39')
    ground.material = grass
    const grid = MeshBuilder.CreateGround('training-pad', { width: 34, height: 34 }, scene)
    grid.position.y = 0.025
    grid.material = makeMat(scene, 'pad', '#344d48')
    let player = null
    let playerReady = false
    createPlayerCharacter(scene).then(loadedPlayer => {
      if (scene.isDisposed) { loadedPlayer.dispose(); return }
      player = loadedPlayer
      playerRef.current = loadedPlayer
      playerReady = true
      camera.target = player.position.add(new Vector3(0, 1.0, 0))
      setNotice('ক্যারেক্টার লোড হয়েছে। অনুশীলন শুরু করুন।')
    }).catch(error => {
      console.error(error)
      setNotice('3D character load হয়নি। Model path বা GLB animation data পরীক্ষা করুন।')
    })

    // Low-poly cover blocks and trees give the first training island some depth.
    const coverMat = makeMat(scene, 'cover', '#526c64')
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2
      const radius = 17 + (i % 3) * 2
      const box = MeshBuilder.CreateBox('cover-' + i, { width: 2.4, height: 1.7 + (i % 2), depth: 2.2 }, scene)
      box.position.set(Math.cos(angle) * radius, box.scaling.y * 0 + 0.85, Math.sin(angle) * radius)
      box.material = coverMat
    }
    const trunkMat = makeMat(scene, 'trunk', '#5b4938')
    const leafMat = makeMat(scene, 'leaves', '#39705b')
    for (let i = 0; i < 24; i++) {
      const angle = i * 2.399
      const radius = 23 + (i % 4) * 2
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius
      const trunk = MeshBuilder.CreateCylinder('tree-trunk-' + i, { height: 2.6, diameter: 0.48 }, scene)
      trunk.position.set(x, 1.3, z); trunk.material = trunkMat
      const crown = MeshBuilder.CreateSphere('tree-crown-' + i, { diameter: 3.2, segments: 5 }, scene)
      crown.position.set(x, 3.4, z); crown.material = leafMat
    }

    const targetMat = makeMat(scene, 'target-red', '#ff684f', true)
    const targets = []
    for (let i = 0; i < 8; i++) {
      const x = (i % 4 - 1.5) * 4.2
      const z = -8 - Math.floor(i / 4) * 7
      const body = MeshBuilder.CreateCylinder('target-' + i, { height: 1.8, diameter: 0.9, tessellation: 12 }, scene)
      body.position.set(x, 1.05, z); body.material = targetMat; body.isPickable = true
      const head = MeshBuilder.CreateSphere('target-head-' + i, { diameter: 0.65, segments: 8 }, scene)
      head.position.set(x, 2.25, z); head.material = targetMat; head.isPickable = true
      body.metadata = { targetId: i }; head.metadata = { targetId: i }
      targets.push({ body, head, active: true })
    }

    const keys = new Set()
    const down = e => {
      keys.add(e.key.toLowerCase())
      keys.add(e.code)
      if (['w','a','s','d',' '].includes(e.key.toLowerCase())) e.preventDefault()
    }
    const up = e => {
      keys.delete(e.key.toLowerCase())
      keys.delete(e.code)
    }
    const clearKeys = () => keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clearKeys)
    let lastShot = 0
    const shoot = () => {
      if (!playerReady || pausedRef.current || reloadingRef.current || ammoRef.current <= 0) return
      const now = performance.now()
      if (now - lastShot < 180) return
      lastShot = now
      flashPlayerWeapon(player)
      ammoRef.current = Math.max(0, ammoRef.current - 1)
      setAmmo(ammoRef.current)
      const ray = camera.getForwardRay(100)
      const hit = scene.pickWithRay(ray, mesh => mesh.isPickable && mesh.metadata?.targetId !== undefined)
      if (hit?.hit && hit.pickedMesh) {
        const target = targets[hit.pickedMesh.metadata.targetId]
        if (target?.active) {
          target.active = false
          target.body.dispose(); target.head.dispose()
          setKills(k => k + 1)
          setNotice('দারুণ শট! লক্ষ্যবস্তু ধ্বংস হয়েছে।')
        }
      }
    }
    shootRef.current = shoot
    const onPointer = () => { if (!pausedRef.current) shoot() }
    canvas.addEventListener('pointerdown', onPointer)
    let verticalVelocity = 0
    let grounded = true
    let walkCycle = 0
    const groundY = 0
    const movement = scene.onBeforeRenderObservable.add(() => {
      if (pausedRef.current || !playerReady || !player) return
      const dt = Math.min(engine.getDeltaTime() / 1000, 0.05)
      const forward = camera.getForwardRay().direction.clone()
      forward.y = 0
      if (forward.lengthSquared() > 0) forward.normalize()
      const right = Vector3.Cross(forward, Vector3.Up()).normalize()
      const move = Vector3.Zero()
      const touchKeys = touchKeysRef.current
      if (keys.has('w') || touchKeys.has('w')) move.addInPlace(forward)
      if (keys.has('s') || touchKeys.has('s')) move.subtractInPlace(forward)
      if (keys.has('d') || touchKeys.has('d')) move.addInPlace(right)
      if (keys.has('a') || touchKeys.has('a')) move.subtractInPlace(right)

      const moving = move.lengthSquared() > 0
      const sprinting = moving && (keys.has('shift') || keys.has('ShiftLeft') || keys.has('ShiftRight') || touchKeys.has('shift'))
      if (moving) {
        move.normalize().scaleInPlace((sprinting ? 7.2 : 4.3) * dt)
        player.position.addInPlace(move)
        player.position.x = Math.max(-15, Math.min(15, player.position.x))
        player.position.z = Math.max(-15, Math.min(15, player.position.z))
        player.rotation.y = Math.atan2(move.x, move.z)
        walkCycle += dt * (sprinting ? 13 : 8)
        animatePlayerCharacter(player, walkCycle, true, sprinting, !grounded)
      } else {
        animatePlayerCharacter(player, walkCycle, false, false, !grounded)
      }

      if ((keys.has(' ') || touchKeys.has(' ')) && grounded) {
        verticalVelocity = 7
        grounded = false
      }
      if (!grounded) {
        verticalVelocity -= 18 * dt
        player.position.y += verticalVelocity * dt
        if (player.position.y <= groundY) {
          player.position.y = groundY
          verticalVelocity = 0
          grounded = true
        }
      }

      const desiredTarget = player.position.add(new Vector3(0, 1.0, 0))
      camera.target.copyFrom(Vector3.Lerp(camera.target, desiredTarget, Math.min(1, dt * 8)))
    })
    engine.runRenderLoop(() => scene.render())
    const resize = () => engine.resize()
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clearKeys)
      touchKeysRef.current.clear()
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current)
      shootRef.current = null
      playerRef.current = null
      canvas.removeEventListener('pointerdown', onPointer)
      scene.onBeforeRenderObservable.remove(movement)
      scene.dispose(); engine.dispose()
    }
  }, [])

  const reload = useCallback(() => {
    if (reloadingRef.current || ammoRef.current >= 30 || reserveAmmoRef.current <= 0) return
    reloadingRef.current = true
    setReloading(true)
    setNotice('রিলোড হচ্ছে...')
    setPlayerAction(playerRef.current, 'reload')
    reloadTimerRef.current = setTimeout(() => {
      const needed = 30 - ammoRef.current
      const loaded = Math.min(needed, reserveAmmoRef.current)
      ammoRef.current += loaded
      reserveAmmoRef.current -= loaded
      setAmmo(ammoRef.current)
      setReserveAmmo(reserveAmmoRef.current)
      reloadingRef.current = false
      setReloading(false)
      setNotice('রিলোড সম্পন্ন!')
    }, 1400)
  }, [])
  const pressTouch = key => event => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    touchKeysRef.current.add(key)
  }
  const releaseTouch = key => event => {
    event.preventDefault()
    touchKeysRef.current.delete(key)
  }
  const fireTouch = event => {
    event.preventDefault()
    shootRef.current?.()
  }
  return <main className="arena-screen">
    <canvas ref={canvasRef} className="game-canvas" />
    <header className="arena-top"><button className="icon-btn" onClick={onExit}><ArrowLeft size={19}/></button><div><span className="eyebrow">ONTORS TRAINING GROUNDS</span><strong>প্রশিক্ষণ দ্বীপ</strong></div><div className="arena-top-right"><span className="live-dot"/> OFFLINE SESSION <button className="icon-btn" onClick={() => setPaused(p => !p)}><Settings size={18}/></button></div></header>
    <div className="crosshair"><Crosshair size={25}/></div>
    <div className="arena-stats"><div className="stat-chip"><Shield size={17}/><span>স্বাস্থ্য</span><b>{health}%</b><div className="health-track"><i style={{width:health+'%'}}/></div></div><div className="stat-chip"><Trophy size={17}/><span>হিট</span><b>{kills}/8</b></div></div>
    <div className="arena-bottom"><div className="weapon-card"><div className="weapon-icon">⌁</div><div><small>ASSAULT RIFLE</small><strong>{ammo}<em> / 30</em></strong></div><button onClick={reload}><RotateCcw size={15}/> {reloading ? 'রিলোড...' : 'রিলোড'}</button></div><div className="controls-hint"><span className="control-group"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>চলাফেরা</span></span><span className="control-separator">•</span><span className="control-group"><kbd>SHIFT</kbd><span>দৌড়</span></span><span className="control-separator">•</span><span className="control-group"><kbd>SPACE</kbd><span>লাফ</span></span><span className="control-separator">•</span><span className="control-group"><span>মাউস ক্লিক: গুলি</span></span></div></div>
    <div className="mobile-controls" aria-label="Touch game controls">
      <div className="touch-dpad">
        <button className="touch-key touch-up" aria-label="Move forward" onPointerDown={pressTouch('w')} onPointerUp={releaseTouch('w')} onPointerCancel={releaseTouch('w')} onLostPointerCapture={releaseTouch('w')}>▲</button>
        <button className="touch-key touch-left" aria-label="Move left" onPointerDown={pressTouch('a')} onPointerUp={releaseTouch('a')} onPointerCancel={releaseTouch('a')} onLostPointerCapture={releaseTouch('a')}>◀</button>
        <button className="touch-key touch-down" aria-label="Move backward" onPointerDown={pressTouch('s')} onPointerUp={releaseTouch('s')} onPointerCancel={releaseTouch('s')} onLostPointerCapture={releaseTouch('s')}>▼</button>
        <button className="touch-key touch-right" aria-label="Move right" onPointerDown={pressTouch('d')} onPointerUp={releaseTouch('d')} onPointerCancel={releaseTouch('d')} onLostPointerCapture={releaseTouch('d')}>▶</button>
      </div>
      <div className="touch-actions">
        <button className="touch-action sprint-touch" onPointerDown={pressTouch('shift')} onPointerUp={releaseTouch('shift')} onPointerCancel={releaseTouch('shift')} onLostPointerCapture={releaseTouch('shift')}>দৌড়</button>
        <button className="touch-action jump-touch" onPointerDown={pressTouch(' ')} onPointerUp={releaseTouch(' ')} onPointerCancel={releaseTouch(' ')} onLostPointerCapture={releaseTouch(' ')}>লাফ</button>
        <button className="touch-action fire-touch" onPointerDown={fireTouch}>FIRE</button>
      </div>
    </div>
    <div className="arena-notice">{notice}</div>
    {paused && <div className="pause-overlay"><div className="pause-card"><span className="eyebrow">SESSION PAUSED</span><h2>খেলা বিরতিতে</h2><p>প্রস্তুত হলে আবার শুরু করুন।</p><button className="primary-btn" onClick={() => setPaused(false)}><Play size={16} fill="currentColor"/> আবার শুরু</button><button className="text-btn" onClick={onExit}>লবিতে ফিরে যান</button></div></div>}
  </main>
}

function App() {
  const [playing, setPlaying] = useState(false)
  const [selectedMode, setSelectedMode] = useState('training')
  if (playing) return <TrainingArena onExit={() => setPlaying(false)} />
  return <main className="lobby">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <nav className="topbar"><a className="brand" href="#"><span className="brand-mark"><Crosshair size={22}/></span><span>ONTORS<span className="brand-light"> BATTLE ROYALE</span><small>EARLY ACCESS • BUILD 0.1.0</small></span></a><div className="nav-links"><a className="active" href="#home">হোম</a><a href="#modes">গেম মোড</a><a href="#about">সম্পর্কে</a></div><div className="nav-actions"><span className="status-pill"><i/> SYSTEM ONLINE</span><button className="icon-btn" aria-label="Settings"><Settings size={18}/></button></div></nav>
    <section className="hero-layout" id="home"><div className="hero-copy"><div className="season-label"><span/> THE ISLAND IS WAITING</div><h1>DROP IN.<br/><span>SURVIVE.</span><br/>DOMINATE.</h1><p className="hero-description">নিজের দক্ষতা তৈরি করো। যুদ্ধক্ষেত্রের জন্য প্রস্তুত হও।<br/>তোমার Battle Royale যাত্রা শুরু হোক এখান থেকেই।</p><div className="hero-buttons"><button className="primary-btn" onClick={() => setPlaying(true)}><Play size={18} fill="currentColor"/> এখনই খেলো <span>→</span></button><button className="secondary-btn" onClick={() => document.getElementById('modes')?.scrollIntoView({behavior:'smooth'})}>গেম মোড দেখো</button></div><div className="hero-meta"><div><strong>01</strong><span>PLAYABLE MODE</span></div><div><strong>∞</strong><span>TRAIN & IMPROVE</span></div><div><strong>FREE</strong><span>NO DOWNLOAD</span></div></div></div>
      <div className="hero-visual"><div className="visual-glow"/><div className="island-art"><div className="sun-disc"/><div className="mountain mountain-back"/><div className="mountain mountain-front"/><div className="island-platform"><div className="platform-top"/><div className="platform-side"/></div><div className="pine pine-a"/><div className="pine pine-b"/><div className="pine pine-c"/><div className="drop-crate"><span>SUPPLY</span><b>▦</b></div><div className="visual-crosshair"><Crosshair size={34}/></div></div><div className="visual-caption"><span>MAP 01 / THE WILDS</span><b>TRAINING ISLAND</b></div><div className="vertical-index">01 — 04</div></div>
    </section>
    <section className="mode-section" id="modes"><div className="section-heading"><div><span className="eyebrow">CHOOSE YOUR EXPERIENCE</span><h2>যুদ্ধের প্রস্তুতি নাও</h2></div><span className="section-count">GAME MODES / 01</span></div><div className="mode-grid"><button className={'mode-card featured '+(selectedMode==='training'?'chosen':'')} onClick={() => setSelectedMode('training')}><div className="mode-number">01 / AVAILABLE NOW</div><div className="mode-symbol"><Target size={27}/></div><div className="mode-info"><h3>Training Grounds</h3><p>নড়াচড়া, লক্ষ্যভেদ ও শুটিং অনুশীলন করো।</p><span className="mode-tag"><i/> PLAYABLE</span></div><span className="mode-arrow">↗</span></button><div className="mode-card locked"><div className="mode-number">02 / COMING SOON</div><div className="mode-symbol"><Users size={27}/></div><div className="mode-info"><h3>Battle Royale</h3><p>শেষ পর্যন্ত টিকে থাকো, হও বিজয়ী।</p><span className="mode-tag muted">IN DEVELOPMENT</span></div><span className="lock-mark">⌑</span></div><div className="mode-card locked"><div className="mode-number">03 / COMING SOON</div><div className="mode-symbol"><Zap size={27}/></div><div className="mode-info"><h3>Squad Clash</h3><p>বন্ধুদের সঙ্গে দল বেঁধে লড়াই।</p><span className="mode-tag muted">PLANNED</span></div><span className="lock-mark">⌑</span></div></div></section>
    <footer className="footer" id="about"><div className="footer-brand">ONTORS <span>BATTLE ROYALE</span></div><p>একটি স্বাধীন browser-based game project.</p><div>© 2026 ONTORS • BUILT FOR THE WEB</div></footer>
  </main>
}

export default App
