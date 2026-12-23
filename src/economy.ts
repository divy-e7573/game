import { config } from './config'
import { load, save } from './saving'

export type Upgrade = 'table' | 'helper'

export class Economy {
  progress = load()
  saved = true

  get next(): Upgrade | undefined {
    if (!this.progress.table) return 'table'
    if (!this.progress.helper) return 'helper'
  }

  sell() {
    this.progress.cash += config.price.bowl
    this.saved = save(this.progress)
  }

  purchase(item: Upgrade) {
    if (this.next !== item || this.progress.cash < config.price[item]) return false
    this.progress.cash -= config.price[item]
    this.progress[item] = true
    this.saved = save(this.progress)
    return true
  }
}
