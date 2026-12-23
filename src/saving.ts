import { config } from './config'

export type Progress = { cash: number, table: boolean, helper: boolean }

export function load(): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(config.saveKey) ?? 'null')
    if (data && Number.isSafeInteger(data.cash) && data.cash >= 0) {
      const table = data.table === true
      return { cash: data.cash, table, helper: table && data.helper === true }
    }
  } catch { /* A corrupt or blocked save should never prevent play. */ }
  return { cash: 0, table: false, helper: false }
}

export function save(progress: Progress) {
  try {
    localStorage.setItem(config.saveKey, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}
