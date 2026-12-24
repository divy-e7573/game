import { Scene, type Input } from 'phaser'
import { config, distance, foods, layout, point, skills, type Food, type Layout, type Point, type Upgrade } from './config'
import { Assets } from './assets'
import { Player } from './player'
import { Customers, type Order } from './customers'
import { Economy } from './economy'
import { Helpers } from './helper'
import { Waiters } from './waiters'
import { Stall } from './stalls'
import { FollowCamera } from './camera'
import { MarketAudio, type Channel } from './audio'
import { AdsService } from './ads'

type Guide = { text: string, target?: Point, food?: Food }

export class Market extends Scene {
  map!: Layout
  player!: Player
  customers!: Customers
  economy = new Economy()
  cameraView = new FollowCamera()
  readonly audio = new MarketAudio()
  readonly ads = new AdsService(this.audio)
  stalls = { noodles: new Stall('noodles'), drink: new Stall('drink'), skewer: new Stall('skewer') }
  private helpers = new Helpers()
  readonly waiters = new Waiters()
  elapsed = 0
  paused = false
  buying?: Upgrade
  buyTime = 0
  private boughtHere?: Upgrade
  private assets!: Assets
  private drag?: Point
  private edgeDrag?: Point
  private pointerId?: number
  private keys!: Record<string, Input.Keyboard.Key>

