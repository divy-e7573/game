import { clamp, config, point, type Layout, type Point } from './config'

// The canvas uses a centered horizontal axis. scroll.y is the top of the view.
export class FollowCamera {
  scroll = point(0, 0)

  follow(map: Layout, player: Point, dt?: number) {
    const limit = (map.width - map.w) / 2
    const x = clamp(player.x, -limit, limit)
    const y = clamp(player.y - map.h * config.camera.focusY, 0, map.height - map.h)
    const blend = dt === undefined ? 1 : 1 - Math.exp(-config.camera.follow * dt)
    this.scroll.x += (x - this.scroll.x) * blend
    this.scroll.y += (y - this.scroll.y) * blend
  }

  toWorld(screen: Point) {
    return point(screen.x + this.scroll.x, screen.y + this.scroll.y)
  }

  toScreen(world: Point) {
    return point(world.x - this.scroll.x, world.y - this.scroll.y)
  }
}
