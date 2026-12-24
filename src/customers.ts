import { config, distance, point, type Food, type Layout, type Point } from './config'
import type { Economy } from './economy'
import { Motion } from './motion'

export type Animal = 'cat' | 'duck' | 'hedgehog'
export type Customer = {
  species: Animal, pos: Point, seat: number | null, patience: number,
  eating: number, walking: boolean, motion: Motion, id: number
  order: Food[], remaining: Food[]
}
export type Order = Customer & { seat: number }

const species: Animal[] = ['cat', 'duck', 'hedgehog']

export class Customers {
  guests: Customer[] = []
  // Departures have already released their seats and cannot receive orders.
  exits: { guest: Customer, sad: boolean, age: number }[] = []
  private serial = 0
  private arrival: number
  private menuIndex = 0

  constructor(map: Layout, private economy: Economy) {
    this.arrival = economy.phase.arrive
    for (let i = 0; i < economy.phase.queue + economy.progress.tables; i++) this.spawn(map)
    this.assign()
    this.place(map)
  }

  private spawn(map: Layout) {
    const id = this.serial++
    this.guests.push({
      species: species[id % species.length], id, motion: new Motion(),
      pos: { ...map.entrance }, order: [], remaining: [],
      seat: null, patience: 1, eating: 0, walking: true
    })
  }

  private assign() {
    for (let seat = 0; seat < this.economy.progress.tables; seat++) {
      if (this.guests.some(g => g.seat === seat)) continue
      const first = this.guests.find(g => g.seat === null)
      if (!first) break
      first.seat = seat
      const menu = config.menu.filter(order => order.every(food => this.economy.isOpen(food)))
      first.order = [...menu[this.menuIndex++ % menu.length]]
      first.remaining = [...first.order]
    }
  }

  private positions(map: Layout) {
    let waiting = 0
    return this.guests.map(g => {
      if (g.seat === null) return map.line[waiting++]
      const table = map.tables[g.seat]
      return point(table.x, table.y - config.world.chairOffset)
    })
  }

  place(map: Layout) {
    this.exits.length = 0
    this.positions(map).forEach((pos, i) => {
      this.guests[i].pos = { ...pos }
      this.guests[i].walking = false
    })
  }

  update(dt: number, map: Layout) {
    const { phase, progress } = this.economy
    for (let i = this.exits.length - 1; i >= 0; i--) {
      if ((this.exits[i].age += dt) >= config.time.exit) this.exits.splice(i, 1)
    }
    for (const g of this.guests) {
      if (g.eating > 0) {
        g.eating -= dt
        if (g.eating <= 0) {
          g.patience = 0
          this.exits.push({ guest: g, sad: false, age: 0 })
        }
      } else {
        g.patience -= dt / (g.seat === null ? config.time.queuePatience : config.time.patience)
        if (g.patience <= 0) this.exits.push({ guest: g, sad: true, age: 0 })
      }
    }
    this.guests = this.guests.filter(g => g.patience > 0)
    this.assign()
    this.arrival = Math.min(this.arrival, phase.arrive) - dt
    if (this.arrival <= 0 && this.guests.length < phase.queue + progress.tables) {
      this.spawn(map)
      this.assign()
      this.arrival = phase.arrive
    }
    this.positions(map).forEach((target, i) => {
      const g = this.guests[i]
      const d = distance(g.pos, target)
      const amount = Math.min(1, config.speed.customer * dt / (d || 1))
      g.walking = d > 1
      const next = point(g.pos.x + (target.x - g.pos.x) * amount, g.pos.y + (target.y - g.pos.y) * amount)
      g.motion.update(g.pos, next, dt, config.speed.customer)
      g.pos = next
    })
  }

  // The raccoon and waiters use the same handoff, including split orders.
  deliver(guest: Order, tray: Food[]) {
    if (!this.guests.includes(guest) || guest.eating > 0 || guest.walking) return
    const before = guest.remaining.length
    for (const food of [...guest.remaining]) {
      const index = tray.indexOf(food)
      if (index < 0) continue
      tray.splice(index, 1)
      guest.remaining.splice(guest.remaining.indexOf(food), 1)
    }
    if (guest.remaining.length === before) return
    if (guest.remaining.length) return { amount: 0, bonus: false }
    guest.eating = config.time.eat
    return this.economy.sell(guest.order)
  }

  get orders() {
    return this.guests.filter((g): g is Order =>
      g.seat !== null && !g.walking && g.eating <= 0)
      .sort((a, b) => a.patience - b.patience)
  }
}
