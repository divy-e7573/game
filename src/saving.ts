import { config, cycleLength, foods, stallUnlocks, type Food, type Skill } from './config'

export type Progress = {
  cash: number, tables: number, helpers: Food[], drinks: boolean, skewers: boolean,
  levels: Record<Skill, number>, clock: number
}

let lastSave: string | null

export type AudioPreferences = { effects: boolean, music: boolean }

// Keep audio independent of the progress snapshot and its cross-tab clock checks.
export function loadAudio(): AudioPreferences {
  try {
    const data = JSON.parse(localStorage.getItem(config.audio.key) ?? 'null')
    return { effects: data?.effects !== false, music: data?.music !== false }
  } catch {
    return { effects: true, music: true }
  }
}

export function saveAudio(settings: AudioPreferences) {
  try {
    localStorage.setItem(config.audio.key, JSON.stringify(settings))
  } catch { /* Retain the settings for this session if storage is blocked. */ }
}

export function load(): Progress {
  const progress: Progress = {
    cash: 0, tables: 1, helpers: [], drinks: false, skewers: false, clock: 0,
    levels: { speed: 0, capacity: 0, waiters: 0 }
  }
  try {
    lastSave = localStorage.getItem(config.saveKey)
    const data = JSON.parse(lastSave ?? 'null')
    if (!data || !Number.isSafeInteger(data.cash) || data.cash < 0) return progress
    progress.cash = data.cash
    progress.tables = Number.isInteger(data.tables) && data.tables >= 1 && data.tables <= config.world.tables.length
      ? data.tables : data.table === true ? 2 : 1
    progress.drinks = data.drinks === true
    progress.skewers = data.skewers === true
    if (progress.tables >= 2) {
      const roster = Array.isArray(data.helpers) ? data.helpers : data.helper === true ? ['noodles'] : []
      progress.helpers = foods.filter(food => {
        const unlock = stallUnlocks[food]
        return roster.includes(food) && (!unlock || progress[unlock])
      })
    }
    const waiters = data.levels?.waiters
    if (Number.isInteger(waiters) && waiters >= 0 && waiters <= config.upgrades.waiters.costs.length)
      progress.levels.waiters = waiters
    if (Number.isFinite(data.clock) && data.clock >= 0) progress.clock = data.clock % cycleLength
    // Refund removed levels once. The next snapshot contains only the retained upgrades.
    const retired = config.retiredCosts
    const cooking = data.levels?.cooking
    if (Number.isInteger(cooking) && cooking > 0 && cooking <= retired.cooking.length) {
      for (const cost of retired.cooking.slice(0, cooking)) progress.cash += cost
    }
    for (const key of ['speed','capacity'] as const) {
      const value = data.levels?.[key]
      const max = config.upgrades[key].costs.length
      if (!Number.isInteger(value) || value < 0 || value > max + 1) continue
      progress.levels[key] = Math.min(max, value)
      if (value > max) progress.cash += retired[key]
    }
  } catch { /* A corrupt or blocked save should never prevent play. */ }
  return progress
}

export function save(progress: Progress, clockOnly = false) {
  try {
    // A closing tab must not replace a newer save with an older snapshot.
    if (clockOnly && localStorage.getItem(config.saveKey) !== lastSave) return true
    const data = JSON.stringify(progress)
    localStorage.setItem(config.saveKey, data)
    lastSave = data
    return true
  } catch {
    return false
  }
}
