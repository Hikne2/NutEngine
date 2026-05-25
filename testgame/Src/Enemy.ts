import { Vec2, vec2, len, norm, lerp } from "./Math"
import { Wall, moveWithCollisions } from "./World"

export type Enemy = {
  pos: Vec2
  vel: Vec2
  size: number
  hp: number
  speed: number
  fireCd: number
}

export function createEnemy(x: number, y: number): Enemy {
  return {
    pos: vec2(x, y),
    vel: vec2(),
    size: 26,
    hp: 3,
    speed: 220,
    fireCd: 0
  }
}

function wouldHitWall(pos: Vec2, size: number, walls: Wall[]): boolean {
  for (const w of walls) {
    if (w.warn) continue
    if (w.solid === false) continue
    if (
      pos.x < w.pos.x + w.size.x &&
      pos.x + size > w.pos.x &&
      pos.y < w.pos.y + w.size.y &&
      pos.y + size > w.pos.y
    ) return true
  }
  return false
}

export function updateEnemy(
  e: Enemy,
  dt: number,
  target: Vec2,
  walls: Wall[],
  world: { width: number; height: number }
): void {
  const center = vec2(e.pos.x + e.size / 2, e.pos.y + e.size / 2)
  const desired = norm({ x: target.x - center.x, y: target.y - center.y })

  // "Simple pathfinding": steer to target, but if blocked try perpendicular routes.
  const candidates: Vec2[] = [
    desired,
    { x: -desired.y, y: desired.x },
    { x: desired.y, y: -desired.x }
  ]

  let best = desired
  let bestScore = Infinity
  for (const c of candidates) {
    const test = vec2(
      e.pos.x + c.x * e.speed * dt,
      e.pos.y + c.y * e.speed * dt
    )
    const hit = wouldHitWall(test, e.size, walls) ? 1 : 0
    const dist = len({ x: target.x - (test.x + e.size / 2), y: target.y - (test.y + e.size / 2) })
    const score = hit * 10000 + dist
    if (score < bestScore) {
      bestScore = score
      best = c
    }
  }

  const targetVel = vec2(best.x * e.speed, best.y * e.speed)
  e.vel.x = lerp(e.vel.x, targetVel.x, 0.12)
  e.vel.y = lerp(e.vel.y, targetVel.y, 0.12)

  const newPos = vec2(e.pos.x + e.vel.x * dt, e.pos.y + e.vel.y * dt)
  moveWithCollisions(e, newPos, walls, e.size, world)

  e.fireCd = Math.max(0, e.fireCd - dt)
}

export function drawEnemy(e: Enemy, sprite: ImageBitmap | HTMLImageElement | null): void {
  if (sprite) {
    gfx.drawImage(sprite as any, e.pos.x, e.pos.y, e.size, e.size)
    return
  }

  gfx.fillStyle = "#9b5cff"
  gfx.fillRect(e.pos.x, e.pos.y, e.size, e.size)

  gfx.strokeStyle = "rgba(0,0,0,0.35)"
  gfx.lineWidth = 2
  gfx.strokeRect(e.pos.x, e.pos.y, e.size, e.size)
}

export function enemyCenter(e: Enemy): Vec2 {
  return vec2(e.pos.x + e.size / 2, e.pos.y + e.size / 2)
}
