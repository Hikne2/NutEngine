import { Vec2, vec2, rand, clamp } from "./Math"
import { spawnParticle } from "./Particles"
import { Enemy, enemyCenter } from "./Enemy"

export type Bomb = {
  pos: Vec2
  fuse: number
  radius: number
}

export function placeBomb(bombs: Bomb[], pos: Vec2): void {
  bombs.push({
    pos: vec2(pos.x, pos.y),
    fuse: 1.2,
    radius: 160
  })
}

export function updateBombs(
  bombs: Bomb[],
  dt: number,
  enemies: Enemy[],
  onExplode?: (b: Bomb) => void
): void {
  for (const b of bombs) {
    b.fuse -= dt
    if (b.fuse <= 0) {
      onExplode?.(b)

      for (let i = 0; i < 80; i++) {
        const ang = Math.random() * Math.PI * 2
        const sp = rand(2, 10)
        spawnParticle(b.pos.x, b.pos.y, Math.cos(ang) * sp, Math.sin(ang) * sp, rand(15, 35), "orange")
      }

      for (const e of enemies) {
        const c = enemyCenter(e)
        const dx = c.x - b.pos.x
        const dy = c.y - b.pos.y
        const d = Math.hypot(dx, dy)
        if (d < b.radius) {
          const dmg = Math.round(clamp((b.radius - d) / 55, 1, 5))
          e.hp -= dmg
        }
      }
    }
  }

  for (let i = bombs.length - 1; i >= 0; i--) {
    if (bombs[i].fuse <= 0) bombs.splice(i, 1)
  }
}

export function drawBombs(bombs: Bomb[], t: number): void {
  for (const b of bombs) {
    const blink = Math.sin(t * 18) * 0.5 + 0.5
    gfx.strokeStyle = `rgba(255, 200, 0, ${0.25 + blink * 0.45})`
    gfx.lineWidth = 3
    gfx.beginPath()
    gfx.arc(b.pos.x, b.pos.y, 12, 0, Math.PI * 2)
    gfx.stroke()

    gfx.globalAlpha = 0.18
    gfx.beginPath()
    gfx.arc(b.pos.x, b.pos.y, b.radius, 0, Math.PI * 2)
    gfx.stroke()
    gfx.globalAlpha = 1
  }
}

