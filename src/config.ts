// Time in seconds and distance in virtual street units.
export const config = {
  price: { bowl: 10, table: 50, helper: 150 },
  speed: { player: 290, customer: 205 },
  time: {
    gather: 0.55, cook: 1.15, eat: 4.5, arrive: 3.8,
    patience: 32, queuePatience: 48, purchase: 0.4,
    popup: 1.35, step: 0.29, bob: 1.2, steam: 1.7, maxFrame: 0.08
  },
  reach: { stall: 84, table: 96, pad: 72 },
  queueLength: 2,
  saveKey: 'lantern-alley.v1'
} as const

export type Point = { x: number, y: number }
export const point = (x: number, y: number): Point => ({ x, y })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function layout(width: number, height: number) {
  const portrait = width / height < 1.07
  const scale = Math.min(width / (portrait ? 560 : 1060), height / (portrait ? 880 : 760))
  const w = width / scale, h = height / scale
  const reach = portrait ? Math.min(1.2, h / 900) : 1
  const spread = portrait ? 1 : Math.min(w / 1150, 1.14)
  const p = (x: number, y: number) => point(x * spread, y * reach)
  const stall = portrait ? p(-98, 343) : p(-268, 383)
  const table = portrait ? p(124, 530) : p(167, 354)
  const extra = portrait ? p(125, 721) : p(190, 578)
  const hire = portrait ? p(-132, 721) : p(-266, 587)
  const line = portrait ? [p(200, 342), p(184, 224)] : [p(299, 285), p(403, 250)]
  const start = portrait ? p(-60, 546) : p(-45, 478)
  const left = portrait ? -244 : -445 * spread
  const right = -left
  const top = stall.y - 51, bottom = extra.y + 91
  return { portrait, w, h, scale, stall, table, extra, hire, line, start, left, right, top, bottom }
}
export type Layout = ReturnType<typeof layout>
