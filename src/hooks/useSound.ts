import { useRef } from 'react'

class SoundEngine {
  ctx: AudioContext | null = null
  muted = false

  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
  }

  tone(freq: number, dur: number, type: OscillatorType = 'square', gainStart = 0.15) {
    if (this.muted) return
    this.ensure()
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime)
    gain.gain.setValueAtTime(gainStart, this.ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain).connect(this.ctx.destination)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  correct() {
    this.tone(880, 0.08, 'square')
    setTimeout(() => this.tone(1318, 0.12, 'square'), 60)
  }
  wrong()   { this.tone(180, 0.22, 'sawtooth', 0.12) }
  levelup() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.15, 'square'), i * 80)) }
  danger()  { this.tone(220, 0.12, 'triangle', 0.09) }
}

export function useSound() {
  const engine = useRef(new SoundEngine())
  return engine.current
}
