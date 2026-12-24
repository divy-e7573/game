import { config } from './config'
import { playCue, type Cue } from './effects'
import { MusicPlayer } from './music'
import { loadAudio, saveAudio, type AudioPreferences } from './saving'
import { Synth } from './synth'

export type Channel = keyof AudioPreferences

export class MarketAudio {
  readonly settings = loadAudio()
  get musicFailed() { return this.music?.failed ?? false }
  private mix?: GainNode
  private effects?: Synth
  private music?: MusicPlayer
  private paused = false
  private adMuted = false
  private nextAllowed = new Map<Cue, number>()

  private get muted() {
    return this.paused || this.adMuted || document.hidden
  }

  attach() {
    // Touch browsers may grant audio activation on release rather than press.
    for (const event of ['pointerdown','pointerup','keydown']) {
      window.addEventListener(event, this.activate, true)
    }
    document.addEventListener('visibilitychange', this.sync)
  }

  dispose() {
    for (const event of ['pointerdown','pointerup','keydown']) {
      window.removeEventListener(event, this.activate, true)
    }
    document.removeEventListener('visibilitychange', this.sync)
    this.effects?.clear()
    this.music?.dispose()
    if (this.effects) void this.effects.context.close().catch(() => {})
    this.mix = this.effects = this.music = undefined
    this.nextAllowed.clear()
  }

  private activate = (event: Event) => {
    if (!event.isTrusted || document.hidden || this.adMuted || !window.AudioContext) return
    if (!this.mix) {
      try {
        const ctx = new AudioContext({ latencyHint: 'interactive' })
        this.mix = ctx.createGain()
        this.mix.gain.value = 0
        this.mix.connect(ctx.destination)
        this.effects = new Synth(ctx, this.mix, config.audio.effects)
        this.music = new MusicPlayer(ctx, this.mix)
      } catch {
        // Browsers can deny an audio context. The game remains playable.
        return
      }
      this.sync()
    } else if (!this.muted && this.mix.context.state !== 'running') {
      this.sync()
    }
  }

  private sync = () => {
    if (!this.mix || !this.effects) return
    const ctx = this.effects.context
    if (this.muted) {
      this.mix.gain.value = 0
      this.effects?.clear()
      this.nextAllowed.clear()
      void ctx.suspend().catch(() => {})
    } else {
      this.mix.gain.value = config.audio.master
      // A blocked resume will be retried inside the next user gesture.
      void ctx.resume().catch(() => {})
    }
  }

  setPaused(value: boolean) {
    this.paused = value
    this.sync()
  }

  setAdMuted(value: boolean) {
    this.adMuted = value
    this.sync()
  }

  toggle(channel: Channel) {
    this.settings[channel] = !this.settings[channel]
    saveAudio(this.settings)
    if (!this.settings.effects) {
      this.effects?.clear()
      this.nextAllowed.clear()
    }
    if (!this.settings.music) this.music?.mute()
  }

  play(cue: Cue) {
    if (!this.effects || !this.settings.effects || this.muted) return
    const now = this.effects.context.currentTime
    if (now < (this.nextAllowed.get(cue) ?? 0)) return
    const { bubbleInterval, bubbleJitter, stepCooldown, reactionCooldown } = config.audio
    if (cue === 'step') this.nextAllowed.set(cue, now + stepCooldown)
    if (cue === 'bubble') this.nextAllowed.set(cue, now + bubbleInterval + Math.random() * bubbleJitter)
    if (cue === 'unhappy') this.nextAllowed.set(cue, now + reactionCooldown)
    playCue(this.effects, cue)
  }

  update(night: boolean) {
    if (this.settings.music && !this.muted) this.music?.update(night)
  }
}
