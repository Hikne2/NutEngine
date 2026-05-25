import { Vec2, clamp, len, lerp } from "./Math"
import { WorldBounds } from "./World"

export type Camera = {
  pos: Vec2
  smooth: number
  shake: number
  angle: number
  zoom: number
  update(target: Vec2, vel: Vec2, world: WorldBounds): void
  apply(): void
  screenToWorld(x: number, y: number): Vec2
}

export function createCamera(): Camera {
  return {
    pos: { x: 0, y: 0 },
    smooth: 0.08,
    shake: 0,

    angle: 0,
    zoom: 1.14,

    update(this: Camera, target: Vec2, vel: Vec2, world: WorldBounds): void {
      this.pos.x += (target.x - this.pos.x) * this.smooth
      this.pos.y += (target.y - this.pos.y) * this.smooth

      if (this.shake > 0) this.shake *= 0.85

      const speed = len(vel)
      const targetZoom = 1.14 + clamp(speed / 20, 0, 1) * 0.08
      this.zoom = lerp(this.zoom, targetZoom, 0.12)

      const targetAngle = clamp(vel.x / 30, -1, 1) * 0.06
      this.angle = lerp(this.angle, targetAngle, 0.10)

      const halfW = (game.width / 2) / this.zoom
      const halfH = (game.height / 2) / this.zoom

      if (world.width > halfW * 2) {
        this.pos.x = clamp(this.pos.x, halfW, world.width - halfW)
      } else {
        this.pos.x = world.width / 2
      }

      if (world.height > halfH * 2) {
        this.pos.y = clamp(this.pos.y, halfH, world.height - halfH)
      } else {
        this.pos.y = world.height / 2
      }
    },

    apply(this: Camera): void {
      const sx = (Math.random() - 0.5) * this.shake
      const sy = (Math.random() - 0.5) * this.shake

      gfx.translate(game.width / 2 + sx, game.height / 2 + sy)
      gfx.rotate(this.angle)
      gfx.scale(this.zoom, this.zoom)
      gfx.translate(-this.pos.x, -this.pos.y)
    },

    screenToWorld(this: Camera, x: number, y: number): Vec2 {
      const cx = game.width / 2
      const cy = game.height / 2

      const dx = x - cx
      const dy = y - cy

      const c = Math.cos(this.angle)
      const s = Math.sin(this.angle)

      const wx = (c * dx + s * dy) / this.zoom + this.pos.x
      const wy = (-s * dx + c * dy) / this.zoom + this.pos.y

      return { x: wx, y: wy }
    }
  }
}
