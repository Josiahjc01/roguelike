import type { EventBus } from '../events/bus'
import type { GameEventMap } from '../events/types'

export type SfxId =
  | 'tapHit'
  | 'crit'
  | 'miss'
  | 'kill'
  | 'coin'
  | 'castleHit'
  | 'purchase'
  | 'waveClear'
  | 'uiClick'

type WaveKind = 'square' | 'saw' | 'sine' | 'noise'

type SfxPreset = {
  wave: WaveKind
  freq: number
  freqEnd: number
  duration: number
  volume: number
}

/** Original sfxr-style presets. Nothing here is a downloaded sample. */
export const SFX: Record<SfxId, SfxPreset> = {
  tapHit: { wave: 'square', freq: 620, freqEnd: 240, duration: 0.06, volume: 0.28 },
  crit: { wave: 'square', freq: 880, freqEnd: 360, duration: 0.11, volume: 0.4 },
  miss: { wave: 'noise', freq: 200, freqEnd: 70, duration: 0.07, volume: 0.18 },
  kill: { wave: 'saw', freq: 480, freqEnd: 110, duration: 0.14, volume: 0.32 },
  coin: { wave: 'sine', freq: 740, freqEnd: 1180, duration: 0.1, volume: 0.26 },
  castleHit: { wave: 'saw', freq: 130, freqEnd: 48, duration: 0.18, volume: 0.4 },
  purchase: { wave: 'sine', freq: 523, freqEnd: 784, duration: 0.13, volume: 0.28 },
  waveClear: { wave: 'square', freq: 392, freqEnd: 784, duration: 0.2, volume: 0.28 },
  uiClick: { wave: 'square', freq: 960, freqEnd: 640, duration: 0.035, volume: 0.16 },
}

export function pitchJitter(rng: () => number = Math.random): number {
  return 0.94 + rng() * 0.12
}

/** Renders one shot into a mono buffer. `rate` is the per-play pitch multiplier. */
export function renderSfx(preset: SfxPreset, rate: number, sampleRate: number, rng: () => number = Math.random): Float32Array {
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
  volume = 0.8

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.master) this.master.gain.value = this.volume
  }

  unlock(): void {
    const ctx = this.context()
    if (ctx.state === 'suspended') void ctx.resume()
  }

  play(id: SfxId): void {
    if (this.volume <= 0) return
    const ctx = this.context()
    if (ctx.state === 'suspended') void ctx.resume()
    const preset = SFX[id]
    const samples = renderSfx(preset, pitchJitter(), ctx.sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.master!)
    source.start()
  }

  private context(): AudioContext {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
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
  const play = (id: SfxId) => {
    audio.setVolume(volume())
    audio.play(id)
  }
  bus.on('onHit', (event) => {
    if (event.source === 'tap' && !event.crit) play('tapHit')
  })
  bus.on('onCrit', () => play('crit'))
  bus.on('onMiss', () => play('miss'))
  bus.on('onKill', () => {
    play('kill')
    play('coin')
  })
  bus.on('onCastleDamaged', () => play('castleHit'))
  bus.on('onPurchase', () => play('purchase'))
  bus.on('onWaveEnd', (event) => {
    if (!event.skipped) play('waveClear')
  })
  bus.on('onUiClick', () => play('uiClick'))
}
