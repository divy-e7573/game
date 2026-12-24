import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runnerImport } from 'vite'

const { module: { Economy } } = await runnerImport('./src/economy.ts')
const { module: { Customers } } = await runnerImport('./src/customers.ts')
const { module: { FollowCamera } } = await runnerImport('./src/camera.ts')
const { module: { config, foods, layout, skills } } = await runnerImport('./src/config.ts')
const { module: { Stall } } = await runnerImport('./src/stalls.ts')
const { module: { Helpers } } = await runnerImport('./src/helper.ts')
const { module: { Waiters } } = await runnerImport('./src/waiters.ts')
const { module: { Player } } = await runnerImport('./src/player.ts')

function game(snapshot = {}) {
  let raw = JSON.stringify(snapshot)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => raw, setItem: (key, value) => {
      assert.equal(key, 'lantern-alley.v1')
      raw = value
    }
  } })
  return new Economy()
}

test('legacy progress, independent drink unlock and reload', () => {
  const economy = game({ cash: 300, table: true, helper: true })
  assert.deepEqual(economy.progress.levels, { speed: 0, capacity: 0, waiters: 0 })
  assert.equal(economy.purchase('drinks'), true)
  assert.equal(economy.purchase('drinks'), false)
  const saved = new Economy().progress
  assert.equal(saved.cash, 100)
  assert.equal(saved.tables, 2)
  assert.deepEqual(saved.helpers, ['noodles'])
  assert.ok(saved.drinks)
  assert.equal(game({ cash: 199 }).purchase('drinks'), false)
  assert.equal(game({ cash: 200 }).purchase('drinks'), true)
})

test('legacy saves retain staff and recover retired upgrade costs once', () => {
  const economy = game({ cash: 7, table: true, helper: true, levels: {speed:4,capacity:4,cooking:3} })
  assert.deepEqual(economy.progress.levels, {speed:3,capacity:3,waiters:0})
  assert.deepEqual(economy.progress.helpers,['noodles'])
  assert.equal(economy.progress.cash,7+260+280+50+100+175)
  economy.persist()
  assert.deepEqual(new Economy().progress,economy.progress)
})

test('stall helpers and waiter hires have independent prices, limits and saves', () => {
  assert.equal(game({cash:100}).hireHelper('noodles'),false)
  assert.equal(game({cash:99,table:true}).hireHelper('noodles'),false)
  assert.equal(game({cash:99}).purchase('waiters'),false)
  const economy = game({cash:300,tables:2,drinks:true})
  assert.equal(economy.hireHelper('skewer'),false)
  assert.equal(economy.hireHelper('drink'),true)
  assert.equal(economy.hireHelper('drink'),false)
  assert.equal(economy.progress.cash,200)
  assert.equal(economy.hireHelper('noodles'),true)
  assert.equal(economy.level('waiters'),0)
  assert.equal(economy.progress.cash,100)
  assert.equal(economy.purchase('waiters'),true)
  const saved = new Economy()
  assert.equal(saved.progress.cash,0)
  assert.equal(saved.level('waiters'),1)
  assert.deepEqual(saved.progress.helpers,['noodles','drink'])
  const stalls = Object.fromEntries(foods.map(food=>[food,new Stall(food)]))
  new Helpers().update(5,economy.progress.helpers,stalls)
  assert.equal(stalls.noodles.take(),true)
  assert.equal(stalls.drink.take(),true)
  assert.equal(stalls.skewer.take(),false)
})

function service(snapshot, count) {
  const map = layout(1280,760)
  const economy = game({ cash:0, ...snapshot })
  const customers = new Customers(map,economy)
  const helpers = new Helpers(), waiters = new Waiters()
  const stalls = Object.fromEntries(foods.map(food => [food, new Stall(food)]))
  const sales = []
  for (let i=0; i<count; i++) waiters.hire(map)
  function tick(frames) {
    for (let i=0;i<frames;i++) {
      customers.update(1/60,map)
      helpers.update(1/60,economy.progress.helpers,stalls)
      waiters.update(1/60,map,customers.orders,stalls,economy.progress.helpers,(guest,tray)=>{
        const sale = customers.deliver(guest,tray)
        assert.ok(sale)
        if (sale.amount) sales.push({id:guest.id,...sale})
      })
    }
  }
  return { map, customers, economy, stalls, waiters, sales, tick }
}

