import { config, distance, point, type Food, type Layout, type Point } from './config'
import type { Order } from './customers'
import { Motion } from './motion'
import type { Stall } from './stalls'

type Job = { guest: Order, food: Food }

class Waiter {
  motion = new Motion()
  tray: Food[] = []
  job?: Job

  constructor(public pos: Point, readonly post: Point) {}

  walk(dt: number, map: Layout, goal: Point) {
    // Cross between the two rows of tables on trips to the far seats.
    const [left, right] = map.aisle
    const from = this.pos
    let target = goal
    if (goal.x > right.x && from.x < right.x) target = from.x < left.x ? left : right
    if (goal.x < left.x && from.x > left.x) target = from.x > right.x ? right : left
    const d = distance(from, target)
    const step = config.speed.waiter * dt
    const next = d <= step ? target : point(
      from.x + (target.x-from.x)*step/d, from.y + (target.y-from.y)*step/d
    )
    this.motion.update(from, next, dt, config.speed.waiter)
    this.pos = next
    return next === goal
  }
}

export class Waiters {
  crew: Waiter[] = []

  hire(map: Layout, atPad = false) {
    const post = map.waiterPosts[this.crew.length]
    if (!post) return
    const start = atPad ? point(map.aisle[0].x, map.waiters.y - config.reach.pad) : post
    this.crew.push(new Waiter(start, post))
  }

  assigned(guest: Order, food: Food) {
    return this.crew.some(w => w.job?.guest === guest && w.job.food === food)
  }

  collecting(food: Food) {
    return this.crew.some(w => w.job?.food === food && !w.tray.length)
  }

  update(dt: number, map: Layout, orders: Order[], stalls: Record<Food, Stall>, helpers: Food[],
    deliver: (guest: Order, tray: Food[]) => void) {
    for (const waiter of this.crew) {
      const job = waiter.job
      // The customer may have timed out or been served by the player en route.
      if (job && (!orders.includes(job.guest) || !job.guest.remaining.includes(job.food))) {
        waiter.job = undefined
        const next = orders.find(g => g.remaining.includes(job.food) && !this.assigned(g, job.food))
        if (waiter.tray.length && next) waiter.job = { guest: next, food: job.food }
        else waiter.tray.length = 0
      }
    }
    for (const waiter of this.crew) {
      if (!waiter.job) {
        // Orders are sorted by patience. Reserve one item, not the whole combo.
        for (const guest of orders) {
          const food = guest.remaining.find(item =>
            (helpers.includes(item) || stalls[item].phase === 'ready') &&
            !this.assigned(guest, item) && !this.collecting(item))
          if (food) {
            waiter.job = { guest, food }
            break
          }
        }
      }
      if (!waiter.job) {
        waiter.walk(dt, map, waiter.post)
        continue
      }
      const { guest, food } = waiter.job
      if (!waiter.tray.length) {
        const counter = map.counters[food], offset = map.pickupOffset
        const pickup = point(counter.x + offset.x, counter.y + offset.y)
        if (waiter.walk(dt, map, pickup) && stalls[food].take()) waiter.tray.push(food)
      } else {
        const table = map.tables[guest.seat]
        if (waiter.walk(dt, map, point(table.x - config.reach.serveOffset, table.y))) {
          deliver(guest, waiter.tray)
          waiter.job = undefined
        }
      }
    }
  }
}
