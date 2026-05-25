import { Vec2, clamp } from "./Math"

export type Wall = {
  id?: number
  pos: Vec2
  size: Vec2
  color: string
  solid?: boolean
  warn?: boolean
  warnT?: number
  lifeT?: number
  fadeT?: number
  damage?: number
}

export function rectsOverlap(aPos: Vec2, aSize: Vec2, bPos: Vec2, bSize: Vec2): boolean {
  return (
    aPos.x < bPos.x + bSize.x &&
    aPos.x + aSize.x > bPos.x &&
    aPos.y < bPos.y + bSize.y &&
    aPos.y + aSize.y > bPos.y
  )
}

export function wallThickness(w: Wall): number {
  return Math.max(w.size.x, w.size.y)
}

export function canDashThrough(w: Wall): boolean {
  return wallThickness(w) < 60
}

function isSolid(w: Wall): boolean {
  return w.solid !== false && w.warn !== true
}

export function hitsWall(pos: Vec2, size: number, walls: Wall[]): boolean {
  for (const w of walls) {
    if (!isSolid(w)) continue
    if (
      rectsOverlap(
        pos,
        { x: size, y: size },
        w.pos,
        w.size
      )
    ) return true
  }
  return false
}

export function canDashTo(pos: Vec2, size: number, walls: Wall[]): boolean {
  for (const w of walls) {
    if (!isSolid(w)) continue
    if (
      rectsOverlap(
        pos,
        { x: size, y: size },
        w.pos,
        w.size
      )
    ) {
      if (!canDashThrough(w)) return false
    }
  }
  return true
}

export type WorldBounds = {
  width: number
  height: number
}

export function clampToWorld(pos: Vec2, size: number, world: WorldBounds): Vec2 {
  return {
    x: clamp(pos.x, 0, world.width - size),
    y: clamp(pos.y, 0, world.height - size)
  }
}

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0
}

export function moveWithCollisions(
  player: { pos: Vec2 },
  newPos: Vec2,
  walls: Wall[],
  size: number,
  world?: WorldBounds
): void {
  const old = player.pos
  let x = newPos.x
  let y = newPos.y

  // Clamp to world first to avoid camera/edge glitches.
  if (world) {
    x = clamp(x, 0, world.width - size)
    y = clamp(y, 0, world.height - size)
  }

  const dx = x - old.x
  if (dx !== 0) {
    let best = x
    if (dx > 0) {
      const right = old.x + size
      const newRight = x + size
      for (const w of walls) {
        if (!isSolid(w)) continue
        if (!rangesOverlap(old.y, old.y + size, w.pos.y, w.pos.y + w.size.y)) continue
        const wallLeft = w.pos.x
        if (right <= wallLeft && newRight > wallLeft) {
          best = Math.min(best, wallLeft - size)
        }
      }
    } else {
      const left = old.x
      const newLeft = x
      for (const w of walls) {
        if (!isSolid(w)) continue
        if (!rangesOverlap(old.y, old.y + size, w.pos.y, w.pos.y + w.size.y)) continue
        const wallRight = w.pos.x + w.size.x
        if (left >= wallRight && newLeft < wallRight) {
          best = Math.max(best, wallRight)
        }
      }
    }
    player.pos.x = best
  }

  const dy = y - old.y
  if (dy !== 0) {
    let best = y
    if (dy > 0) {
      const bottom = old.y + size
      const newBottom = y + size
      for (const w of walls) {
        if (!isSolid(w)) continue
        if (!rangesOverlap(player.pos.x, player.pos.x + size, w.pos.x, w.pos.x + w.size.x)) continue
        const wallTop = w.pos.y
        if (bottom <= wallTop && newBottom > wallTop) {
          best = Math.min(best, wallTop - size)
        }
      }
    } else {
      const top = old.y
      const newTop = y
      for (const w of walls) {
        if (!isSolid(w)) continue
        if (!rangesOverlap(player.pos.x, player.pos.x + size, w.pos.x, w.pos.x + w.size.x)) continue
        const wallBottom = w.pos.y + w.size.y
        if (top >= wallBottom && newTop < wallBottom) {
          best = Math.max(best, wallBottom)
        }
      }
    }
    player.pos.y = best
  }

  if (world) {
    const clamped = clampToWorld(player.pos, size, world)
    player.pos.x = clamped.x
    player.pos.y = clamped.y
  }
}

export function resolveOverlap(pos: Vec2, size: number, w: Wall): Vec2 | null {
  if (!isSolid(w)) return null
  if (!rectsOverlap(pos, { x: size, y: size }, w.pos, w.size)) return null

  const dx1 = (w.pos.x + w.size.x) - pos.x
  const dx2 = (pos.x + size) - w.pos.x
  const dy1 = (w.pos.y + w.size.y) - pos.y
  const dy2 = (pos.y + size) - w.pos.y

  const pushX = dx1 < dx2 ? dx1 : -dx2
  const pushY = dy1 < dy2 ? dy1 : -dy2

  if (Math.abs(pushX) < Math.abs(pushY)) return { x: pushX, y: 0 }
  return { x: 0, y: pushY }
}