test('three waiters collect all foods, share combos, and pay once per customer', () => {
  const { customers,waiters,sales,tick } = service({tables:4,drinks:true,skewers:true,helpers:foods},3)
  const initial = customers.orders
  tick(1)
  assert.deepEqual(waiters.crew.map(w=>w.job.food),['skewer','drink','noodles'])
  tick(60*15)
  assert.equal(new Set(sales.map(s=>s.id)).size,sales.length)
  assert.deepEqual(initial.map(g=>sales.find(s=>s.id===g.id)?.amount),[35,18,36,10])
  assert.ok(sales.find(s=>s.id===initial[2].id).bonus)
})

test('without a cook, a waiter takes a real prepared dish and serves it during rush', () => {
  const { waiters,stalls,economy,tick } = service({clock:config.day.duration},1)
  tick(180)
  assert.equal(waiters.crew[0].job,undefined)
  assert.equal(economy.progress.cash,0)
  stalls.noodles.prepare(config.time.gather + config.time.cook)
  tick(1)
  assert.equal(waiters.collecting('noodles'),true)
  tick(60)
  assert.deepEqual(waiters.crew[0].tray,['noodles'])
  assert.equal(stalls.noodles.elapsed,0)
  tick(120)
  assert.equal(economy.progress.cash,15)
})

test('manual delivery wins a race and the waiter redirects the dish to another table', () => {
  const { customers,waiters,stalls,economy,tick } = service({tables:2},1)
  const [first,second] = customers.orders
  stalls.noodles.prepare(3)
  tick(60)
  assert.deepEqual(waiters.crew[0].tray,['noodles'])
  assert.equal(customers.deliver(first,['noodles']).amount,10)
  assert.equal(customers.deliver(first,['noodles']),undefined)
  tick(1)
  assert.equal(waiters.crew[0].job.guest,second)
  tick(120)
  assert.ok(second.eating>0)
  assert.equal(economy.progress.cash,20)
})

test('a customer leaving mid-delivery cancels the reservation without a payout', () => {
  const { customers,waiters,stalls,economy,tick } = service({},1)
  const [first] = customers.orders
  stalls.noodles.prepare(3)
  tick(60)
  assert.deepEqual(waiters.crew[0].tray,['noodles'])
  first.patience=0
  tick(1)
  assert.equal(waiters.crew[0].job,undefined)
  assert.equal(customers.deliver(first,['noodles']),undefined)
  tick(180)
  assert.equal(economy.progress.cash,0)
})

test('each table seats a customer, is reachable, and remains open on reload', () => {
  const map = layout(390,844)
  const economy = game({cash:500})
  const queue = new Customers(map,economy)
  for (const price of [50,100,150]) {
    assert.equal(economy.cost('table'),price)
    assert.ok(economy.purchase('table'))
    for(let i=0;i<300;i++) queue.update(1/60,map)
    assert.equal(queue.orders.length,economy.progress.tables)
  }
  assert.equal(economy.purchase('table'),false)
  assert.equal(new Economy().progress.tables,4)
  assert.equal(economy.progress.cash,200)
  for(const guest of queue.orders) {
    const table = map.tables[guest.seat]
    assert.deepEqual(guest.pos,{x:table.x,y:table.y-map.chairOffset})
    const player = new Player(map)
    player.pos = {...map.skewers}
    for (let i=0;i<480;i++) player.move(1/60,map,{x:0,y:0},4,economy.stat('speed'),guest.pos)
    assert.ok(Math.hypot(player.pos.x-table.x,player.pos.y-table.y)<config.reach.table)
  }
})

