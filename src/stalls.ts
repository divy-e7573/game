import { config } from './config'

export class NoodleStall {
  elapsed = 0

  get phase() {
    if (this.elapsed >= config.time.gather + config.time.cook) return 'ready'
    return this.elapsed < config.time.gather ? 'gather' : 'cook'
  }

  get fraction() {
    return this.elapsed / (config.time.gather + config.time.cook)
  }

  prepare(dt: number) {
    this.elapsed = Math.min(this.elapsed + dt, config.time.gather + config.time.cook)
  }

  take() {
    if (this.phase !== 'ready') return false
    this.elapsed = 0
    return true
  }
}
