import type { NoodleStall } from './stalls'

// The red panda keeps one portion ready on the counter.
export class Helper {
  update(dt: number, stall: NoodleStall) {
    if (stall.phase !== 'ready') stall.prepare(dt)
  }
}
