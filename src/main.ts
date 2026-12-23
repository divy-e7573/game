import { CANVAS, Game, Scale } from 'phaser'
import { Market } from './market'

function screenSize() {
  const density = Math.min(window.devicePixelRatio || 1, 2, 2304 / Math.max(innerWidth, innerHeight))
  return { width: Math.round(innerWidth * density), height: Math.round(innerHeight * density) }
}

const game = new Game({
  type: CANVAS,
  parent: 'game',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH, ...screenSize() },
  banner: false,
  audio: { noAudio: true },
  scene: Market
})

window.addEventListener('resize', () => {
  const { width, height } = screenSize()
  game.scale.setGameSize(width, height)
})
