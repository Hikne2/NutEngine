import { keys, mouse, gamepads } from "./Input"
import { createCamera } from "./Camera"
import { createPlayer } from "./Player"
import { updateParticles, drawParticles, spawnParticle } from "./Particles"
import { Wall, WorldBounds, canDashThrough, clampToWorld, rectsOverlap, resolveOverlap } from "./World"
import { Bullet, spawnBullet, updateBullets, drawBullets, aimVector } from "./Bullets"
import { Enemy, createEnemy, updateEnemy, drawEnemy, enemyCenter } from "./Enemy"
import { Bomb, placeBomb, updateBombs, drawBombs } from "./Bombs"
import { clamp, rand, norm, mul } from "./Math"
import { Coin, spawnCoin, updateCoins, drawCoins } from "./Coins"

const world: WorldBounds = {
  width: 2500,
  height: 1500
}

let camera = createCamera()
let player = createPlayer()

let playerSprite: ImageBitmap | HTMLImageElement | null = null
let enemySprite: ImageBitmap | HTMLImageElement | null = null

let sfxShoot: HTMLAudioElement | null = null
let sfxExplosion: HTMLAudioElement | null = null
let sfxCoin: HTMLAudioElement | null = null
let sfxClick: HTMLAudioElement | null = null
let music: HTMLAudioElement | null = null
let started = false

type Mode = "title" | "play" | "dead"
let mode: Mode = "title"

let score = 0
let highscore = 0

// Top-level await is OK (esbuild bundles as ESM)
try {
  playerSprite = await asset.image("player.png")
  enemySprite = await asset.image("creature.png")

  sfxShoot = await asset.audio("sfx/shoot.wav")
  sfxExplosion = await asset.audio("sfx/explosion.wav")
  sfxCoin = await asset.audio("sfx/coin.wav")
  sfxClick = await asset.audio("sfx/click.wav")

  music = await asset.audio("music/1.mp3")
  music.loop = true
  music.volume = 0.3
} catch (e) {
  out.err("Asset load failed:", e)
}

try {
  highscore = storage.getNumber("highscore", 0)
} catch {
  highscore = 0
}

let wallId = 1
const walls: Wall[] = []

function spawnWall(): void {
  const thin = Math.random() < 0.55

  const thickness = thin ? rand(14, 48) : rand(70, 140)
  const length = rand(220, 620)
  const horizontal = Math.random() < 0.55

  const w = horizontal ? length : thickness
  const h = horizontal ? thickness : length

  const margin = 80
  const x = rand(margin, world.width - margin - w)
  const y = rand(margin, world.height - margin - h)

  walls.push({
    id: wallId++,
    pos: { x, y },
    size: { x: w, y: h },
    color: thin ? "#ff4d6d" : "#ff3b30",

    warn: true,
    solid: false,
    warnT: 0.9,
    lifeT: thin ? 3.0 : 4.5,
    fadeT: 0.6,
    damage: thin ? 0 : 1
  })

  // Keep wall count sane.
  if (walls.length > 28) walls.splice(0, walls.length - 28)
}

function updateWalls(dt: number): void {
  for (const w of walls) {
    if (w.warn) {
      w.warnT = (w.warnT ?? 0) - dt
      if ((w.warnT ?? 0) <= 0) {
        w.warn = false
        w.solid = true
        playSfx(sfxClick, 0.16)

        // If spawned on player: damage + bounce out
        if (rectsOverlap(player.pos, { x: player.size, y: player.size }, w.pos, w.size)) {
          const push = resolveOverlap(player.pos, player.size, w) ?? { x: 0, y: 0 }
          player.pos.x += push.x
          player.pos.y += push.y
          {
            const clamped = clampToWorld(player.pos, player.size, world)
            player.pos.x = clamped.x
            player.pos.y = clamped.y
          }

          const k = 14
          hurtPlayer(w.damage ?? 1, { x: push.x * k, y: push.y * k })

          for (let i = 0; i < 18; i++) {
            spawnParticle(
              player.pos.x + player.size / 2,
              player.pos.y + player.size / 2,
              (Math.random() - 0.5) * 8,
              (Math.random() - 0.5) * 8,
              rand(10, 25),
              "white"
            )
          }
        }
      }
      continue
    }

    if (w.solid) {
      w.lifeT = (w.lifeT ?? 0) - dt
      if ((w.lifeT ?? 0) <= 0) {
        w.solid = false
      }
    } else {
      w.fadeT = (w.fadeT ?? 0) - dt
    }
  }

  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i]
    if (w.warn) continue
    if (w.solid) continue
    if ((w.fadeT ?? 0) <= 0) walls.splice(i, 1)
  }
}

