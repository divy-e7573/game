import { config, type Food } from './config'

export class Stall {
  elapsed = 0
  private total: number

  constructor(food: Food) {
    const { gather, cook, mix, grill } = config.time
    this.total = gather + (food === 'drink' ? mix : food === 'skewer' ? grill : cook)
  }

  get phase() {
    if (this.elapsed >= this.total) return 'ready'
    return this.elapsed < config.time.gather ? 'gather' : 'cook'
  }

  get fraction() { return this.elapsed / this.total }

  prepare(dt: number) { this.elapsed = Math.min(this.elapsed + dt, this.total) }

  take() {
    if (this.phase !== 'ready') return false
    this.elapsed = 0
    return true
  }
}
