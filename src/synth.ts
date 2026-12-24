import { config } from './config'

type Wave = 'sine' | 'triangle' | 'rustle'

// Each channel owns its oscillators, including any scheduled for later.
export class Synth {
  readonly output: GainNode
  private voices = new Set<OscillatorNode>()
  private rustle?: PeriodicWave

  constructor(readonly context: AudioContext, mix: GainNode, volume: number) {
    this.output = context.createGain()
    this.output.gain.value = volume
    this.output.connect(mix)
  }

  private texture() {
    if (!this.rustle) {
      // Random-phase harmonics for short scuffs and impacts. No sample buffers.
      const real = new Float32Array(129)
      const imag = new Float32Array(real.length)
      for (let i = 1; i < real.length; i++) {
        const angle = Math.random() * Math.PI * 2
        const rolloff = 1 / (1 + i / 42)
        real[i] = rolloff * Math.cos(angle)
        imag[i] = rolloff * Math.sin(angle)
      }
      this.rustle = this.context.createPeriodicWave(real, imag)
    }
    return this.rustle
  }

  voice(start: number, duration: number, wave: Wave, from: number, to: number,
    level: number, attack = .004, sustain = false) {
    if (this.voices.size >= config.audio.maxVoices || level <= 0 || duration <= 0) return
    const source = this.context.createOscillator()
    const envelope = this.context.createGain()
    const end = start + duration
    const peak = start + Math.min(attack, duration * .3)
    if (wave === 'rustle') source.setPeriodicWave(this.texture())
    else source.type = wave
    source.frequency.setValueAtTime(from, start)
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, start + duration * .76)
    const gain = envelope.gain
    gain.setValueAtTime(0, start)
    gain.linearRampToValueAtTime(level, peak)
    if (sustain) gain.linearRampToValueAtTime(level * .7, start + duration * .74)
    gain.exponentialRampToValueAtTime(.00001, end)
    source.connect(envelope).connect(this.output)
    this.voices.add(source)
    source.onended = () => {
      source.disconnect()
      envelope.disconnect()
      this.voices.delete(source)
    }
    source.start(start)
    source.stop(end)
  }

  clear() {
    for (const source of this.voices) {
      source.disconnect()
      source.stop()
    }
    this.voices.clear()
  }
}
