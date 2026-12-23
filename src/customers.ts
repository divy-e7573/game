import { config, distance, point, type Layout, type Point } from './config'

export type Animal = 'cat' | 'duck' | 'hedgehog'
export type Customer = {
  species: Animal, pos: Point, seat: number | null, patience: number,
  eating: number, walking: boolean
}

const species: Animal[] = ['cat', 'duck', 'hedgehog']

export class Customers {
  guests: Customer[] = []
  private serial = 0
  private arrival: number = config.time.arrive

  constructor(map: Layout, extra: boolean) {
    for (let i = 0; i < config.queueLength + (extra ? 2 : 1); i++) this.spawn(map)
    this.assign(extra)
    this.place(map)
  }

  private spawn(map: Layout) {
    this.guests.push({
      species: species[this.serial++ % species.length],
      pos: point(map.w / 2 + 60, map.line[1].y),
      seat: null, patience: 1, eating: 0, walking: true
    })
  }

  private assign(extra: boolean) {
    for (let seat = 0; seat < (extra ? 2 : 1); seat++) {
      if (this.guests.some(g => g.seat === seat)) continue
      const first = this.guests.find(g => g.seat === null)
      if (!first) break
      first.seat = seat
    }
  }

  private positions(map: Layout) {
    let waiting = 0
    return this.guests.map(g => {
      if (g.seat === null) return map.line[waiting++]
      const table = g.seat ? map.extra : map.table
      return point(table.x, table.y - 53)
    })
  }

  place(map: Layout) {
    this.positions(map).forEach((pos, i) => {
      this.guests[i].pos = { ...pos }
      this.guests[i].walking = false
    })
  }

  update(dt: number, map: Layout, extra: boolean) {
    for (const g of this.guests) {
      if (g.eating > 0) {
        g.eating -= dt
        if (g.eating <= 0) g.patience = 0
      } else {
        g.patience -= dt / (g.seat === null ? config.time.queuePatience : config.time.patience)
      }
    }
    this.guests = this.guests.filter(g => g.patience > 0)
    this.assign(extra)
    this.arrival -= dt
    if (this.arrival <= 0 && this.guests.length < config.queueLength + (extra ? 2 : 1)) {
      this.spawn(map)
      this.assign(extra)
      this.arrival = config.time.arrive
    }
    this.positions(map).forEach((target, i) => {
      const g = this.guests[i]
      const d = distance(g.pos, target)
      const amount = Math.min(1, config.speed.customer * dt / (d || 1))
      g.walking = d > 1
      g.pos.x += (target.x - g.pos.x) * amount
      g.pos.y += (target.y - g.pos.y) * amount
    })
  }

  get orders() {
    return this.guests.filter(g => g.seat !== null && !g.walking && g.eating <= 0)
      .sort((a, b) => a.patience - b.patience)
  }
}
