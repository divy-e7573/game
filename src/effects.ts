import { config } from './config'
import type { Synth } from './synth'

export type Cue = 'step' | 'pickup' | 'bubble' | 'serve' | 'coins' | 'purchase' |
  'happy' | 'unhappy' | 'click' | 'rush'

// Each cue is a physical impact, air sound or gesture. Slight variation keeps
// repeated events from sounding identical without changing their timing.
export function playCue(bus: Synth, cue: Cue) {
  const t = bus.context.currentTime
  const variation = .92 + Math.random() * .16
  switch (cue) {
    case 'step': {
      // A soft little coo with a faint second harmonic.
      const pitch = 245 * variation
      bus.voice(t, .105, 'sine', pitch, pitch * 1.32, .026, .016)
      bus.voice(t, .085, 'sine', pitch * 2, pitch * 2.64, .006, .016)
      break
    }
    case 'pickup':
      bus.voice(t, .16, 'sine', 392 * variation, 1210, .14, .022)
      bus.voice(t, .055, 'rustle', 66, 38, .044)
      break
    case 'bubble': {
      const air = 265 + Math.random() * 240
      bus.voice(t, .093, 'sine', air, air * 2.35, .058, .017)
      break
    }
    case 'serve':
      // Soft ceramic contact and the wooden table underneath.
      bus.voice(t, .122, 'triangle', 213, 134, .12)
      bus.voice(t, .17, 'sine', 1134 * variation, 1128 * variation, .061)
      bus.voice(t, .09, 'rustle', 52, 23, .10)
      break
    case 'coins':
      // Tie the little metallic collisions to the flying coins reaching the HUD.
      for (const delay of [0, config.time.coinDelay * 2]) {
        const hit = t + config.time.coinFlight + delay
        const ring = 1640 + Math.random() * 190
        bus.voice(hit, .175, 'sine', ring, ring, .067)
        bus.voice(hit, .084, 'sine', ring * 1.71, ring * 1.71, .029)
      }
      break
    case 'purchase':
      bus.voice(t, .24, 'sine', 274, 77, .19, .009)
      bus.voice(t, .21, 'rustle', 72, 18, .16, .012)
      bus.voice(t + .045, .19, 'rustle', 118, 61, .09, .016)
      break
    case 'happy':
    case 'unhappy': {
      const happy = cue === 'happy'
      const start = t + (happy ? config.audio.reactionDelay : 0)
      const from = (happy ? 393 : 426) * variation
      const to = (happy ? 936 : 174) * variation
      const length = happy ? .22 : .39
      bus.voice(start, length, 'triangle', from, to, .087, .045)
      bus.voice(start, length, 'sine', from * 2.03, to * 2.03, .032, .04)
      break
    }
    case 'click':
      bus.voice(t, .062, 'triangle', 878, 310, .096)
      bus.voice(t, .03, 'rustle', 61, 32, .06)
      break
    case 'rush':
      // A single bronze bell strike with inharmonic, independently decaying modes.
      bus.voice(t, .055, 'rustle', 93, 40, .085)
      for (const [hz, decay, gain] of [[632, 1.8, .13], [1056, 1.15, .066], [1716, .74, .034], [2620, .37, .02]]) {
        bus.voice(t, decay, 'sine', hz, hz, gain, .008)
      }
      break
  }
}
