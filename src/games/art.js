// Procedural cover art for the puzzle board, rendered to a canvas.
// Self-contained (no assets, no network) and deterministic per seed, so the
// same seed always produces the same painting. Browser-only.

import { buildPiecePath, buildTabs, createRng, tracePath } from './jigsaw.js'

export const MASTER_UNIT = 48 // base pixels per grid cell

export function createMasterImage(cols, rows, opts = {}) {
  const seed = opts.seed ?? 1
  const rng = createRng(seed)
  const w = cols * MASTER_UNIT
  const h = rows * MASTER_UNIT
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  // --- Dusk sky -------------------------------------------------------------
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#171233')
  sky.addColorStop(0.35, '#5b2d86')
  sky.addColorStop(0.62, '#c2410c')
  sky.addColorStop(0.82, '#e8542e')
  sky.addColorStop(1, '#f7b267')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  // --- Stars ----------------------------------------------------------------
  const starCount = Math.round((w * h) / 9000)
  for (let i = 0; i < starCount; i += 1) {
    const x = rng() * w
    const y = rng() * h * 0.32
    const r = 0.6 + rng() * 1.4
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255, 244, 214, ${0.25 + rng() * 0.5})`
    ctx.fill()
  }

  // --- Low sun --------------------------------------------------------------
  const sunCX = w * 0.5
  const sunCY = h * 0.62
  const sunR = h * 0.24
  const glow = ctx.createRadialGradient(sunCX, sunCY, sunR * 0.1, sunCX, sunCY, sunR * 2.6)
  glow.addColorStop(0, 'rgba(255, 236, 200, 0.95)')
  glow.addColorStop(0.4, 'rgba(255, 205, 140, 0.4)')
  glow.addColorStop(1, 'rgba(255, 190, 120, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(sunCX - sunR * 2.6, sunCY - sunR * 2.6, sunR * 5.2, sunR * 5.2)

  const sun = ctx.createRadialGradient(sunCX, sunCY, 2, sunCX, sunCY, sunR)
  sun.addColorStop(0, '#fff6e0')
  sun.addColorStop(0.75, '#ffdd9e')
  sun.addColorStop(1, 'rgba(255, 200, 120, 0.92)')
  ctx.beginPath()
  ctx.arc(sunCX, sunCY, sunR, 0, Math.PI * 2)
  ctx.fillStyle = sun
  ctx.fill()

  // --- Hills ----------------------------------------------------------------
  const drawHills = (baseY, amplitude, color, alpha, steps) => {
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let i = 0; i <= steps; i += 1) {
      const x = (i / steps) * w
      const y = baseY - Math.sin((i / steps) * Math.PI) * h * amplitude * (0.6 + rng() * 0.9)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.globalAlpha = alpha
    ctx.fill()
    ctx.globalAlpha = 1
  }
  drawHills(0.66 * h, 0.34, '#3c2a78', 0.85, 10)
  drawHills(0.78 * h, 0.24, '#221a4e', 0.95, 8)

  // Foreground ground with a soft rim light.
  const floor = ctx.createLinearGradient(0, 0.86 * h, 0, h)
  floor.addColorStop(0, '#2a2048')
  floor.addColorStop(1, '#13102e')
  ctx.fillStyle = floor
  ctx.fillRect(0, 0.86 * h, w, 0.14 * h)

  // --- Faint puzzle-tab watermarks -------------------------------------------
  const glyphTabs = buildTabs(3, 3, 9)
  const drawGlyph = (x, y, rot, scale) => {
    const cell = 64 * scale
    const { cmds } = buildPiecePath(cell, glyphTabs, { c: 1, r: 1, cols: 3, rows: 3, padFrac: 0.45 })
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    tracePath(ctx, cmds)
    ctx.strokeStyle = 'rgba(255, 235, 200, 0.16)'
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.restore()
  }
  drawGlyph(w * 0.1, h * 0.14, -0.4, 0.9)
  drawGlyph(w * 0.9, h * 0.3, 0.7, 0.65)
  drawGlyph(w * 0.18, h * 0.44, 0.3, 0.5)

  return canvas
}

// Stretch/cover-crop an arbitrary source image into w x h.
export function coverCropImage(img, w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const scale = Math.max(w / img.width, h / img.height)
  const sw = w / scale
  const sh = h / scale
  const sx = (img.width - sw) / 2
  const sy = (img.height - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
  return canvas
}

export function canvasToDataURL(canvas) {
  return canvas.toDataURL('image/jpeg', 0.85)
}
