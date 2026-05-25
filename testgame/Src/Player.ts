import { vec2, Vec2, normMov, clamp, len, lerp } from "./Math"
import { KeyMap } from "./Input"
import { spawnParticle } from "./Particles"
import { Camera } from "./Camera"
import { Wall, canDashTo, clampToWorld, moveWithCollisions } from "./World"

export type Player = {
  pos: Vec2
  vel: Vec2
  size: number
  speed: number
  accel: number
  friction: number
  hp: number
  invuln: number
  dashing: boolean
  dashTime: number
  dashCooldown: number
  dashSpeed: number
  lastDir: Vec2
  scaleX: number
  scaleY: number
  update(ctx: PlayerCtx): void
  drawBody(): void
  drawHud(): void
  draw(): void
  center(): Vec2
  hurt(amount: number, knockback: Vec2): void
}

export type PlayerCtx = {
  keys: KeyMap
  camera: { shake: number }
  walls: Wall[]
  world: { width: number; height: number }
  dt: number
}

export function createPlayer(): Player {
  return {
    pos: vec2(200, 200),
    vel: vec2(),

    size: 20,
    speed: 10,
    accel: 1.5,
    friction: 0.9,

    hp: 5,
    invuln: 0,

    dashing: false,
    dashTime: 0,
    dashCooldown: 0,
    dashSpeed: 25,

    lastDir: vec2(1, 0),

    scaleX: 1,
    scaleY: 1,

    update(this: Player, ctx: PlayerCtx): void {
      if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - ctx.dt)

      let dir: Vec2 = vec2()

      if (ctx.keys["arrowup"]) dir.y -= 1
      if (ctx.keys["arrowdown"]) dir.y += 1
      if (ctx.keys["arrowleft"]) dir.x -= 1
      if (ctx.keys["arrowright"]) dir.x += 1
      if (ctx.keys["keyw"]) dir.y -= 1
      if (ctx.keys["keys"]) dir.y += 1
      if (ctx.keys["keya"]) dir.x -= 1
      if (ctx.keys["keyd"]) dir.x += 1

      dir = normMov(dir)

      if (dir.x || dir.y) this.lastDir = dir

      if (ctx.keys["space"] && this.dashCooldown <= 0 && !this.dashing) {
        this.dashing = true
        this.dashTime = 8
        this.dashCooldown = 25

        ctx.camera.shake = 8

        for (let i = 0; i < 12; i++) {
          spawnParticle(
            this.pos.x,
            this.pos.y,
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 6,
            20,
            "white"
          )
        }
      }

      if (this.dashing) {
        const dashTarget = vec2(
          this.pos.x + this.lastDir.x * this.dashSpeed,
          this.pos.y + this.lastDir.y * this.dashSpeed
        )

        if (canDashTo(dashTarget, this.size, ctx.walls)) {
          const clamped = clampToWorld(dashTarget, this.size, ctx.world)
          this.pos.x = clamped.x
          this.pos.y = clamped.y
        } else {
          // Small bounce if dash hits a thick wall
          this.vel.x *= -0.35
          this.vel.y *= -0.35
        }

        this.dashTime--

        if (this.dashTime <= 0) this.dashing = false
      } else {
        this.vel.x += dir.x * this.accel
        this.vel.y += dir.y * this.accel

        const sp = Math.sqrt(this.vel.x ** 2 + this.vel.y ** 2)
        if (sp > this.speed) {
          this.vel.x = (this.vel.x / sp) * this.speed
          this.vel.y = (this.vel.y / sp) * this.speed
        }

        const newPos = vec2(
          this.pos.x + this.vel.x,
          this.pos.y + this.vel.y
        )

        moveWithCollisions(this, newPos, ctx.walls, this.size, ctx.world)

        this.vel.x *= this.friction
        this.vel.y *= this.friction
      }

      if (this.dashCooldown > 0) this.dashCooldown--

      // Squash & stretch based on velocity (not input)
      const speed = len(this.vel)
      const stretch = 1 + clamp(speed / 18, 0, 1) * 0.55
      const squash = 1 / Math.sqrt(stretch)

      let targetX = squash
      let targetY = squash
      if (Math.abs(this.vel.x) >= Math.abs(this.vel.y)) {
        targetX = stretch
        targetY = squash
      } else {
        targetX = squash
        targetY = stretch
      }

      this.scaleX = lerp(this.scaleX, targetX, 0.18)
      this.scaleY = lerp(this.scaleY, targetY, 0.18)
    },

    drawBody(this: Player): void {
      gfx.save()

      gfx.translate(
        this.pos.x + this.size / 2,
        this.pos.y + this.size / 2
      )

      gfx.scale(this.scaleX, this.scaleY)

      const flashing = this.invuln > 0 && Math.floor(this.invuln * 25) % 2 === 0
      gfx.fillStyle = flashing ? "white" : "pink"
      gfx.fillRect(
        -this.size / 2,
        -this.size / 2,
        this.size,
        this.size
      )

      gfx.restore()
    },

    drawHud(this: Player): void {
      gfx.save()
      gfx.resetTransform()
      gfx.globalAlpha = 0.85
      gfx.fillStyle = "rgba(0,0,0,0.45)"
      gfx.fillRect(14, 14, 140, 14)
      gfx.fillStyle = "#ff4d6d"
      gfx.fillRect(14, 14, 28 * clamp(this.hp, 0, 5), 14)
      gfx.restore()
    },

    draw(this: Player): void {
      this.drawBody()
      this.drawHud()
    },

    center(this: Player): Vec2 {
      return vec2(this.pos.x + this.size / 2, this.pos.y + this.size / 2)
    },

    hurt(this: Player, amount: number, knockback: Vec2): void {
      if (this.invuln > 0) return
      this.hp = Math.max(0, this.hp - amount)
      this.invuln = 0.7
      this.vel.x += knockback.x
      this.vel.y += knockback.y
    }
  }
}
