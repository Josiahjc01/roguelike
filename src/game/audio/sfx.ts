import juice from '../data/juice.json'
import type { EventBus } from '../events/bus'
import type { GameEventMap } from '../events/types'
import { mulberry32 } from '../sim/rng'

export type SfxId =
  | 'tapHit'
  | 'autoTap'
  | 'lightning'
  | 'crit'
  | 'miss'
  | 'kill'
  | 'coin'
  | 'castleHit'
  | 'purchase'
  | 'denied'
  | 'waveClear'
  | 'uiClick'
  | 'achievement'
  | 'relic'
  | 'tavernWin'
  | 'tavernLose'
  | 'tick'
  | 'warHorn'
  | 'revive'
  | 'towerShot'
  | 'diceRoll'
  | 'diceClack'
  | 'diceSettle'
  | 'diceBet'

type WaveKind = 'square' | 'saw' | 'sine' | 'noise'

type SfxPreset = {
  wave: WaveKind
  freq: number
  freqEnd: number
  duration: number
  volume: number
}

export const SFX: Record<SfxId, SfxPreset> = {
  tapHit: { wave: 'square', freq: 620, freqEnd: 240, duration: 0.06, volume: 0.28 },
  autoTap: { wave: 'sine', freq: 440, freqEnd: 210, duration: 0.04, volume: 0.12 },
  lightning: { wave: 'saw', freq: 520, freqEnd: 180, duration: 0.08, volume: 0.16 },
  crit: { wave: 'square', freq: 880, freqEnd: 360, duration: 0.11, volume: 0.4 },
  miss: { wave: 'noise', freq: 200, freqEnd: 70, duration: 0.07, volume: 0.18 },
  kill: { wave: 'saw', freq: 480, freqEnd: 110, duration: 0.14, volume: 0.32 },
  coin: { wave: 'sine', freq: 740, freqEnd: 1180, duration: 0.1, volume: 0.26 },
  castleHit: { wave: 'saw', freq: 130, freqEnd: 48, duration: 0.18, volume: 0.4 },
  purchase: { wave: 'sine', freq: 523, freqEnd: 784, duration: 0.13, volume: 0.28 },
  denied: { wave: 'saw', freq: 190, freqEnd: 130, duration: 0.09, volume: 0.22 },
  waveClear: { wave: 'square', freq: 392, freqEnd: 784, duration: 0.2, volume: 0.28 },
  uiClick: { wave: 'square', freq: 960, freqEnd: 640, duration: 0.035, volume: 0.16 },
  achievement: { wave: 'sine', freq: 659, freqEnd: 1318, duration: 0.24, volume: 0.3 },
  relic: { wave: 'sine', freq: 587, freqEnd: 1174, duration: 0.22, volume: 0.3 },
  tavernWin: { wave: 'sine', freq: 523, freqEnd: 1046, duration: 0.2, volume: 0.28 },
  tavernLose: { wave: 'saw', freq: 280, freqEnd: 110, duration: 0.26, volume: 0.28 },
  tick: { wave: 'sine', freq: 880, freqEnd: 920, duration: 0.025, volume: 0.12 },
  warHorn: { wave: 'saw', freq: 160, freqEnd: 55, duration: 0.42, volume: 0.45 },
  revive: { wave: 'sine', freq: 392, freqEnd: 784, duration: 0.28, volume: 0.34 },
  towerShot: { wave: 'square', freq: 510, freqEnd: 280, duration: 0.05, volume: 0.1 },
  // Short gambling one-shots (not BGM) — dice rattle, felt hits, chip place.
  diceRoll: { wave: 'noise', freq: 420, freqEnd: 180, duration: 0.12, volume: 0.22 },
  diceClack: { wave: 'square', freq: 280, freqEnd: 90, duration: 0.045, volume: 0.26 },
  diceSettle: { wave: 'saw', freq: 160, freqEnd: 55, duration: 0.08, volume: 0.2 },
  diceBet: { wave: 'sine', freq: 880, freqEnd: 1320, duration: 0.06, volume: 0.2 },
}

export function pitchJitter(rng: () => number): number {
  return 0.94 + rng() * 0.12
}

export function renderSfx(
  preset: SfxPreset,
  rate: number,
  sampleRate: number,
  rng: () => number,
): Float32Array {
  const length = Math.max(1, Math.floor(sampleRate * preset.duration))
  const out = new Float32Array(length)
  let phase = 0
  for (let i = 0; i < length; i++) {
    const t = length === 1 ? 1 : i / (length - 1)
    const freq = Math.max(30, (preset.freq + (preset.freqEnd - preset.freq) * t) * rate)
    phase += freq / sampleRate
    let sample = 0
    if (preset.wave === 'sine') sample = Math.sin(phase * Math.PI * 2)
    else if (preset.wave === 'square') sample = phase % 1 < 0.25 ? 1 : -1
    else if (preset.wave === 'saw') sample = (phase % 1) * 2 - 1
    else sample = rng() * 2 - 1
    const env = Math.pow(1 - t, preset.wave === 'noise' ? 2.4 : 1.5)
    out[i] = sample * preset.volume * env
  }
  return out
}

class SoundBoard {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private rng = mulberry32(1337)
  volume = 0.8

