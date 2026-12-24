import { config, distance, point, type Food, type Layout, type Point } from './config'
import { Motion } from './motion'

export class Player {
  pos: Point
  tray: Food[] = []
  motion = new Motion()
  moved = false

  constructor(layout: Layout) {
    this.pos = { ...layout.start }
  }

  move(dt: number, map: Layout, keys: Point, tableCount: number, speed: number, target?: Point) {
    const { pos } = this
    const controls = config.controls
    const tables = map.tables.slice(0, tableCount)
    let drag = !keys.x && !keys.y && target
    // Pointing at a customer or a counter aims for its accessible edge.
    if (drag) {
      for (const counter of Object.values(map.counters)) {
        if (Math.abs(drag.x - counter.x) < controls.counterWidth && drag.y < counter.y) drag = counter
      }
      for (const seat of tables) {
        if (Math.abs(drag.x - seat.x) < controls.seatWidth &&
          drag.y > seat.y - controls.seatAbove && drag.y < seat.y + controls.seatBelow) {
          drag = point(seat.x - config.reach.serveOffset, seat.y)
        }
      }
    }
    const dir = drag ? point(drag.x - pos.x, drag.y - pos.y) : keys
    const length = Math.hypot(dir.x, dir.y)
    const amount = Math.min(speed * dt, drag ? length : Infinity)
    if (length < (drag ? controls.dragStop : controls.motionThreshold)) {
      this.motion.update(pos, pos, dt, speed)
      return
    }
    const next = point(
      Math.max(map.left, Math.min(map.right, pos.x + dir.x * amount / length)),
      Math.max(map.top, Math.min(map.bottom, pos.y + dir.y * amount / length))
    )
    // Slide around the solid center of each table.
    for (const seat of tables) {
      const center = point(seat.x, seat.y - config.reach.tableCenter)
      const d = distance(next, center)
      if (d < config.reach.tableBody) {
        next.x = center.x + (next.x - center.x) * config.reach.tableBody / (d || 1)
        next.y = center.y + (next.y - center.y) * config.reach.tableBody / (d || 1)
      }
    }
    if (distance(next, pos) > controls.motionThreshold) this.moved = true
    this.motion.update(pos, next, dt, speed)
    this.pos = next
  }

}