function drawWalls(t: number): void {
  for (const w of walls) {
    if (w.warn) {
      const blink = Math.sin(t * 16) * 0.5 + 0.5
      gfx.globalAlpha = 0.25 + blink * 0.6
      gfx.strokeStyle = canDashThrough(w) ? "#ffd60a" : "#ff3b30"
      gfx.lineWidth = 3
      gfx.strokeRect(w.pos.x, w.pos.y, w.size.x, w.size.y)
      gfx.globalAlpha = 1
      continue
    }

    if (w.solid) {
      gfx.globalAlpha = 0.95
      gfx.fillStyle = w.color
      gfx.fillRect(w.pos.x, w.pos.y, w.size.x, w.size.y)

      gfx.globalAlpha = 0.65
      gfx.strokeStyle = "rgba(0,0,0,0.4)"
      gfx.lineWidth = 2
      gfx.strokeRect(w.pos.x + 1, w.pos.y + 1, w.size.x - 2, w.size.y - 2)
      gfx.globalAlpha = 1
      continue
    }

    // fade out
    const a = clamp((w.fadeT ?? 0) / 0.6, 0, 1)
    gfx.globalAlpha = a * 0.4
    gfx.strokeStyle = w.color
    gfx.lineWidth = 2
    gfx.strokeRect(w.pos.x, w.pos.y, w.size.x, w.size.y)
    gfx.globalAlpha = 1
  }
}

const bullets: Bullet[] = []
const enemies: Enemy[] = []
const bombs: Bomb[] = []
const coins: Coin[] = []

let shootCd = 0
let bombCd = 0
let enemySpawnCd = 0.6
let wallSpawnCd = 0.8

function resetGame(): void {
  camera = createCamera()
  player = createPlayer()

  walls.length = 0
  bullets.length = 0
  enemies.length = 0
  bombs.length = 0
  coins.length = 0

  score = 0

  wallSpawnCd = 0.65
  enemySpawnCd = 0.7
  shootCd = 0
  bombCd = 0

  // seed with some pickups
  for (let i = 0; i < 10; i++) {
    spawnCoin(coins, rand(120, world.width - 120), rand(120, world.height - 120))
  }
}

function firstPad(): any | null {
  for (const v of gamepads.values()) return v
  return null
}

function applyGamepadToKeys(pad: any | null): void {
  if (!pad) return

  const ax0 = pad.axes?.[0] ?? 0
  const ax1 = pad.axes?.[1] ?? 0
  const dead = 0.22

  const x = Math.abs(ax0) < dead ? 0 : ax0
  const y = Math.abs(ax1) < dead ? 0 : ax1

  keys["arrowleft"] = x < -dead
  keys["arrowright"] = x > dead
  keys["arrowup"] = y < -dead
  keys["arrowdown"] = y > dead

  // A: dash (button 0)
  keys["space"] = (pad.buttons?.[0] ?? 0) > 0
}

function playerAimWorld(): { x: number; y: number } {
  const worldPos = camera.screenToWorld(mouse.x, mouse.y)
  return worldPos
}

function playSfx(a: HTMLAudioElement | null, vol: number = 0.4): void {
  if (!a) return
  try {
    const s = a.cloneNode(true) as HTMLAudioElement
    s.volume = vol
    void s.play().catch(() => { })
  } catch { }
}

function anyInputPressed(pad: any | null): boolean {
  if (mouse.buttons.size > 0) return true

  for (const v of Object.values(keys)) {
    if (v) return true
  }

  if (pad) {
    for (const b of pad.buttons ?? []) {
      if ((b ?? 0) > 0) return true
    }
  }

  return false
}

function startGameIfNeeded(): void {
  if (started) return
  started = true

  try {
    void music?.play().catch(() => { })
  } catch { }

  resetGame()
  mode = "play"
}

function hurtPlayer(amount: number, knockback: { x: number; y: number }): void {
  const wasInvuln = player.invuln > 0
  player.hurt(amount, knockback)
  if (!wasInvuln && player.invuln > 0) {
    playSfx(sfxExplosion, 0.18)
  }
}

function separateEnemies(dt: number): void {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]
    if (a.hp <= 0) continue
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]
      if (b.hp <= 0) continue

      const ax = a.pos.x + a.size / 2
      const ay = a.pos.y + a.size / 2
      const bx = b.pos.x + b.size / 2
      const by = b.pos.y + b.size / 2

      const dx = bx - ax
      const dy = by - ay
      const d = Math.hypot(dx, dy) || 0.0001

      const min = (a.size + b.size) * 0.42
      if (d >= min) continue

      const push = (min - d) / min
      const nx = dx / d
      const ny = dy / d

      const amt = push * 180 * dt

      a.pos.x -= nx * amt
      a.pos.y -= ny * amt
      b.pos.x += nx * amt
      b.pos.y += ny * amt

      const ca = clampToWorld(a.pos, a.size, world)
      a.pos.x = ca.x
      a.pos.y = ca.y

      const cb = clampToWorld(b.pos, b.size, world)
      b.pos.x = cb.x
      b.pos.y = cb.y
    }
  }
}

