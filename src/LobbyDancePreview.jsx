import { useEffect, useRef, useState } from 'react'
import { ArcRotateCamera, Color3, Engine, HemisphericLight, Scene, Vector3 } from '@babylonjs/core'
import { createPlayerCharacter, setPlayerAction } from './game/playerCharacter'
import { createGameAudio } from './game/gameAudio'

export default function LobbyDancePreview() {
  const canvasRef = useRef(null)
  const playerRef = useRef(null)
  const audioRef = useRef(null)
  const timerRef = useRef(null)
  const dancingRef = useRef(true)
  const danceStartedAtRef = useRef(performance.now())
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    let engine
    let scene
    let disposed = false
    let character = null
    const audio = createGameAudio()
    audioRef.current = audio

    try {
      engine = new Engine(canvas, false, {
        preserveDrawingBuffer: false,
        stencil: false,
        adaptToDeviceRatio: false,
      })
      engine.setHardwareScalingLevel(Math.max(1.5, (window.devicePixelRatio || 1) / 1.25))
      scene = new Scene(engine)
      scene.clearColor.set(0.015, 0.055, 0.045, 0)
      const camera = new ArcRotateCamera('lobby-dance-camera', -Math.PI / 2, 1.22, 5.4, new Vector3(0, 1.55, 0), scene)
      camera.lowerRadiusLimit = 4.6
      camera.upperRadiusLimit = 6.2
      camera.wheelPrecision = 100
      camera.attachControl(canvas, true)
      camera.inputs.attached.pointers.buttons = [2]
      const light = new HemisphericLight('lobby-dance-light', new Vector3(0, 1, 0), scene)
      light.intensity = 1.05
      light.diffuse = new Color3(0.88, 0.96, 0.9)
      light.groundColor = new Color3(0.16, 0.22, 0.19)

      createPlayerCharacter(scene, Vector3.Zero(), () => {}).then(model => {
        if (disposed) {
          model.dispose(false, true)
          return
        }
        character = model
        playerRef.current = model
        model.rotation.y = Math.PI
        setPlayerAction(model, 'dance')
        danceStartedAtRef.current = performance.now()
        dancingRef.current = true
        scene.onBeforeRenderObservable.add(() => {
          if (!dancingRef.current || model.isDisposed()) return
          const elapsed = (performance.now() - danceStartedAtRef.current) / 1000
          const spinCycle = (elapsed % 5.2) / 5.2
          const spin = spinCycle * Math.PI * 2
          model.rotation.y = Math.PI + spin + Math.sin(elapsed * 3.1) * 0.16
          model.rotation.z = Math.sin(elapsed * 5.2) * 0.11
          model.rotation.x = Math.sin(elapsed * 2.6) * 0.055
          model.position.y = Math.abs(Math.sin(elapsed * 6.2)) * 0.12
        })
        setReady(true)
      }).catch(error => {
        console.error('Lobby dancer could not load:', error)
      })

      engine.runRenderLoop(() => {
        if (!disposed && scene && !scene.isDisposed) scene.render()
      })
      const resize = () => engine?.resize()
      window.addEventListener('resize', resize)
      return () => {
        disposed = true
        window.removeEventListener('resize', resize)
        if (timerRef.current) clearTimeout(timerRef.current)
        audio.dispose()
        audioRef.current = null
        playerRef.current = null
        scene?.dispose()
        engine?.dispose()
      }
    } catch (error) {
      console.error('Lobby dance preview initialization failed:', error)
      audio.dispose()
      return () => {
        disposed = true
        scene?.dispose()
        engine?.dispose()
      }
    }
  }, [])

  const startDance = () => {
    const player = playerRef.current
    const audio = audioRef.current
    if (!player || !audio) return
    if (timerRef.current) clearTimeout(timerRef.current)
    audio.unlock()
    setPlayerAction(player, 'dance')
    danceStartedAtRef.current = performance.now()
    dancingRef.current = true
    player.position.y = 0
    audio.playVictoryDanceMusic()
    setPlaying(true)
    timerRef.current = setTimeout(() => {
      dancingRef.current = false
      if (playerRef.current) {
        setPlayerAction(playerRef.current, 'idle')
        playerRef.current.rotation.set(0, Math.PI, 0)
        playerRef.current.position.y = 0
      }
      audioRef.current?.stopVictoryDanceMusic()
      setPlaying(false)
    }, 30000)
  }

  return <div className="lobby-dance-preview">
    <canvas ref={canvasRef} className="lobby-dance-canvas" aria-label="ONTORS character dance preview" />
    <div className="lobby-dance-caption">
      <span>{ready ? 'ONTORS VICTORY DANCE' : 'LOADING CHARACTER...'}</span>
      <button type="button" onClick={startDance} disabled={!ready}>
        {playing ? 'REPLAY DANCE' : '▶ PLAY DANCE + MUSIC'}
      </button>
    </div>
  </div>
}