  setRng(seed: number): void {
    this.rng = mulberry32(seed || 1337)
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.master) this.master.gain.value = this.volume
  }

  unlock(): void {
    const ctx = this.context()
    if (ctx.state === 'suspended') void ctx.resume()
    this.startMusic()
  }

  // ---- Music: a tiny procedural tavern loop (square lead + triangle bass), original composition.
  private musicGain: GainNode | null = null
  private musicTimer: ReturnType<typeof setInterval> | null = null
  private musicStep = 0
  private musicNextAt = 0
  musicVolume = 0.4

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume))
    if (this.musicGain) this.musicGain.gain.value = this.musicVolume * 0.18
  }

  private startMusic(): void {
    if (this.musicTimer || typeof window === 'undefined') return
    const ctx = this.context()
    this.musicGain = ctx.createGain()
    this.musicGain.gain.value = this.musicVolume * 0.18
    this.musicGain.connect(ctx.destination)
    this.musicNextAt = ctx.currentTime + 0.1
    // A-minor-ish jig, 8th notes at 132 bpm. 0 = rest.
    const lead = [69, 72, 76, 72, 74, 72, 71, 0, 67, 71, 74, 71, 72, 71, 69, 0, 69, 72, 76, 79, 77, 76, 74, 72, 71, 74, 72, 71, 69, 0, 69, 0]
    const bass = [45, 0, 52, 0, 45, 0, 52, 0, 43, 0, 50, 0, 43, 0, 50, 0, 41, 0, 48, 0, 41, 0, 48, 0, 40, 0, 47, 0, 45, 0, 45, 0]
    const stepS = 60 / 132 / 2
    const note = (midi: number, at: number, type: OscillatorType, gain: number) => {
      if (!midi || !this.musicGain) return
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = type
      osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12)
      g.gain.setValueAtTime(gain, at)
      g.gain.exponentialRampToValueAtTime(0.001, at + stepS * 0.95)
      osc.connect(g)
      g.connect(this.musicGain)
      osc.start(at)
      osc.stop(at + stepS)
    }
    this.musicTimer = setInterval(() => {
      if (!this.musicGain || this.musicVolume <= 0) {
        this.musicNextAt = ctx.currentTime + 0.1
        return
      }
      while (this.musicNextAt < ctx.currentTime + 0.4) {
        const i = this.musicStep % lead.length
        note(lead[i], this.musicNextAt, 'square', 0.25)
        note(bass[i], this.musicNextAt, 'triangle', 0.5)
        this.musicStep += 1
        this.musicNextAt += stepS
      }
    }, 120)
  }

  play(id: SfxId, pitchBoost = 1): void {
    if (this.volume <= 0) return
    const ctx = this.context()
    if (ctx.state === 'suspended') void ctx.resume()
    const preset = SFX[id]
    const samples = renderSfx(preset, pitchJitter(this.rng) * pitchBoost, ctx.sampleRate, this.rng)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.master!)
    source.start()
  }

  private context(): AudioContext {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(this.ctx.destination)
    }
    return this.ctx
  }
}

export const audio = new SoundBoard()

export function bindAudio(bus: EventBus<GameEventMap>, volume: () => number): void {
  let comboCount = 0
  let lastTapAt = 0

  const play = (id: SfxId, pitchBoost = 1) => {
    audio.setVolume(volume())
    audio.play(id, pitchBoost)
  }

  bus.on('onHit', (event) => {
    if (event.source === 'tap' && !event.crit) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      comboCount = now - lastTapAt <= juice.combo.windowMs ? Math.min(juice.combo.maxPitchStep, comboCount + 1) : 0
      lastTapAt = now
      play('tapHit', 1 + comboCount * juice.combo.pitchPerHit)
    } else if (event.source === 'autoTap') {
      play('autoTap')
    } else if (event.source === 'lightning') {
      play('lightning')
    } else if (event.source === 'tower') {
      play('towerShot', 0.85)
    }
  })
  bus.on('onCrit', () => play('crit'))
  bus.on('onMiss', () => {
    comboCount = 0
    play('miss')
  })
  bus.on('onKill', () => {
    play('kill')
    play('coin')
  })
  bus.on('onCastleDamaged', () => play('castleHit'))
  bus.on('onPurchase', () => play('purchase'))
  bus.on('onPurchaseDenied', () => play('denied'))
  bus.on('onCastleLevel', () => play('purchase'))
  bus.on('onResearch', () => play('purchase'))
  bus.on('onAchievement', () => play('achievement'))
  bus.on('onRelicPickedUp', () => play('relic'))
  bus.on('onTavernLoan', (event) => play(event.gold.gt(0) ? 'tavernWin' : 'purchase'))
  bus.on('onTavernSpy', (event) => play(event.succeeded ? 'tavernWin' : 'tavernLose'))
  bus.on('onMenu', () => play('uiClick'))
  bus.on('onWaveEnd', (event) => {
    if (!event.skipped) play('waveClear')
  })
  bus.on('onUiClick', () => play('uiClick'))
  bus.on('onWarHorn', () => {
    play('warHorn')
    // Soft low blast under the roar so Q reads as a weapon.
    play('castleHit', 0.7)
  })
  bus.on('onRevive', () => play('revive'))
  // Gambling deny. Toss/clack/settle + win/lose stings fire from diceMotion so
  // they stay locked to animation beats (not the instant Logic emit).
  bus.on('onDiceDenied', () => play('denied'))
}
