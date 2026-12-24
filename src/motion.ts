import { config, type Point } from './config'

// Driven by displacement so a blocked character doesn't run in place.
export class Motion {
  facing = 1
  vertical = 0
  stride = 0
  strength = 0

  update(from: Point, to: Point, dt: number, speed: number) {
    const dx = to.x - from.x, dy = to.y - from.y
    const length = Math.hypot(dx, dy)
    const blend = Math.min(1, dt / config.time.settle)
    const amount = Math.min(1, length / (speed * dt || 1))
    this.strength += (amount - this.strength) * blend
    if (length < config.controls.motionThreshold) return
    if (Math.abs(dx) > length * config.controls.turnThreshold) this.facing = Math.sign(dx)
    this.vertical = dy / length
    this.stride = (this.stride + length / (speed * config.time.step)) % 1
  }
}
