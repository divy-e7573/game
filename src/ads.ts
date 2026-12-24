import type { MarketAudio } from './audio'

// Call setAdMuted(true) before an ad, then restore it on finish, skip or error.
export class AdsService {
  constructor(private readonly audio: MarketAudio) {}
  setAdMuted(muted: boolean) { this.audio.setAdMuted(muted) }
  init(): void {}
  showRewarded(): void {}
  showMidgame(): void {}
}
