import type { Food } from './config'
import type { Stall } from './stalls'

// Each red panda keeps one portion ready at its own counter.
export class Helpers {
  update(dt: number, roster: Food[], stalls: Record<Food, Stall>) {
    for (const food of roster) {
      const stall = stalls[food]
      if (stall.phase !== 'ready') stall.prepare(dt)
    }
  }
}
