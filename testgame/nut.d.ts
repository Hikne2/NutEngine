declare const gfx: CanvasRenderingContext2D
declare const game: HTMLCanvasElement
declare const out: {
  log: (...args: any[]) => void
  err: (...args: any[]) => void
  clr: () => void
}
declare function on(event: string, cb: (...args: any[]) => void): () => void
declare function off(event: string, cb: (...args: any[]) => void): void

declare const time: {
  delta: number
  total: number
  now: number
}

declare function vec2(x?: number, y?: number): { x: number; y: number }
declare function vec3(x?: number, y?: number, z?: number): { x: number; y: number; z: number }
declare function vec4(x?: number, y?: number, z?: number, w?: number): { x: number; y: number; z: number; w: number }

declare const asset: {
  get(path: string): Promise<any>
  bytes(path: string): Promise<Uint8Array>
  text(path: string): Promise<string>
  json(path: string): Promise<any>
  image(path: string): Promise<ImageBitmap | HTMLImageElement>
  audio(path: string): Promise<HTMLAudioElement>
}

declare const storage: {
  get<T = any>(key: string, fallback?: T): T
  set(key: string, value: any): void
  del(key: string): void
  has(key: string): boolean

  getNumber(key: string, fallback?: number): number
  getString(key: string, fallback?: string): string
  getBoolean(key: string, fallback?: boolean): boolean
}
