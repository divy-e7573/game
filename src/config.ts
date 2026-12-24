// Time in seconds, positions in world units, upgrade costs indexed by current level.
export type Point = { x: number, y: number }
export const point = (x: number, y: number): Point => ({ x, y })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const foods = ['noodles', 'drink', 'skewer'] as const
export type Food = typeof foods[number]
export const stallUnlocks = { noodles: undefined, drink: 'drinks', skewer: 'skewers' } as const

export const config = {
  price: { table: [50, 100, 150], drinks: 200, skewers: 400 },
  helperCost: 100,
  pay: { noodles: 10, drink: 18, skewer: 35, combo: 8 },
  upgrades: {
    speed: { label: 'Move speed', costs: [45, 90, 165], values: [290, 330, 375, 425] },
    capacity: { label: 'Carry limit', costs: [60, 120, 190], values: [1, 2, 3, 4] },
    waiters: { label: 'Hire waiter', costs: [100, 200, 300] }
  },
  retiredCosts: { cooking: [50, 100, 175, 265], speed: 260, capacity: 280 },
  speed: { customer: 205, waiter: 285 },
  day: { duration: 65, queue: 2, arrive: 4.6, pay: 1 },
  night: { duration: 50, queue: 4, arrive: 1.65, pay: 1.5 },
  // Only recipes whose counters are open enter the rotation.
  menu: [['skewer'], ['drink'], ['noodles','drink'], ['noodles'], ['drink','skewer'],
    ['drink'], ['noodles'], ['skewer','noodles'], ['drink','noodles']],
  time: {
    gather: 0.55, cook: 1.15, mix: 0.85, grill: 1.55, eat: 4.5, lighting: 8,
    patience: 32, queuePatience: 48, purchase: 0.4, upgrade: 0.65,
    popup: 1.35, step: 0.29, bob: 1.2, steam: 1.7, maxFrame: 0.08,
    breathe: 2.25, blink: 3.35, blinkLength: 0.16, settle: 0.11,
    cheer: 1.2, exit: 1.48, walkIn: 1.05, sway: 3.8, flicker: 0.85,
    drift: 11, flutter: 2.7, coinFlight: 0.67, coinDelay: 0.09, pop: 0.47
  },
  audio: {
    key: 'lantern-alley.audio.v1',
    master: .68, effects: .78, music: .22, nightMusic: .25, maxVoices: 32,
    loopSeconds: 48, encoderDelay: 1105 / 48000, transition: 3, fade: .12,
    shelfHz: 1750, dayShelfDb: -2.5,
    bubbleRadius: 300, bubbleInterval: .34, bubbleJitter: .26,
    reactionDelay: .14, stepCooldown: .20, reactionCooldown: .65
  },
  reach: { stall: 84, hire: 165, table: 96, pad: 72, tableBody: 58, serveOffset: 83, tableCenter: 19 },
  controls: {
    counterWidth: 135, seatWidth: 118, seatAbove: 154, seatBelow: 20,
    dragStop: 2, motionThreshold: 0.1, turnThreshold: 0.15, pauseRadius: 38
  },
  camera: {
    portraitRatio: 1.07, landscape: point(1060,760), portrait: point(560,880),
    follow: 6.5, focusY: .62, edge: 60, arrowReach: 42, pixelRatio: 2, touchRatio: 1.5, maxPixels: 2304
  },
  world: {
    width: 2520, height: 1340, left: -1080, right: 1080, top: 365, bottom: 1120,
    stall: point(-212,420), drinks: point(-570,420), skewers: point(-928,420),
    tables: [point(214,408), point(225,678), point(615,535), point(626,805)],
    start: point(-48,495), speed: point(-275,963), capacity: point(0,963), waiters: point(275,963),
    waiterPosts: [point(-122,682), point(-240,682), point(-358,682)],
    pickupOffset: point(65,42), aisle: [point(108,517), point(412,517)],
    queueStart: point(385,310), queueSpacing: point(140,-5), chairOffset: 53, entrance: point(1135,290)
  },
  saveKey: 'lantern-alley.v1'
} as const

export type Skill = keyof typeof config.upgrades
export type Stat = Exclude<Skill, 'waiters'>
export type Upgrade = Skill | keyof typeof config.price
export const skills = Object.keys(config.upgrades) as Skill[]
export const cycleLength = config.day.duration + config.night.duration

// Screen size changes the visible rectangle, never world positions.
export function layout(width: number, height: number) {
  const portrait = width / height < config.camera.portraitRatio
  const view = portrait ? config.camera.portrait : config.camera.landscape
  const world = config.world
  const scale = Math.max(width/world.width, height/world.height, Math.min(width/view.x, height/view.y))
  const line = Array.from({length: Math.max(config.day.queue,config.night.queue)}, (_,i) =>
    point(world.queueStart.x + i*world.queueSpacing.x, world.queueStart.y + i*world.queueSpacing.y))
  const counters = { noodles: world.stall, drink: world.drinks, skewer: world.skewers }
  return { ...world, counters, line, portrait, w: width/scale, h: height/scale, scale }
}
export type Layout = ReturnType<typeof layout>
