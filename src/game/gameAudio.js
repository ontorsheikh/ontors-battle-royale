const NOTES = {
  victory: [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5],
  sad: [392, 349.23, 329.63, 261.63, 220, 196],
}

// CC0 rifle shot SFX; browser playback is cached by the browser after first use.
// Real firearm recordings (CC0) from The Free Firearm Sound Library.
const PLAYER_RIFLE_URL = 'https://raw.githubusercontent.com/euuuuuuan/fatal-funnel-public/main/apps/game/public/sfx/rifle_556.mp3'
const ENEMY_RIFLE_URL = 'https://raw.githubusercontent.com/euuuuuuan/fatal-funnel-public/main/apps/game/public/sfx/rifle_762.mp3'

// Real recorded shoe-on-ground footsteps (CC0), four alternating takes.
const FOOTSTEP_URLS = [0, 1, 2, 3].map(index =>
  `https://raw.githubusercontent.com/yegors/hard-lines/main/public/audio/step-hard-${index}.wav`,
)
const FEMALE_VOICE_NAMES = /female|aria|jenny|zira|samantha|victoria|karen|susan|sara|google us english/i

export function createGameAudio() {
  let context = null
  let master = null
  let compressor = null
  let outcomePlayed = false
  let disposed = false
  let playerRifle = null
  let enemyRifle = null
  let footsteps = []
  let victoryMusic = null
  let jetNoiseSource = null
  let jetNoiseGain = null
  let jetFilter = null
  let jetWhine = null
  let jetWhineGain = null
  let jetRumble = null
  let jetRumbleGain = null
  let carEngine = null
  let carEngineGain = null
  let danceBeatTimer = null
  let danceStopTimer = null

  const ensureAudio = () => {
    if (disposed) return null
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return null
      context = new Audio()
      compressor = context.createDynamicsCompressor()
      compressor.threshold.value = -18
      compressor.knee.value = 18
      compressor.ratio.value = 8
      compressor.attack.value = 0.004
      compressor.release.value = 0.22
      master = context.createGain()
      master.gain.value = 0.92
      master.connect(compressor)
      compressor.connect(context.destination)
    }
    if (context.state === 'suspended') context.resume().catch(() => {})
    return context
  }

  const unlock = () => {
    ensureAudio()
    if (!playerRifle) {
      playerRifle = new window.Audio(PLAYER_RIFLE_URL)
      playerRifle.preload = 'auto'
      playerRifle.volume = 0.88
      playerRifle.load()
    }
    if (!enemyRifle) {
      enemyRifle = new window.Audio(ENEMY_RIFLE_URL)
      enemyRifle.preload = 'auto'
      enemyRifle.volume = 0.7
      enemyRifle.load()
    }
    if (footsteps.length === 0) {
      footsteps = FOOTSTEP_URLS.map(url => {
        const audio = new window.Audio(url)
        audio.preload = 'auto'
        audio.volume = 0.48
        audio.load()
        return audio
      })
    }
  }

  const tone = (frequency, start, duration, volume, type = 'sine') => {
    const ctx = ensureAudio()
    if (!ctx || !master) return
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    oscillator.connect(gain)
    gain.connect(master)
    oscillator.start(start)
    oscillator.stop(start + duration + 0.03)
  }

  const speakFemale = text => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const message = new SpeechSynthesisUtterance(text)
    const voices = window.speechSynthesis.getVoices()
    const englishVoices = voices.filter(voice => /^en(-|_)/i.test(voice.lang))
    const femaleVoice = englishVoices.find(voice => FEMALE_VOICE_NAMES.test(voice.name))
      || voices.find(voice => FEMALE_VOICE_NAMES.test(voice.name))
    if (femaleVoice) message.voice = femaleVoice
    message.lang = femaleVoice?.lang || 'en-US'
    message.rate = 0.94
    message.pitch = 1.18
    message.volume = 1
    window.speechSynthesis.speak(message)
  }

  // Procedural twin-turbofan ambience: layered filtered broadband turbine noise
  // and a soft low-frequency engine tone. No large audio asset or extra download.
  const updateJetEngine = (speed = 0, airborne = false) => {
    const ctx = ensureAudio()
    if (!ctx || !master) return
    if (!jetNoiseSource) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * 0.72
      jetNoiseSource = ctx.createBufferSource()
      jetNoiseSource.buffer = buffer
      jetNoiseSource.loop = true
      jetFilter = ctx.createBiquadFilter()
      jetFilter.type = 'lowpass'
      jetFilter.frequency.value = 520
      jetNoiseGain = ctx.createGain()
      jetNoiseGain.gain.value = 0.0001
      jetNoiseSource.connect(jetFilter)
      jetFilter.connect(jetNoiseGain)
      jetNoiseGain.connect(master)
      jetNoiseSource.start()

      jetWhine = ctx.createOscillator()
      jetWhine.type = 'sawtooth'
      jetWhine.frequency.value = 78
      jetWhineGain = ctx.createGain()
      jetWhineGain.gain.value = 0.0001
      jetWhine.connect(jetWhineGain)
      jetWhineGain.connect(master)
      jetWhine.start()

      // Deep airframe/turbofan rumble adds body beneath the turbine whine.
      jetRumble = ctx.createOscillator()
      jetRumble.type = 'sine'
      jetRumble.frequency.value = 48
      jetRumbleGain = ctx.createGain()
      jetRumbleGain.gain.value = 0.0001
      jetRumble.connect(jetRumbleGain)
      jetRumbleGain.connect(master)
      jetRumble.start()
    }
    const load = Math.max(0, Math.min(1, speed / 38))
    const now = ctx.currentTime
    jetNoiseGain.gain.setTargetAtTime(0.055 + load * 0.19 + (airborne ? 0.035 : 0), now, 0.28)
    jetFilter.frequency.setTargetAtTime(360 + load * 1050 + (airborne ? 260 : 0), now, 0.3)
    jetWhine.frequency.setTargetAtTime(68 + load * 105 + (airborne ? 24 : 0), now, 0.25)
    jetWhineGain.gain.setTargetAtTime(0.009 + load * 0.038 + (airborne ? 0.008 : 0), now, 0.3)
    jetRumble.frequency.setTargetAtTime(42 + load * 28, now, 0.35)
    jetRumbleGain.gain.setTargetAtTime(0.008 + load * 0.022, now, 0.35)
  }

  // Short, procedural runway touchdown: tire contact hiss plus a muted airframe thump.
  const playJetLanding = () => {
    const ctx = ensureAudio()
    if (!ctx || !master) return
    const now = ctx.currentTime
    const length = Math.floor(ctx.sampleRate * 0.72)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      const fade = Math.pow(1 - i / length, 1.7)
      data[i] = (Math.random() * 2 - 1) * fade
    }
    const contact = ctx.createBufferSource()
    contact.buffer = buffer
    const tireFilter = ctx.createBiquadFilter()
    tireFilter.type = 'bandpass'
    tireFilter.frequency.value = 1250
    tireFilter.Q.value = 0.65
    const tireGain = ctx.createGain()
    tireGain.gain.setValueAtTime(0.0001, now)
    tireGain.gain.linearRampToValueAtTime(0.12, now + 0.055)
    tireGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72)
    contact.connect(tireFilter)
    tireFilter.connect(tireGain)
    tireGain.connect(master)
    contact.start(now)
    contact.stop(now + 0.74)
    tone(58, now, 0.34, 0.13, 'sine')
    tone(92, now + 0.035, 0.2, 0.045, 'triangle')
  }

  const stopJetEngine = () => {
    if (!context) return
    const now = context.currentTime
    for (const gain of [jetNoiseGain, jetWhineGain]) {
      if (gain) gain.gain.setTargetAtTime(0.0001, now, 0.12)
    }
    const source = jetNoiseSource
    const oscillator = jetWhine
    const rumble = jetRumble
    jetNoiseSource = null
    jetNoiseGain = null
    jetFilter = null
    jetWhine = null
    jetWhineGain = null
    jetRumble = null
    jetRumbleGain = null
    try { source?.stop(now + 0.55) } catch {}
    try { oscillator?.stop(now + 0.55) } catch {}
    try { rumble?.stop(now + 0.55) } catch {}
  }

  const updateCarEngine = speed => {
    const ctx = ensureAudio()
    if (!ctx || !master) return
    if (!carEngine) {
      carEngine = ctx.createOscillator()
      carEngine.type = 'sawtooth'
      carEngine.frequency.value = 62
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 210
      carEngineGain = ctx.createGain()
      carEngineGain.gain.value = 0.0001
      carEngine.connect(filter)
      filter.connect(carEngineGain)
      carEngineGain.connect(master)
      carEngine.start()
    }
    const now = ctx.currentTime
    carEngine.frequency.setTargetAtTime(58 + Math.min(speed, 22) * 7, now, 0.12)
    carEngineGain.gain.setTargetAtTime(speed > 0 ? 0.035 + Math.min(speed, 22) * 0.003 : 0.0001, now, 0.16)
  }

  const stopCarEngine = () => {
    if (!context || !carEngine) return
    const oscillator = carEngine
    if (carEngineGain) carEngineGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.08)
    carEngine = null
    carEngineGain = null
    try { oscillator.stop(context.currentTime + 0.3) } catch {}
  }

  const playCarHorn = () => {
    const ctx = ensureAudio()
    if (!ctx) return
    const now = ctx.currentTime
    tone(392, now, 0.42, 0.22, 'square')
    tone(494, now + 0.015, 0.42, 0.2, 'square')
  }

  const playShot = () => {
    if (disposed) return
    if (!playerRifle) unlock()
    if (!playerRifle) return
    // Player and enemy weapons deliberately use different real recordings.
    const shot = playerRifle.cloneNode()
    shot.volume = 0.9
    shot.play().catch(() => {})
  }

  const playEnemyShot = distance => {
    if (disposed) return
    if (!enemyRifle) unlock()
    if (!enemyRifle) return
    const shot = enemyRifle.cloneNode()
    // Enemy fire gets quieter with distance, making its direction easier to hear.
    shot.volume = Math.max(0.12, 0.72 * (1 - Math.min(distance, 95) / 110))
    shot.play().catch(() => {})
  }

  let footstepIndex = 0
  const playFootstep = crouched => {
    if (disposed) return
    if (footsteps.length === 0) unlock()
    if (footsteps.length === 0) return
    const source = footsteps[footstepIndex % footsteps.length]
    footstepIndex += 1
    const step = source.cloneNode()
    step.playbackRate = crouched ? 0.82 : 1
    step.volume = crouched ? 0.3 : 0.48
    step.play().catch(() => {})
  }

  const playElimination = () => {
    const ctx = ensureAudio()
    if (!ctx) return
    const now = ctx.currentTime
    ;[659.25, 783.99, 987.77, 1318.5].forEach((frequency, index) => {
      tone(frequency, now + index * 0.105, 0.42, 0.32, 'triangle')
    })
    speakFemale('eliminated!')
  }

  const playOutcome = result => {
    if (outcomePlayed) return
    outcomePlayed = true
    const ctx = ensureAudio()
    if (!ctx) return
    const notes = result === 'won' ? NOTES.victory : NOTES.sad
    const now = ctx.currentTime + 0.12
    notes.forEach((frequency, index) => {
      tone(frequency, now + index * (result === 'won' ? 0.23 : 0.34),
        result === 'won' ? 0.42 : 0.62, result === 'won' ? 0.34 : 0.25,
        result === 'won' ? 'triangle' : 'sine')
    })
    speakFemale(result === 'won'
      ? 'Congratulations soldiers! You are the winner!'
      : 'Better luck next time.')
  }

  // Original, lightweight 30-second victory dance beat generated with Web Audio.
  // No external music download or copyrighted track is required.
  const stopVictoryDanceMusic = () => {
    if (danceBeatTimer) clearInterval(danceBeatTimer)
    if (danceStopTimer) clearTimeout(danceStopTimer)
    danceBeatTimer = null
    danceStopTimer = null
  }

  const playVictoryDanceMusic = () => {
    stopVictoryDanceMusic()
    const ctx = ensureAudio()
    if (!ctx || !master) return
    const startedAt = Date.now()
    const bpm = 120
    const stepMs = 60000 / bpm / 2
    let step = 0
    let noiseBuffer = null
    const makeNoise = () => {
      if (noiseBuffer) return noiseBuffer
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.22), ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
      return noiseBuffer
    }
    const hit = (frequency, duration, volume, type = 'sine', endFrequency = frequency) => {
      const now = ctx.currentTime + 0.012
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(frequency, now)
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration)
      gain.gain.setValueAtTime(Math.max(0.0001, volume), now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      oscillator.connect(gain)
      gain.connect(master)
      oscillator.start(now)
      oscillator.stop(now + duration + 0.02)
    }
    const noiseHit = (duration, volume, cutoff, delay = 0) => {
      const now = ctx.currentTime + 0.012 + delay
      const source = ctx.createBufferSource()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      source.buffer = makeNoise()
      filter.type = 'highpass'
      filter.frequency.value = cutoff
      gain.gain.setValueAtTime(volume, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      source.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      source.start(now)
      source.stop(now + duration + 0.02)
    }
    const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42]
    const melody = [392, 493.88, 587.33, 493.88, 440, 523.25, 659.25, 587.33]
    const playStep = () => {
      const beat = step % 8
      // Punchy four-on-the-floor club groove with a warm bass line.
      if (beat % 2 === 0) {
        hit(145, 0.19, 0.92, 'sine', 43)
        hit(58, 0.22, 0.52, 'triangle', 38)
      }
      if (beat === 2 || beat === 6) {
        noiseHit(0.16, 0.48, 900, 0.012)
        hit(185, 0.11, 0.22, 'triangle', 120)
      }
      if (beat % 2 === 1) noiseHit(0.045, 0.17, 6200)
      if (beat === 0 || beat === 4) {
        hit(bassNotes[(Math.floor(step / 8) + (beat === 4 ? 1 : 0)) % bassNotes.length], 0.34, 0.36, 'sawtooth')
      }
      if (beat === 1 || beat === 3 || beat === 5 || beat === 7) {
        hit(melody[(Math.floor(step / 2) + beat) % melody.length], 0.14, 0.12, 'square')
      }
      step += 1
    }
    playStep()
    danceBeatTimer = setInterval(() => {
      if (Date.now() - startedAt >= 30000) {
        stopVictoryDanceMusic()
        return
      }
      playStep()
    }, stepMs)
    danceStopTimer = setTimeout(stopVictoryDanceMusic, 30000)
  }

  const playVictoryMusic = () => {
    if (disposed) return
    if (!victoryMusic) {
      // Original CC0 fanfare composition by Spring Spring, hosted by OpenGameArt.
      victoryMusic = new window.Audio('https://opengameart.org/sites/default/files/fanfare_0.ogg')
      victoryMusic.preload = 'auto'
      victoryMusic.volume = 0.82
    }
    try { victoryMusic.currentTime = 0 } catch {}
    victoryMusic.play().catch(error => {
      console.warn('Victory music could not start; browser audio may still be locked:', error)
    })
  }

  const dispose = () => {
    disposed = true
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    stopJetEngine()
    stopCarEngine()
    stopVictoryDanceMusic()
    for (const audio of [playerRifle, enemyRifle, victoryMusic, ...footsteps]) {
      if (!audio) continue
      audio.pause()
      audio.src = ''
    }
    playerRifle = null
    enemyRifle = null
    footsteps = []
    victoryMusic = null
    if (context && context.state !== 'closed') context.close().catch(() => {})
    context = null
    master = null
    compressor = null
  }

  return { unlock, playShot, playEnemyShot, playFootstep, playElimination, playOutcome, playVictoryMusic, playVictoryDanceMusic, stopVictoryDanceMusic, updateJetEngine, playJetLanding, stopJetEngine, updateCarEngine, stopCarEngine, playCarHorn, dispose }
}
