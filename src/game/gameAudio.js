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

  // Original 30-second EDM / DJ club drop composed with Web Audio.
  // Four-on-the-floor kick, claps, shuffled hats, pumping bass, chord stabs,
  // a bright lead hook and a short build/drop. No copyrighted song is used.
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

    const startedAt = ctx.currentTime + 0.035
    const bpm = 128
    const beat = 60 / bpm
    const sixteenth = beat / 4
    const duration = 30
    let step = 0
    let stopped = false
    const musicBus = ctx.createGain()
    musicBus.gain.value = 0.82
    const musicComp = ctx.createDynamicsCompressor()
    musicComp.threshold.value = -16
    musicComp.knee.value = 12
    musicComp.ratio.value = 5
    musicComp.attack.value = 0.003
    musicComp.release.value = 0.16
    musicBus.connect(musicComp)
    musicComp.connect(master)

    const delay = ctx.createDelay(0.35)
    delay.delayTime.value = beat * 0.75
    const feedback = ctx.createGain()
    feedback.gain.value = 0.16
    const delayWet = ctx.createGain()
    delayWet.gain.value = 0.13
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(delayWet)
    delayWet.connect(musicBus)

    const noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate)
    const noiseData = noiseBuffer.getChannelData(0)
    for (let i = 0; i < noiseData.length; i += 1) noiseData[i] = Math.random() * 2 - 1

    const envelope = (gain, time, peak, attack, release) => {
      gain.gain.cancelScheduledValues(time)
      gain.gain.setValueAtTime(0.0001, time)
      gain.gain.linearRampToValueAtTime(peak, time + attack)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + release)
    }
    const kick = time => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(155, time)
      osc.frequency.exponentialRampToValueAtTime(43, time + 0.19)
      envelope(gain, time, 0.95, 0.004, 0.25)
      osc.connect(gain); gain.connect(musicBus)
      osc.start(time); osc.stop(time + 0.29)
    }
    const noise = (time, peak, length, cutoff, resonance = 0.7) => {
      const src = ctx.createBufferSource()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      src.buffer = noiseBuffer
      filter.type = 'highpass'
      filter.frequency.value = cutoff
      filter.Q.value = resonance
      envelope(gain, time, peak, 0.002, length)
      src.connect(filter); filter.connect(gain); gain.connect(musicBus)
      src.start(time); src.stop(time + length + 0.025)
    }
    const bass = (time, frequency, length, peak = 0.34) => {
      const osc = ctx.createOscillator()
      const sub = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(frequency, time)
      sub.type = 'sine'
      sub.frequency.setValueAtTime(frequency / 2, time)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(520, time)
      filter.frequency.exponentialRampToValueAtTime(180, time + length)
      envelope(gain, time, peak, 0.012, length)
      osc.connect(filter); sub.connect(filter); filter.connect(gain); gain.connect(musicBus)
      osc.start(time); sub.start(time)
      osc.stop(time + length + 0.03); sub.stop(time + length + 0.03)
    }
    const chord = (time, notes, length, peak = 0.105) => {
      for (const frequency of notes) {
        const osc = ctx.createOscillator()
        const voiceGain = ctx.createGain()
        const filter = ctx.createBiquadFilter()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(frequency, time)
        osc.detune.setValueAtTime(-7, time)
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(2600, time)
        filter.frequency.exponentialRampToValueAtTime(850, time + length)
        envelope(voiceGain, time, peak, 0.012, length)
        osc.connect(filter); filter.connect(voiceGain); voiceGain.connect(musicBus)
        voiceGain.connect(delay)
        osc.start(time); osc.stop(time + length + 0.035)
      }
    }
    const lead = (time, frequency, length, peak = 0.11) => {
      const osc = ctx.createOscillator()
      const voiceGain = ctx.createGain()
      const filter = ctx.createBiquadFilter()
      osc.type = 'square'
      osc.frequency.setValueAtTime(frequency, time)
      filter.type = 'lowpass'
      filter.frequency.value = 3200
      envelope(voiceGain, time, peak, 0.006, length)
      osc.connect(filter); filter.connect(voiceGain); voiceGain.connect(musicBus)
      voiceGain.connect(delay)
      osc.start(time); osc.stop(time + length + 0.025)
    }

    const roots = [55, 55, 65.41, 73.42] // A, A, C, D
    const hooks = [
      [440, 523.25, 659.25, 523.25, 392, 440, 523.25, 659.25],
      [523.25, 659.25, 783.99, 659.25, 493.88, 523.25, 659.25, 783.99],
      [587.33, 698.46, 880, 698.46, 440, 523.25, 659.25, 698.46],
      [659.25, 783.99, 987.77, 783.99, 523.25, 659.25, 783.99, 987.77],
    ]
    const chords = [
      [220, 261.63, 329.63],
      [261.63, 329.63, 392],
      [293.66, 349.23, 440],
      [329.63, 392, 493.88],
    ]

    const scheduleStep = () => {
      if (stopped) return
      const time = startedAt + step * sixteenth
      const barStep = step % 16
      const bar = Math.floor(step / 16)
      const elapsed = time - startedAt
      if (elapsed >= duration) {
        stopped = true
        stopVictoryDanceMusic()
        const now = ctx.currentTime
        musicBus.gain.setTargetAtTime(0.0001, now, 0.08)
        setTimeout(() => {
          try { musicBus.disconnect(); musicComp.disconnect(); delay.disconnect(); feedback.disconnect(); delayWet.disconnect() } catch {}
        }, 650)
        return
      }

      // Four-on-the-floor kick and side-chain-style bass duck on every beat.
      if (barStep % 4 === 0) {
        kick(time)
        const duck = 0.56
        musicBus.gain.cancelScheduledValues(time)
        musicBus.gain.setValueAtTime(duck, time)
        musicBus.gain.linearRampToValueAtTime(0.82, time + beat * 0.32)
      }
      // Classic club clap on beats 2 and 4, with a layered snap.
      if (barStep === 4 || barStep === 12) {
        noise(time, 0.36, 0.13, 1050, 0.9)
        noise(time + 0.008, 0.22, 0.075, 3800, 0.7)
      }
      // Closed hats on eighths, open hat on the off-beat; slight velocity variation.
      if (barStep % 2 === 1) noise(time, barStep % 4 === 3 ? 0.13 : 0.085, 0.035, 6800)
      if (barStep === 6 || barStep === 14) noise(time, 0.17, 0.11, 5200)
      // Syncopated bass groove.
      if ([0, 3, 8, 11].includes(barStep)) {
        const note = roots[bar % roots.length]
        bass(time, note * (barStep === 3 || barStep === 11 ? 1.5 : 1), 0.18, 0.27)
      }
      // Chord stabs and a memorable bright hook enter after the short build.
      if (bar >= 2 && (barStep === 0 || barStep === 6 || barStep === 10)) {
        chord(time, chords[bar % chords.length], 0.16, 0.085)
      }
      if (bar >= 3 && barStep % 2 === 0) {
        const phrase = hooks[Math.floor(bar / 2) % hooks.length]
        const noteIndex = (barStep / 2 + bar) % phrase.length
        lead(time, phrase[noteIndex], 0.105, 0.085)
      }
      // Build-up snare roll during the last two beats of each fourth bar.
      if (barStep >= 8 && barStep % 2 === 0 && bar % 4 === 3) {
        noise(time, 0.12 + (barStep - 8) * 0.012, 0.045, 2100)
      }
      step += 1
    }

    // Short intro, then the full club groove drops in.
    scheduleStep()
    danceBeatTimer = setInterval(scheduleStep, sixteenth * 1000)
    danceStopTimer = setTimeout(() => {
      stopped = true
      stopVictoryDanceMusic()
      const now = ctx.currentTime
      musicBus.gain.setTargetAtTime(0.0001, now, 0.12)
      setTimeout(() => {
        try { musicBus.disconnect(); musicComp.disconnect(); delay.disconnect(); feedback.disconnect(); delayWet.disconnect() } catch {}
      }, 700)
    }, duration * 1000)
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
