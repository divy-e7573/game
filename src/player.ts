import { config, distance, point, type Layout, type Point } from './config'

export class Player {
  pos: Point
  carrying = false
  facing = 1
  walking = false
  moved = false

  constructor(layout: Layout) {
    this.pos = { ...layout.start }
  }

  move(dt: number, map: Layout, keys: Point, extra: boolean, target?: Point) {
    const { pos } = this
    const tables = extra ? [map.table, map.extra] : [map.table]
    let drag = !keys.x && !keys.y && target
    // Pointing at a customer or a counter aims for its accessible edge.
    if (drag) {
      if (Math.abs(drag.x - map.stall.x) < 135 && drag.y < map.stall.y) drag = map.stall
      for (const seat of tables) {
        if (Math.abs(drag.x - seat.x) < 118 && drag.y > seat.y - 154 && drag.y < seat.y + 20) {
          drag = point(seat.x - 83, seat.y)
        }
      }
    }
    const dir = drag ? point(drag.x - pos.x, drag.y - pos.y) : keys
    const length = Math.hypot(dir.x, dir.y)
    const amount = Math.min(config.speed.player * dt, drag ? length : Infinity)
    this.walking = false
    if (length < (drag ? 2 : 0.1)) return
    const next = point(
      Math.max(map.left, Math.min(map.right, pos.x + dir.x * amount / length)),
      Math.max(map.top, Math.min(map.bottom, pos.y + dir.y * amount / length))
    )
    // Slide around the solid center of each table.
    for (const seat of tables) {
      const center = point(seat.x, seat.y - 19)
      const d = distance(next, center)
      if (d < 58) {
        next.x = center.x + (next.x - center.x) * 58 / (d || 1)
        next.y = center.y + (next.y - center.y) * 58 / (d || 1)
      }
    }
    this.walking = distance(next, pos) > 0.1
    if (this.walking) this.moved = true
    if (Math.abs(dir.x) > 0.1) this.facing = Math.sign(dir.x)
    this.pos = next
  }

}
