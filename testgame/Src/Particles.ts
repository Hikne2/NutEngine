import { vec2, Vec2 } from "./Math"

export type Particle = {
  pos: Vec2
  vel: Vec2
  life: number
  maxLife: number
  color: string
}

export const particles: Particle[] = []

export function spawnParticle(
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  color: string
): void {
  particles.push({
    pos: vec2(x, y),
    vel: vec2(vx, vy),
    life,
    maxLife: life,
    color
  })
}

export function updateParticles(dt: number = 1 / 60): void {
  const step = dt * 60
  for (const p of particles) {
    p.pos.x += p.vel.x * step
    p.pos.y += p.vel.y * step
    p.vel.x *= 0.92 ** step
    p.vel.y *= 0.92 ** step
    p.life -= step
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1)
  }
}

export function drawParticles(): void {
  for (const p of particles) {
    const alpha = p.life / p.maxLife
    gfx.globalAlpha = alpha
    gfx.fillStyle = p.color
    gfx.fillRect(p.pos.x, p.pos.y, 3, 3)
  }
  gfx.globalAlpha = 1
}
