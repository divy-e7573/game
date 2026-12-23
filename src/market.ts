import { Scene, type Input } from 'phaser'
import { config, distance, layout, point, type Layout, type Point } from './config'
import { Assets } from './assets'
import { Player } from './player'
import { Customers } from './customers'
import { Economy, type Upgrade } from './economy'
import { Helper } from './helper'
import { NoodleStall } from './stalls'

export class Market extends Scene {
  map!: Layout
  player!: Player
  customers!: Customers
  economy = new Economy()
  stall = new NoodleStall()
  helper?: Helper
  elapsed = 0
  paused = false
  buying?: Upgrade
  buyTime = 0
  popup?: { pos: Point, text: string, age: number }
  private assets!: Assets
  private drag?: Point
  private pointerId?: number
  private keys!: Record<string, Input.Keyboard.Key>

  create() {
    this.map = layout(this.scale.width, this.scale.height)
    this.player = new Player(this.map)
    const { table, helper } = this.economy.progress
    this.customers = new Customers(this.map, table)
    if (helper) this.helper = new Helper()
    this.assets = new Assets(this)
    this.scale.on('resize', this.resize, this)
    this.keys = this.input.keyboard!.addKeys('UP,LEFT,DOWN,RIGHT,W,A,S,D') as typeof this.keys
    this.input.keyboard!.on('keydown-ESC', (e: KeyboardEvent) => {
      if (!e.repeat) this.togglePause()
    })
    this.input.on('pointerdown', (p: Input.Pointer) => {
      const pos = this.world(p)
      if (this.paused || distance(pos, this.assets.pausePos) < 38) {
        this.togglePause()
      } else if (this.pointerId === undefined) {
        this.pointerId = p.id
        this.drag = pos
      }
    })
    this.input.on('pointermove', (p: Input.Pointer) => {
      if (p.id === this.pointerId) this.drag = p.isDown ? this.world(p) : undefined
    })
    for (const event of ['pointerup', 'pointerupoutside', 'pointercancel']) {
      this.input.on(event, (p: Input.Pointer) => {
        if (p.id === this.pointerId) this.release()
      })
    }
    this.game.events.on('blur', this.release, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.resize, this)
      this.game.events.off('blur', this.release, this)
    })
  }

  private world(p: Input.Pointer) {
    return point(p.x / this.map.scale - this.map.w / 2, p.y / this.map.scale)
  }

  private togglePause() {
    this.release()
    this.paused = !this.paused
  }

  private release() {
    this.drag = undefined
    this.pointerId = undefined
  }

  private resize() {
    if (this.scale.width === 0 || this.scale.height === 0) return
    const old = this.map
    const map = layout(this.scale.width, this.scale.height)
    if (old.w * old.scale === this.scale.width && old.h * old.scale === this.scale.height) return
    const pos = this.player.pos
    pos.x *= map.right / old.right
    pos.y = map.top + (pos.y - old.top) * (map.bottom - map.top) / (old.bottom - old.top)
    this.map = map
    this.release()
    this.customers.place(map)
    this.assets.resize()
  }

  get atStall() {
    return distance(this.player.pos, this.map.stall) < config.reach.stall
  }

  get guide(): { text: string, target?: Point } {
    const { progress, next } = this.economy
    if (next && progress.cash >= config.price[next]) {
      return next === 'table' ? { text: 'Buy a second table', target: this.map.extra }
        : { text: 'Hire the helper', target: this.map.hire }
    }
    if (this.player.carrying) {
      const guest = this.customers.orders[0]
      if (!guest) return { text: 'Waiting for customers' }
      return { text: 'Serve the noodles', target: guest.seat ? this.map.extra : this.map.table }
    }
    if (this.atStall) return { text: this.stall.phase === 'gather' ? 'Gathering ingredients' : 'Cooking noodles' }
    return { text: this.helper ? 'Pick up noodles' : 'Go to the noodle stall', target: this.map.stall }
  }

  private trade(dt: number) {
    const { map, player, stall, customers, economy } = this
    if (this.helper) this.helper.update(dt, stall)
    if (!player.carrying && this.atStall) {
      if (!this.helper) stall.prepare(dt)
      player.carrying = stall.take()
    }
    if (player.carrying) {
      for (const g of customers.orders) {
        const pos = g.seat ? map.extra : map.table
        if (distance(player.pos, pos) > config.reach.table) continue
        g.eating = config.time.eat
        economy.sell()
        player.carrying = false
        this.popup = { pos, text: '+' + config.price.bowl, age: 0 }
        break
      }
    }

    const { next, progress } = economy
    const pad = next === 'table' ? map.extra : map.hire
    this.buying = next && progress.cash >= config.price[next] && distance(player.pos, pad) < config.reach.pad
      ? next : undefined
    this.buyTime = this.buying ? this.buyTime + dt : 0
    if (this.buying && this.buyTime >= config.time.purchase && economy.purchase(this.buying)) {
      if (progress.helper) this.helper = new Helper()
      else player.pos = point(map.extra.x - 83, map.extra.y)
      this.popup = { pos: pad, text: progress.helper ? 'Helper hired!' : 'Table open!', age: 0 }
      this.buying = undefined
      this.buyTime = 0
    }
  }

  update(_time: number, delta: number) {
    if (!this.paused) {
      const dt = Math.min(delta / 1000, config.time.maxFrame)
      this.elapsed += dt
      if (this.popup && (this.popup.age += dt) >= config.time.popup) this.popup = undefined
      const k = this.keys
      this.player.move(dt, this.map, point(
        Number(k.RIGHT.isDown || k.D.isDown) - Number(k.LEFT.isDown || k.A.isDown),
        Number(k.DOWN.isDown || k.S.isDown) - Number(k.UP.isDown || k.W.isDown)
      ), this.economy.progress.table, this.drag)
      this.customers.update(dt, this.map, this.economy.progress.table)
      this.trade(dt)
    }
    this.assets.draw()
  }
}