test('orders respect unlocks and seated customers keep their original request', () => {
  const map = layout(1366,768)
  const economy = game({ cash: 300, table: true })
  const queue = new Customers(map,economy)
  for (const guest of queue.orders) assert.deepEqual(guest.order,['noodles'])
  economy.purchase('drinks')
  for (const guest of queue.orders) assert.deepEqual(guest.order,['noodles'])
  const open = new Customers(map,economy)
  assert.ok(open.orders.some(g => g.order.length === 2))
  assert.ok(open.orders.some(g => g.order.length === 1 && g.order.includes('drink')))
  assert.equal(economy.sell(['drink']).amount,18)
  assert.deepEqual(economy.sell(['drink','noodles']), { amount: 36, bonus: true })
})

test('skewers cost 400, sell for 35, and do not require the drinks stall', () => {
  assert.equal(game({cash:399}).purchase('skewers'),false)
  const economy = game({cash:400,tables:4})
  assert.ok(economy.purchase('skewers'))
  assert.equal(economy.progress.cash,0)
  assert.ok(new Economy().progress.skewers)
  const customers = new Customers(layout(1366,768),economy)
  assert.ok(customers.orders.some(g=>g.order.includes('skewer')))
  assert.ok(customers.orders.every(g=>!g.order.includes('drink')))
  assert.deepEqual(economy.sell(['skewer']),{amount:35,bonus:false})
  assert.deepEqual(economy.sell(['skewer','noodles']),{amount:53,bonus:true})
  economy.tick(config.day.duration)
  assert.equal(economy.sell(['skewer']).amount,53)
})

test('all three upgrade tracks cap at three levels and persist', () => {
  let balance = 5000
  const economy = game({cash:balance,tables:2,drinks:true,skewers:true,helpers:foods})
  assert.deepEqual(skills,['speed','capacity','waiters'])
  assert.equal(economy.level('waiters'),0)
  for (const key of skills) {
    assert.equal(config.upgrades[key].costs.length,3)
    for (const cost of config.upgrades[key].costs) {
      const before = economy.level(key)
      assert.equal(economy.purchase(key),true)
      assert.equal(economy.level(key),before+1)
      balance -= cost
      assert.equal(economy.progress.cash,balance)
    }
    assert.equal(economy.purchase(key),false)
    assert.equal(new Economy().level(key),3)
  }
  assert.deepEqual(new Economy().progress.helpers,foods)
  for (const item of foods) {
    const stall = new Stall(item)
    stall.prepare(config.time.gather+config.time.grill)
    assert.equal(stall.take(),true)
    assert.equal(stall.take(),false)
  }
})

test('twilight, rush queue, night payouts and wrap to day', () => {
  const map = layout(390,844)
  const economy = game({ cash: 0, drinks: true })
  const queue = new Customers(map,economy)
  const dayCount = queue.guests.length
  assert.equal(economy.darkness,0)
  economy.tick(config.day.duration-config.time.lighting/2)
  assert.equal(economy.darkness,.5)
  economy.tick(config.time.lighting/2)
  assert.equal(economy.darkness,1)
  assert.equal(economy.night,true)
  for(let i=0;i<300;i++) queue.update(1/60,map)
  assert.ok(queue.guests.length>dayCount)
  assert.equal(economy.sell(['drink']).amount,27)
  assert.equal(economy.sell(['noodles','drink']).amount,54)
  economy.tick(config.night.duration)
  assert.equal(economy.night,false)
  assert.equal(economy.darkness,0)
})

test('bounded, time-based camera and invertible controls in both orientations', () => {
  for(const map of [layout(1366,768),layout(390,844)]) {
    const camera = new FollowCamera()
    camera.follow(map,map.start)
    const before = {...camera.scroll}
    camera.follow(map,map.waiters,1/60)
    assert.ok(camera.scroll.x>before.x && camera.scroll.x<map.waiters.x)
    assert.ok(camera.scroll.y>before.y && camera.scroll.y<map.waiters.y)
    for (const pos of [...Object.values(map.counters),...map.tables,map.waiters,map.speed]) {
      camera.follow(map,pos)
      assert.ok(Math.abs(camera.scroll.x) <= (map.width-map.w)/2)
      assert.ok(camera.scroll.y>=0 && camera.scroll.y<=map.height-map.h)
      assert.deepEqual(camera.toWorld(camera.toScreen(pos)),pos)
    }
  }
})