  create() {
    this.map = layout(this.scale.width, this.scale.height)
    this.player = new Player(this.map)
    this.cameraView.follow(this.map, this.player.pos)
    this.customers = new Customers(this.map, this.economy)
    for (let i = 0; i < this.economy.level('waiters'); i++) this.waiters.hire(this.map)
    this.assets = new Assets(this)
    this.audio.attach()
    this.scale.on('resize', this.resize, this)
    this.keys = this.input.keyboard!.addKeys('UP,LEFT,DOWN,RIGHT,W,A,S,D') as typeof this.keys
    this.input.keyboard!.on('keydown-ESC', (e: KeyboardEvent) => {
      if (!e.repeat) this.togglePause()
    })
    this.input.keyboard!.on('keydown-H', (e: KeyboardEvent) => {
      if (this.paused || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      const food = this.nearHire
      if (food) this.hire(food)
    })
    for (const key of ['M', 'F']) {
      this.input.keyboard!.on('keydown-' + key, (e: KeyboardEvent) => {
        if (!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) this.toggleAudio(key === 'M' ? 'music' : 'effects')
      })
    }
    this.input.on('pointerdown', (p: Input.Pointer) => {
      const pos = this.screen(p)
      const channel = this.paused && this.assets.audioControl(pos)
      const hire = !this.paused && this.assets.hireControl(pos)
      if (channel) {
        this.toggleAudio(channel)
      } else if (this.paused || distance(pos, this.assets.pausePos) < config.controls.pauseRadius) {
        this.togglePause()
      } else if (hire) {
        this.hire(hire)
      } else if (this.pointerId === undefined) {
        this.pointerId = p.id
        this.setTarget(pos)
      }
    })
    this.input.on('pointermove', (p: Input.Pointer) => {
      if (p.id !== this.pointerId) return
      if (p.isDown) this.setTarget(this.screen(p))
      else this.release()
    })
    for (const event of ['pointerup', 'pointerupoutside', 'pointercancel']) {
      this.input.on(event, (p: Input.Pointer) => {
        if (p.id === this.pointerId) this.release()
      })
    }
    const persist = () => this.economy.persist(true)
    window.addEventListener('pagehide', persist)
    this.game.events.on('blur', this.release, this)
    this.events.once('shutdown', () => {
      this.audio.dispose()
      window.removeEventListener('pagehide', persist)
      this.scale.off('resize', this.resize, this)
      this.game.events.off('blur', this.release, this)
    })
  }

  private screen(p: Input.Pointer) {
    return point(p.x / this.map.scale - this.map.w / 2, p.y / this.map.scale)
  }

  private setTarget(screen: Point) {
    const { w,h } = this.map
    const edge = config.camera.edge
    const hint = this.assets.edgeHint
    if (hint && distance(screen,hint.center) < config.camera.arrowReach) {
      this.drag = hint.target
      this.edgeDrag = undefined
      return
    }
    // Keep a target fixed in world space. Holding at the edge scrolls farther.
    this.edgeDrag = Math.abs(screen.x) > w/2-edge || screen.y < edge || screen.y > h-edge ? screen : undefined
    this.drag = this.cameraView.toWorld(screen)
  }

  private togglePause() {
    this.release()
    this.paused = !this.paused
    this.audio.setPaused(this.paused)
    if (this.paused) this.economy.persist(true)
    else this.audio.play('click')
  }

  private toggleAudio(channel: Channel) {
    this.audio.toggle(channel)
    this.assets.audioChanged(channel)
    this.audio.play('click')
  }

  private release() {
    this.drag = this.edgeDrag = undefined
    this.pointerId = undefined
  }

  private resize() {
    if (!this.scale.width || !this.scale.height) return
    const map = layout(this.scale.width, this.scale.height)
    if (map.w === this.map.w && map.h === this.map.h && map.scale === this.map.scale) return
    this.map = map
    this.release()
    this.cameraView.follow(map, this.player.pos)
    this.assets.resize()
  }

  pad(item: Upgrade) {
    if (item === 'table') return this.map.tables[this.economy.progress.tables]
    return this.map[item]
  }

  get nearHire() {
    return foods.find(food => this.economy.needsHelper(food) &&
      distance(this.player.pos, this.map.counters[food]) < config.reach.hire)
  }

  get hireOffer() {
    const pointer = this.input.activePointer
    if (!pointer.wasTouch && !pointer.isDown) {
      const cursor = this.cameraView.toWorld(this.screen(pointer))
      const hovered = foods.find(food => {
        const pos = this.map.counters[food]
        return this.economy.needsHelper(food) && Math.abs(cursor.x - pos.x) < config.controls.counterWidth &&
          cursor.y > pos.y - 275 && cursor.y < pos.y
      })
      if (hovered) return hovered
    }
    return this.nearHire
  }

  private hire(food: Food) {
    if (!this.economy.hireHelper(food)) return
    this.assets.purchase('helper', this.map.counters[food], food)
    this.audio.play('purchase')
  }

  get guide(): Guide {
    const { economy, map, player, customers } = this
    const { tray } = player
    const orders = customers.orders
    let pending: Food | undefined
    for (const guest of orders) {
      for (const food of guest.remaining) {
        if (this.waiters.assigned(guest, food)) continue
        if (tray.includes(food)) return { text: 'Deliver the order', target: map.tables[guest.seat], food }
        pending ??= food
      }
    }
    if (economy.canBuy('skewers')) return { text: 'Open the skewer stall', target: map.skewers, food: 'skewer' }
    if (economy.canBuy('drinks')) return { text: 'Open the drink stall', target: map.drinks, food: 'drink' }
    if (economy.canBuy('table')) return { text: 'Buy table ' + (economy.progress.tables + 1), target: this.pad('table') }
    if (!orders.length && (this.waiters.crew.length || economy.progress.drinks || economy.progress.skewers || tray.length)) {
      return { text: 'Waiting for customers' }
    }
    if (!pending && orders.length) return { text: 'Waiters delivering', food: orders[0].remaining[0] }
    const food = pending ?? 'noodles'
    const target = map.counters[food]
    if (distance(player.pos, target) < config.reach.stall) {
      const action = { noodles: 'Cooking noodles', drink: 'Mixing a drink', skewer: 'Grilling skewers' }
      return { text: this.stalls[food].phase === 'gather' ? 'Gathering ingredients' : action[food], food }
    }
    const names = { noodles: 'noodle', drink: 'drink', skewer: 'skewer' }
    return { text: 'Go to the ' + names[food] + ' stall', target, food }
  }

  private prepare(dt: number) {
    const { map, player, economy, stalls } = this
    const { helpers } = economy.progress
    this.helpers.update(dt, helpers, stalls)
    for (const item of helpers) {
      if (stalls[item].phase === 'cook' && distance(player.pos, map.counters[item]) < config.audio.bubbleRadius)
        this.audio.play('bubble')
    }
    const food = foods.find(item => economy.isOpen(item) && distance(player.pos, map.counters[item]) < config.reach.stall)
    if (!food) return
    const counter = stalls[food]
    const { tray } = player
    const full = tray.length >= economy.stat('capacity')
    // An expired order can leave an unwanted item in the last slot.
    // Swap it only when a new order needs the other food and nothing on the tray matches.
    if (full) {
      const needs = this.customers.orders.flatMap(g => g.remaining)
      if (!needs.includes(food) || tray.some(item => needs.includes(item))) return
    }
    if (!helpers.includes(food)) {
      counter.prepare(dt)
      if (counter.phase === 'cook') this.audio.play('bubble')
    }
    return food
  }

  private deliver = (guest: Order, tray: Food[]) => {
    const sale = this.customers.deliver(guest, tray)
    if (!sale) return
    this.audio.play('serve')
    if (!sale.amount) return
    this.audio.play('happy')
    this.audio.play('coins')
    this.assets.sale(this.map.tables[guest.seat], sale.amount, sale.bonus)
  }

  private service(dt: number) {
    const { player, customers, waiters, economy, map, stalls } = this
    const food = this.prepare(dt)
    if (player.tray.length) {
      const guest = customers.orders.find(g => distance(player.pos, map.tables[g.seat]) <= config.reach.table)
      if (guest) this.deliver(guest, player.tray)
    }
    if (waiters.crew.length) {
      waiters.update(dt, map, customers.orders, stalls, economy.progress.helpers, this.deliver)
    }
    // Leave a reserved dish on the counter until its waiter arrives.
    if (food && !waiters.collecting(food) && stalls[food].take()) {
      if (player.tray.length >= economy.stat('capacity')) player.tray.shift()
      player.tray.push(food)
      this.audio.play('pickup')
    }
  }

  get purchaseTime() {
    return skills.some(key => key === this.buying) ? config.time.upgrade : config.time.purchase
  }

  private shop(dt: number) {
    const { economy, player } = this
    const items: Upgrade[] = ['table','drinks','skewers',...skills]
    const pad = items.find(item => economy.cost(item) !== undefined && distance(this.pad(item), player.pos) < config.reach.pad)
    if (pad !== this.boughtHere) this.boughtHere = undefined
    const buying = pad && pad !== this.boughtHere && economy.canBuy(pad) ? pad : undefined
    if (this.buying !== buying) this.buyTime = 0
    this.buying = buying
    if (!buying) return
    this.buyTime += dt
    if (this.buyTime < this.purchaseTime) return
    const pos = this.pad(buying)
    if (!economy.purchase(buying)) return
    if (buying === 'waiters') this.waiters.hire(this.map, true)
    if (buying === 'table') player.pos = point(pos.x - config.reach.serveOffset, pos.y)
    this.assets.purchase(buying, pos)
    this.audio.play('purchase')
    this.boughtHere = buying
    this.buying = undefined
    this.buyTime = 0
  }

  update(_time: number, delta: number) {
    if (!this.paused) {
      const dt = Math.min(delta / 1000, config.time.maxFrame)
      this.elapsed += dt
      const wasNight = this.economy.night
      this.economy.tick(dt)
      if (!wasNight && this.economy.night) this.audio.play('rush')
      this.audio.update(this.economy.night)
      const k = this.keys
      const foot = Math.floor(this.player.motion.stride * 2)
      this.player.move(dt, this.map, point(
        Number(k.RIGHT.isDown || k.D.isDown) - Number(k.LEFT.isDown || k.A.isDown),
        Number(k.DOWN.isDown || k.S.isDown) - Number(k.UP.isDown || k.W.isDown)
      ), this.economy.progress.tables, this.economy.stat('speed'),
        this.edgeDrag ? this.cameraView.toWorld(this.edgeDrag) : this.drag)
      if (foot !== Math.floor(this.player.motion.stride * 2)) this.audio.play('step')
      this.customers.update(dt, this.map)
      if (this.customers.exits.some(exit => exit.sad && exit.age === 0)) this.audio.play('unhappy')
      this.service(dt)
      this.shop(dt)
      this.cameraView.follow(this.map, this.player.pos, dt)
    }
    this.assets.draw()
  }
}
