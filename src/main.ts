import { CANVAS, Game, Scale } from 'phaser'
import { Market } from './market'
import { config } from './config'

function screenSize() {
  // Bound the fill cost of the two canvas layers on high-DPI phones.
  const camera = config.camera
  const limit = matchMedia('(pointer: coarse)').matches ? camera.touchRatio : camera.pixelRatio
  const density = Math.min(window.devicePixelRatio || 1, limit, camera.maxPixels / Math.max(innerWidth, innerHeight))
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
