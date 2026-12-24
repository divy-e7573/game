import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runnerImport } from 'vite'

const { module: { MarketAudio } } = await runnerImport('./src/audio.ts')
const { module: { AdsService } } = await runnerImport('./src/ads.ts')
const { module: { playCue } } = await runnerImport('./src/effects.ts')
const { module: { MusicPlayer } } = await runnerImport('./src/music.ts')
const { module: { config } } = await runnerImport('./src/config.ts')

test('one local loop keeps its playhead across dusk and the music switch', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, arrayBuffer: async () => new ArrayBuffer(0)
  }))
  const level = {
    value: 0, cancelScheduledValues() {}, setValueAtTime() {},
    linearRampToValueAtTime(value) { this.value = value }
  }
  const output = { gain: level, connect() {}, disconnect() {} }
  const filter = { frequency: {}, gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} }
  let starts = 0
  const source = {
    connect: () => filter, start() { starts++ }, stop() {}, disconnect() {}
  }
  const player = new MusicPlayer({
    currentTime: 0, createGain: () => output, createBiquadFilter: () => filter,
    createBufferSource: () => source, decodeAudioData: async () => ({duration: 48})
  }, output)
  assert.equal(request.mock.callCount(),0)
  player.update(false)
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(source.loop)
  assert.equal(source.loopEnd-source.loopStart,48)
  assert.equal(level.value,config.audio.music)
  player.update(true)
  assert.equal(level.value,config.audio.nightMusic)
  player.mute()
  assert.equal(level.value,0)
  player.update(false)
  assert.equal(level.value,config.audio.music)
  assert.equal(starts,1)
  assert.equal(request.mock.callCount(),1)
  player.dispose()
})

test('all ten effects have bounded envelopes, including the delayed coin hits', () => {
  const hits = []
  const bus = { context: { currentTime: 10 }, voice: (...args) => hits.push(args) }
  for (const cue of ['step','bubble','pickup','serve','coins','purchase','happy','unhappy','click','rush']) {
    hits.length = 0
    playCue(bus,cue)
    assert.ok(hits.length > 0 && hits.length <= config.audio.maxVoices)
    assert.ok(hits.reduce((sum, hit) => sum + hit[5], 0) < 1)
    for (const [at, duration, , from, to, level] of hits) {
      assert.ok(at >= 10 && duration > 0 && from > 0 && to > 0 && level > 0)
    }
    if (cue === 'coins') assert.equal(hits[0][0],10 + config.time.coinFlight)
  }
})

test('activation, separate preferences, rate limiting and independent mute reasons', () => {
  const listeners = new Map()
  let raw = null, created = 0, context, master, started = 0
  const events = {
    addEventListener: (key, fn) => listeners.set(key,fn),
    removeEventListener: key => listeners.delete(key)
  }
  const param = () => ({
    value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}
  })
  class FakeContext {
    constructor() { created++; context = this }
    currentTime = 0
    state = 'suspended'
    createGain() {
      const gain = { context: this, gain: param(), connect() {}, disconnect() {} }
      master ??= gain
      return gain
    }
    createOscillator() {
      return {
        frequency: param(), start() { started++ }, stop() {}, disconnect() {},
        connect: node => node, setPeriodicWave() {}
      }
    }
    createPeriodicWave() {}
    async suspend() { this.state = 'suspended' }
    async resume() { this.state = 'running' }
    async close() { this.state = 'closed' }
  }
  globalThis.window = { ...events, AudioContext: FakeContext }
  globalThis.document = { ...events, hidden: false }
  globalThis.AudioContext = FakeContext
  Object.defineProperty(globalThis,'localStorage',{ configurable: true, value: {
    getItem: () => raw,
    setItem: (key,data) => { if (key === config.audio.key) raw = data }
  } })
  const audio = new MarketAudio()
  const ads = new AdsService(audio)
  audio.attach()
  audio.play('pickup')
  audio.update(true)
  listeners.get('pointerdown')({isTrusted:false})
  assert.equal(created,0)
  listeners.get('keydown')({isTrusted:true})
  listeners.get('pointerdown')({isTrusted:true})
  assert.equal(created,1)
  assert.equal(context.state,'running')
  audio.play('step')
  const first = started
  assert.ok(first>0)
  audio.play('step')
  assert.equal(started,first)
  context.currentTime++
  audio.play('step')
  assert.equal(started,first*2)
  audio.toggle('music')
  assert.deepEqual(new MarketAudio().settings,{music:false,effects:true})
  audio.toggle('effects')
  audio.play('click')
  assert.equal(started,first*2)
  assert.deepEqual(new MarketAudio().settings,{music:false,effects:false})
  audio.toggle('effects')

  ads.setAdMuted(true)
  audio.setPaused(true)
  ads.setAdMuted(false)
  assert.equal(master.gain.value,0)
  document.hidden = true
  listeners.get('visibilitychange')()
  audio.setPaused(false)
  assert.equal(context.state,'suspended')
  ads.setAdMuted(true)
  document.hidden = false
  listeners.get('visibilitychange')()
  audio.play('pickup')
  assert.equal(started,first*2)
  assert.equal(master.gain.value,0)
  ads.setAdMuted(false)
  assert.equal(context.state,'running')
  assert.equal(master.gain.value,config.audio.master)
  assert.deepEqual(audio.settings,{music:false,effects:true})
  audio.dispose()
  assert.equal(context.state,'closed')
  assert.equal(listeners.size,0)
})
