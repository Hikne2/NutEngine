export type Vec2 = { x: number; y: number }

export function vec2(x: number = 0, y: number = 0): Vec2 {
  return { x, y }
}

export function normMov({ x, y }: Vec2): Vec2 {
  const l = Math.hypot(x, y)
  if (l === 0) return vec2(0, 0)
  return vec2(x / l, y / l)
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function len(v: Vec2): number {
  return Math.hypot(v.x, v.y)
}

export function norm(v: Vec2): Vec2 {
  const l = len(v)
  if (l === 0) return vec2(0, 0)
  return vec2(v.x / l, v.y / l)
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return vec2(a.x + b.x, a.y + b.y)
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return vec2(a.x - b.x, a.y - b.y)
}

export function mul(a: Vec2, s: number): Vec2 {
  return vec2(a.x * s, a.y * s)
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y
}

export function rand(a: number, b: number): number {
  return a + Math.random() * (b - a)
}

export function randInt(a: number, b: number): number {
  return Math.floor(rand(a, b + 1))
}
