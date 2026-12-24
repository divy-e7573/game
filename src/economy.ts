import { config, cycleLength, foods, stallUnlocks, type Food, type Skill, type Stat, type Upgrade } from './config'
import { load, save } from './saving'

export class Economy {
  progress = load()
  saved = true

  get night() { return this.progress.clock >= config.day.duration }
  get phase() { return this.night ? config.night : config.day }
  get remaining() { return (this.night ? cycleLength : config.day.duration) - this.progress.clock }
  get darkness() {
    const t = Math.min(1, this.remaining / config.time.lighting)
    const smooth = t * t * (3 - 2*t)
    return this.night ? smooth : 1 - smooth
  }

  tick(dt: number) {
    const before = this.night
    this.progress.clock = (this.progress.clock + dt) % cycleLength
    if (before !== this.night) this.persist(true)
  }

  persist(clockOnly = false) { this.saved = save(this.progress, clockOnly) }

  stat(skill: Stat) {
    return config.upgrades[skill].values[this.progress.levels[skill]]
  }

  level(skill: Skill) {
    return skill === 'recruiter' ? this.progress.helpers.length : this.progress.levels[skill]
  }

  isOpen(food: Food) {
    const unlock = stallUnlocks[food]
    return !unlock || this.progress[unlock]
  }

  needsHelper(food: Food) {
    return this.progress.tables >= 2 && this.isOpen(food) && !this.progress.helpers.includes(food)
  }

  get nextHire() { return foods.find(food => this.needsHelper(food)) }

  cost(item: Upgrade): number | undefined {
    if (item === 'table') return config.price.table[this.progress.tables - 1]
    if (item === 'drinks' || item === 'skewers') return this.progress[item] ? undefined : config.price[item]
    if (item === 'recruiter' && !this.nextHire) return
    return config.upgrades[item].costs[this.level(item)]
  }

  canBuy(item: Upgrade) {
    const cost = this.cost(item)
    return cost !== undefined && this.progress.cash >= cost
  }

  purchase(item: Upgrade, station?: Food) {
    const cost = this.cost(item)
    if (cost === undefined || this.progress.cash < cost) return false
    if (item === 'recruiter') {
      const food = station ?? this.nextHire
      if (!food || !this.needsHelper(food)) return false
      this.progress.helpers.push(food)
    } else if (item === 'table') this.progress.tables++
    else if (item === 'drinks' || item === 'skewers') this.progress[item] = true
    else this.progress.levels[item]++
    this.progress.cash -= cost
    this.persist()
    return true
  }

  sell(order: Food[]) {
    const bonus = order.length === 2 && order[0] !== order[1] && order.every(food => this.isOpen(food))
    const base = order.reduce((total, food) => total + config.pay[food], 0)
    const amount = Math.round((base + (bonus ? config.pay.combo : 0)) * this.phase.pay)
    this.progress.cash += amount
    this.persist()
    return { amount, bonus }
  }
}
