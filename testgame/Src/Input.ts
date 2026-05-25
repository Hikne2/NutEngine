export type KeyMap = Record<string, boolean>

export const keys: KeyMap = Object.create(null)

on("input/key/down", (code: string) => {
  keys[code.toLowerCase()] = true
})

on("input/key/up", (code: string) => {
  keys[code.toLowerCase()] = false
})

export type MouseState = {
  x: number
  y: number
  inside: boolean
  buttons: Set<number>
  wheelX: number
  wheelY: number
}

export const mouse: MouseState = {
  x: 0,
  y: 0,
  inside: false,
  buttons: new Set(),
  wheelX: 0,
  wheelY: 0
}

on("input/mouse/move", (x: number, y: number) => {
  mouse.x = x
  mouse.y = y
})

on("input/mouse/in", () => {
  mouse.inside = true
})

on("input/mouse/out", () => {
  mouse.inside = false
  mouse.buttons.clear()
})

on("input/mouse/down", (button: number) => {
  mouse.buttons.add(button)
})

on("input/mouse/up", (button: number) => {
  mouse.buttons.delete(button)
})

on("input/mouse/wheel", (dx: number, dy: number) => {
  mouse.wheelX += dx
  mouse.wheelY += dy
})

export type GamepadSnapshot = {
  id: string
  index: number
  buttons: number[]
  axes: number[]
}

export const gamepads = new Map<number, GamepadSnapshot>()

on("input/gamepad/update", (snap: GamepadSnapshot) => {
  gamepads.set(snap.index, snap)
})

on("input/gamepad/disconnect", (index: number) => {
  gamepads.delete(index)
})