function update(dt: number): void {
  dt = clamp(dt, 0, 1 / 20)

  const pad = firstPad()

  if (mode === "title") {
    applyGamepadToKeys(pad)
    if (anyInputPressed(pad)) startGameIfNeeded()

    gfx.save()
    gfx.resetTransform()
    gfx.fillStyle = "rgb(14, 16, 18)"
    gfx.fillRect(0, 0, game.width, game.height)

    gfx.fillStyle = "rgba(255,255,255,0.95)"
    gfx.font = "800 56px system-ui, sans-serif"
    gfx.textAlign = "center"
    gfx.textBaseline = "middle"
    gfx.fillText("Bullet Hell", game.width / 2, game.height / 2 - 40)

    gfx.globalAlpha = 0.85
    gfx.font = "16px system-ui, sans-serif"
    gfx.fillText("Click / Press any key to start", game.width / 2, game.height / 2 + 20)
    gfx.globalAlpha = 0.65
    gfx.fillText("WASD / Arrows to move • Space to dash • LMB / RT to shoot • Q/E / B for bomb", game.width / 2, game.height / 2 + 48)
    gfx.globalAlpha = 0.75
    gfx.fillText(`Highscore: ${highscore}`, game.width / 2, game.height / 2 + 78)

    gfx.restore()
    return
  }

  if (mode === "dead") {
    applyGamepadToKeys(pad)
    if (anyInputPressed(pad)) {
      resetGame()
      mode = "play"
    }

    gfx.save()
    gfx.resetTransform()
    gfx.fillStyle = "rgb(14, 16, 18)"
    gfx.fillRect(0, 0, game.width, game.height)

    gfx.fillStyle = "rgba(255,80,80,0.95)"
    gfx.font = "800 56px system-ui, sans-serif"
    gfx.textAlign = "center"
    gfx.textBaseline = "middle"
    gfx.fillText("You Died", game.width / 2, game.height / 2 - 34)

    gfx.globalAlpha = 0.85
    gfx.fillStyle = "rgba(255,255,255,0.9)"
    gfx.font = "16px system-ui, sans-serif"
    gfx.fillText(`Score: ${score}   Highscore: ${highscore}`, game.width / 2, game.height / 2 + 18)
    gfx.globalAlpha = 0.75
    gfx.fillText("Press any key / click to restart", game.width / 2, game.height / 2 + 48)
    gfx.restore()
    return
  }

  wallSpawnCd -= dt
  if (wallSpawnCd <= 0) {
    wallSpawnCd = rand(0.85, 1.4)
    spawnWall()
  }

  updateWalls(dt)

  player.update({ keys, camera, walls, world, dt })

  camera.update(player.center(), player.vel, world)

  // Shoot
  shootCd = Math.max(0, shootCd - dt)
  applyGamepadToKeys(pad)
  const padShoot = pad ? (pad.buttons?.[7] ?? 0) > 0 : false
  const triggerShoot = mouse.buttons.has(0) || padShoot
  if (triggerShoot && shootCd <= 0) {
    shootCd = 0.10
    const from = player.center()
    const aim = playerAimWorld()
    const vel = aimVector(from, aim, 1100)
    spawnBullet(bullets, from, vel, true, 1, "#ff8a00", 9, 1.1)
    playSfx(sfxShoot, 0.25)
  }

  // Bomb
  bombCd = Math.max(0, bombCd - dt)
  const bombPressed = keys["keyq"] || keys["keye"] || (pad ? (pad.buttons?.[1] ?? 0) > 0 : false)
  if (bombPressed && bombCd <= 0) {
    bombCd = 0.8
    placeBomb(bombs, player.center())
    playSfx(sfxClick, 0.18)
  }

  // Enemies spawn
  enemySpawnCd -= dt
  if (enemySpawnCd <= 0 && enemies.length < 12) {
    enemySpawnCd = rand(0.65, 1.25)
    const edge = Math.floor(Math.random() * 4)
    const pad = 80
    const x =
      edge === 0 ? rand(pad, world.width - pad) :
        edge === 1 ? rand(pad, world.width - pad) :
          edge === 2 ? pad :
            world.width - pad
    const y =
      edge === 0 ? pad :
        edge === 1 ? world.height - pad :
          rand(pad, world.height - pad)
    enemies.push(createEnemy(x, y))
  }

  for (const e of enemies) {
    updateEnemy(e, dt, player.center(), walls, world)

    // enemy shooting
    if (e.fireCd <= 0) {
      e.fireCd = rand(1.25, 2.05)
      const from = enemyCenter(e)
      const to = player.center()
      const dir = norm({ x: to.x - from.x, y: to.y - from.y })
      const vel = mul(dir, 520)
      spawnBullet(bullets, from, vel, false, 1, "#ff4d6d", 4, 3.0)
    }
  }

  separateEnemies(dt)

  updateBullets(bullets, dt, walls, world)

  // Bullet hits
  for (const b of bullets) {
    if (b.friendly) {
      for (const e of enemies) {
        if (e.hp <= 0) continue
        const dx = (e.pos.x + e.size / 2) - b.pos.x
        const dy = (e.pos.y + e.size / 2) - b.pos.y
        if (Math.hypot(dx, dy) < e.size * 0.5 + b.r) {
          e.hp -= b.damage
          b.life = 0

          for (let i = 0; i < 6; i++) {
            spawnParticle(b.pos.x, b.pos.y, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, rand(8, 18), "#7CFFCB")
          }
          break
        }
      }
    } else {
      const c = player.center()
      const dx = c.x - b.pos.x
      const dy = c.y - b.pos.y
      if (Math.hypot(dx, dy) < player.size * 0.5 + b.r) {
        b.life = 0
        const kb = mul(norm({ x: dx, y: dy }), 220)
        hurtPlayer(1, kb)
        camera.shake = Math.max(camera.shake, 10)
      }
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].hp > 0) continue
    const c = enemyCenter(enemies[i])
    for (let j = 0; j < 22; j++) {
      spawnParticle(c.x, c.y, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, rand(10, 28), "#ff4d6d")
    }
    enemies.splice(i, 1)

    // coins burst + score
    score += 25
    for (let k = 0; k < rand(2, 5); k++) spawnCoin(coins, c.x, c.y)

    playSfx(sfxCoin, 0.25)
  }

  updateBombs(bombs, dt, enemies, () => {
    camera.shake = Math.max(camera.shake, 18)
    playSfx(sfxExplosion, 0.35)
  })

  score += updateCoins(coins, dt, player.pos, player.size) * 5

  updateParticles(dt)

  if (player.hp <= 0) {
    mode = "dead"
    if (score > highscore) {
      highscore = score
      try {
        storage.set("highscore", highscore)
      } catch { }
    }
    return
  }

  gfx.save()
  camera.apply()

  gfx.fillStyle = "#2a2a2a"
  gfx.fillRect(0, 0, world.width, world.height)

  drawWalls(time.total)
  drawBombs(bombs, time.total)
  drawCoins(coins, time.total)
  drawBullets(bullets)

  for (const e of enemies) drawEnemy(e, enemySprite)

  drawParticles()

  // Player sprite (fallback to player.draw())
  if (playerSprite) {
    gfx.save()
    const cx = player.pos.x + player.size / 2
    const cy = player.pos.y + player.size / 2
    gfx.translate(cx, cy)
    gfx.scale(player.scaleX, player.scaleY)
    gfx.drawImage(playerSprite as any, -player.size / 2, -player.size / 2, player.size, player.size)
    gfx.restore()

    player.drawHud()
  } else {
    player.draw()
  }

  gfx.restore()

  // HUD (score)
  gfx.save()
  gfx.resetTransform()
  gfx.globalAlpha = 0.85
  gfx.fillStyle = "rgba(0,0,0,0.45)"
  gfx.fillRect(14, 36, 240, 18)
  gfx.fillStyle = "rgba(255,255,255,0.92)"
  gfx.font = "14px system-ui, sans-serif"
  gfx.textAlign = "left"
  gfx.textBaseline = "middle"
  gfx.fillText(`Score: ${score}   High: ${highscore}`, 22, 45)
  gfx.restore()

  // Subtle screen-space vignette
  gfx.save()
  gfx.resetTransform()
  const g = gfx.createRadialGradient(game.width / 2, game.height / 2, Math.min(game.width, game.height) * 0.15, game.width / 2, game.height / 2, Math.max(game.width, game.height) * 0.75)
  g.addColorStop(0, "rgba(0,0,0,0)")
  g.addColorStop(1, "rgba(0,0,0,0.22)")
  gfx.fillStyle = g
  gfx.fillRect(0, 0, game.width, game.height)
  gfx.restore()
}

on("runtime/update", (dt: number) => update(dt ?? 1 / 60))
