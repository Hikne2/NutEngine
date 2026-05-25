import { Vec2, vec2, len, norm, mul, clamp } from "./Math"
import { Wall, rectsOverlap } from "./World"

export type Bullet = {
  pos: Vec2
  vel: Vec2
  r: number
  life: number
  friendly: boolean
  damage: number
  color: string
}

export function spawnBullet(
  bullets: Bullet[],
  pos: Vec2,
  vel: Vec2,
  friendly: boolean,
  damage: number,
  color: string,
  r: number = 3,
  life: number = 2.0
): void {
  bullets.push({
    pos: vec2(pos.x, pos.y),
    vel,
    r,
    life,
    friendly,
    damage,
    color
  })
}

function bulletHitsWall(p: Vec2, r: number, walls: Wall[]): boolean {
  for (const w of walls) {
    if (w.warn) continue
    if (w.solid === false) continue
    if (rectsOverlap({ x: p.x - r, y: p.y - r }, { x: r * 2, y: r * 2 }, w.pos, w.size)) return true
  }
  return false
}

export function updateBullets(
  bullets: Bullet[],
  dt: number,
  walls: Wall[],
  world: { width: number; height: number }
): void {
  for (const b of bullets) {
    b.pos.x += b.vel.x * dt
    b.pos.y += b.vel.y * dt
    b.life -= dt

    if (b.pos.x < 0 || b.pos.y < 0 || b.pos.x > world.width || b.pos.y > world.height) {
      b.life = 0
      continue
    }

    if (bulletHitsWall(b.pos, b.r, walls)) {
      b.life = 0
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    if (bullets[i].life <= 0) bullets.splice(i, 1)
  }
}

export function drawBullets(bullets: Bullet[]): void {
  for (const b of bullets) {
    gfx.globalAlpha = clamp(b.life / 2.0, 0.15, 1)

    if (b.friendly) {
      const g = gfx.createRadialGradient(
        b.pos.x - b.r * 0.25,
        b.pos.y - b.r * 0.25,
        b.r * 0.2,
        b.pos.x,
        b.pos.y,
        b.r * 1.25
      )
      g.addColorStop(0, "rgba(255,255,255,0.95)")
      g.addColorStop(0.35, "rgba(255,200,80,0.95)")
      g.addColorStop(1, "rgba(255,70,0,0.05)")

      gfx.fillStyle = g
      gfx.beginPath()
      gfx.arc(b.pos.x, b.pos.y, b.r * 1.15, 0, Math.PI * 2)
      gfx.fill()
    } else {
      gfx.fillStyle = b.color
      gfx.beginPath()
      gfx.arc(b.pos.x, b.pos.y, b.r, 0, Math.PI * 2)
      gfx.fill()
    }
  }
  gfx.globalAlpha = 1
}

export function aimVector(from: Vec2, to: Vec2, speed: number): Vec2 {
  const dir = norm({ x: to.x - from.x, y: to.y - from.y })
  const v = mul(dir, speed)
  // tiny random spread
  const spread = 0.12
  v.x += (Math.random() - 0.5) * speed * spread
  v.y += (Math.random() - 0.5) * speed * spread
  if (len(v) === 0) return vec2(speed, 0)
  return v
}
