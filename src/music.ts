import { config } from './config'

// Vite bundles this URL alongside the game, relative to the deployed JS file.
const track = new URL('./music/lantern-alley.mp3', import.meta.url)

export class MusicPlayer {
  private readonly controller = new AbortController()
  private readonly volume: GainNode
  private tone?: BiquadFilterNode
  private source?: AudioBufferSourceNode
  private night?: boolean
  private enabled = false
  private loading = false
  failed = false

  constructor(private context: AudioContext, mix: GainNode) {
    this.volume = context.createGain()
    this.volume.gain.value = 0
    this.volume.connect(mix)
  }

  private async load() {
    const { signal } = this.controller
    this.loading = true
    try {
      const response = await fetch(track, { signal })
      if (!response.ok) throw new Error('Music asset unavailable')
      const buffer = await this.context.decodeAudioData(await response.arrayBuffer())
      if (signal.aborted) return
      const source = this.context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      // Some MP3 decoders retain the encoder delay and trailing padding.
      const extra = Math.max(0, buffer.duration - config.audio.loopSeconds)
      source.loopStart = Math.min(extra, config.audio.encoderDelay)
      source.loopEnd = Math.min(buffer.duration, source.loopStart + config.audio.loopSeconds)

      this.tone = this.context.createBiquadFilter()
      this.tone.type = 'highshelf'
      this.tone.frequency.value = config.audio.shelfHz
      this.tone.gain.value = this.night ? 0 : config.audio.dayShelfDb
      source.connect(this.tone).connect(this.volume)
      this.source = source
      this.fade(config.audio.fade)
      source.start(0, source.loopStart)
    } catch {
      // Let the game and effects continue if the asset is missing or can't decode.
      this.failed = !signal.aborted
    } finally {
      this.loading = false
    }
  }

  private fade(seconds: number) {
    const now = this.context.currentTime
    const gain = this.volume.gain
    const level = this.night ? config.audio.nightMusic : config.audio.music
    const current = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(current, now)
    gain.linearRampToValueAtTime(this.enabled ? level : 0, now + seconds)
  }

  update(night: boolean) {
    if (this.failed || (this.enabled && this.night === night)) return
    const starting = !this.enabled
    this.enabled = true
    this.night = night
    if (!this.source) {
      if (!this.loading) void this.load()
      return
    }
    // Keep one uninterrupted playhead. Only the tone and level change at dusk.
    const now = this.context.currentTime
    this.tone?.gain.setTargetAtTime(night ? 0 : config.audio.dayShelfDb, now, config.audio.transition / 3)
    this.fade(starting ? config.audio.fade : config.audio.transition)
  }

  mute() {
    this.enabled = false
    this.failed = false
    if (this.source) this.fade(config.audio.fade)
  }

  dispose() {
    this.controller.abort()
    this.source?.stop()
    this.source?.disconnect()
    this.tone?.disconnect()
    this.volume.disconnect()
  }
}
