import { Vec2, vec2, rand, clamp } from "./Math"
import { spawnParticle } from "./Particles"

export type Coin = {
  pos: Vec2
  vel: Vec2
  r: number
  life: number
}

export function spawnCoin(coins: Coin[], x: number, y: number): void {
  coins.push({
    pos: vec2(x, y),
    vel: vec2(rand(-40, 40), rand(-40, 40)),
    r: rand(6, 9),
    life: 12
  })
}

export function updateCoins(coins: Coin[], dt: number, playerPos: Vec2, playerSize: number): number {
  let collected = 0

  const pcx = playerPos.x + playerSize / 2
  const pcy = playerPos.y + playerSize / 2
  const pr = playerSize * 0.5

  for (const c of coins) {
    c.life -= dt
    c.vel.x *= 0.92 ** (dt * 60)
    c.vel.y *= 0.92 ** (dt * 60)
    c.pos.x += c.vel.x * dt
    c.pos.y += c.vel.y * dt

    const dx = c.pos.x - pcx
    const dy = c.pos.y - pcy
    if (Math.hypot(dx, dy) < pr + c.r) {
      c.life = 0
      collected++

      for (let i = 0; i < 10; i++) {
        spawnParticle(c.pos.x, c.pos.y, rand(-5, 5), rand(-5, 5), rand(10, 18), "#ffd60a")
      }
    }
  }

  for (let i = coins.length - 1; i >= 0; i--) {
    if (coins[i].life <= 0) coins.splice(i, 1)
  }

  return collected
}

export function drawCoins(coins: Coin[], t: number): void {
  for (const c of coins) {
    const pulse = Math.sin(t * 6 + c.pos.x * 0.01) * 0.5 + 0.5

    gfx.globalAlpha = clamp(0.6 + pulse * 0.4, 0, 1)
    gfx.fillStyle = "#ffd60a"
    gfx.beginPath()
    gfx.arc(c.pos.x, c.pos.y, c.r, 0, Math.PI * 2)
    gfx.fill()

    gfx.globalAlpha = 0.35
    gfx.strokeStyle = "rgba(0,0,0,0.45)"
    gfx.lineWidth = 2
    gfx.stroke()

    gfx.globalAlpha = 1
  }
}

