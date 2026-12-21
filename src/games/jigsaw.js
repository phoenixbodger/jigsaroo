// Jigsaroo jigsaw engine — pure math for grid layout, interlocking tab
// geometry, and piece slicing.
//
// Everything here is DOM-free at import time so the pure parts can run in
// Node (smoke tests, SSR). Canvas work happens only inside slicePieces(),
// which is invoked from the browser after mount.

export const MIN_PIECES = 4
export const MAX_CELLS = 900
export const PAD_FRAC = 0.38 // canvas room outside the cell rect (tab overhang)
export const TAB_FRAC = 0.18 // tab / blank depth as a fraction of cell size

// --- Seeded randomness -----------------------------------------------------

// xorshift32 — deterministic sequence for a given seed.
export function createRng(seed) {
  let state = seed >>> 0 || 0x9e3779b9
  return function rng() {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state / 0x100000000
  }
}

// Deterministic unsigned 32-bit hash of two small ints (+ salt). Used so a
// scattered board is stable per seed regardless of render order.
export function hash2(a, b, salt = 0) {
  let h = (a * 0x27d4eb2d + b * 0x165667b1 + salt * 0x9e3779b9) | 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

// --- Grid layout -----------------------------------------------------------

// Pick a rectangle of cells with rows*cols >= pieces. Prefer an exact grid
// whose aspect ratio is close to the board; otherwise round up lightly to a
// shape that looks like a jigsaw board.
export function chooseGrid(pieces, aspectRatio = 4 / 3) {
  const count = Math.max(MIN_PIECES, Math.floor(Number(pieces)))
  if (!Number.isFinite(count) || count > MAX_CELLS) return null

  const maxSide = Math.round(Math.sqrt(MAX_CELLS))
  const exactTolerance = 0.5
  let best = null
  for (let cols = 2; cols <= maxSide; cols += 1) {
    for (const rows of [Math.ceil(count / cols), Math.floor(count / cols)]) {
      if (rows < 2 || rows > maxSide) continue
      const cells = cols * rows
      if (cells < count || cells > MAX_CELLS) continue
      const aspectDist = Math.abs(Math.log((cols / rows) / aspectRatio))
      const exact = cells === count
      // Exact grids with a wrong-looking aspect (strips) are skipped so a
      // light rounding to a balanced board wins instead.
      if (exact && aspectDist > exactTolerance) continue
      const score = exact ? aspectDist : 1e6 + aspectDist * 1000 + (cells - count) * 8
      if (!best || score < best.score) {
        best = {
          cols,
          rows,
          cells,
          surplus: cells - count,
          aspectDist,
          score,
        }
      }
    }
  }
  return best
}

// --- Tab assignment --------------------------------------------------------
// One sign per internal edge (+1 tab / −1 blank); neighbours share the same
// sign so their silhouettes interlock and tile the board exactly.

export function buildTabs(cols, rows, seed) {
  const horizontal = [] // H[r][c] — edge between (r,c) and (r,c+1)
  for (let r = 0; r < rows; r += 1) {
    const row = []
    for (let c = 0; c < cols - 1; c += 1) {
      row.push(hash2(r, c, seed) % 2 === 0 ? 1 : -1)
    }
    horizontal.push(row)
  }
  const vertical = [] // V[r][c] — edge between (r,c) and (r+1,c)
  for (let r = 0; r < rows - 1; r += 1) {
    const row = []
    for (let c = 0; c < cols; c += 1) {
      row.push(hash2(r, c, seed ^ 0x5bd1e995) % 2 === 0 ? 1 : -1)
    }
    vertical.push(row)
  }
  return { horizontal, vertical }
}

// --- Piece outline ---------------------------------------------------------

// Append one edge of a piece to `cmds`. The edge runs from (x0, y0) along
// unit direction (dx, dy) with length `len`; `sign > 0` extrudes a tab
// outward, `sign < 0` carves a matching blank, `0` keeps the edge straight.
function appendEdge(cmds, x0, y0, dx, dy, len, sign) {
  const end = {
    op: 'L',
    x: x0 + dx * len,
    y: y0 + dy * len,
  }
  if (sign === 0) {
    cmds.push(end)
    return
  }

  const nx = dy // outward normal (rotated −90°)
  const ny = -dx
  const h = TAB_FRAC * len
  const P = (u, v) => {
    const off = sign * v * h
    return {
      x: x0 + dx * (u * len) + nx * off,
      y: y0 + dy * (u * len) + ny * off,
    }
  }
  const line = (u, v) => cmds.push({ op: 'L', ...P(u, v) })
  const curve = (c1, c2, endP) =>
    cmds.push({ op: 'C', ...c1, x2: c2.x, y2: c2.y, ...endP })

  // Symmetric mushroom profile: flat run, waist in, head overhang, dome.
  line(0.28, 0)
  curve(P(0.32, 0.08), P(0.365, 0.2), P(0.4, 0.35))
  curve(P(0.38, 0.52), P(0.335, 0.62), P(0.29, 0.72))
  curve(P(0.288, 0.82), P(0.302, 0.95), P(0.315, 1.02))
  curve(P(0.41, 1.065), P(0.59, 1.065), P(0.685, 1.02))
  curve(P(0.698, 0.95), P(0.712, 0.82), P(0.71, 0.72))
  curve(P(0.665, 0.62), P(0.62, 0.52), P(0.6, 0.35))
  curve(P(0.635, 0.2), P(0.68, 0.08), P(0.72, 0))
  line(1, 0)
}


// Build the outline of the piece at (r, c) in piece-local coordinates with a
// cell-rect of `cell` px inset by `pad`. Returns the command list plus pad.
export function buildPiecePath(cell, tabs, { c, r, cols, rows, padFrac = PAD_FRAC, isRect = false }) {
  const pad = cell * padFrac
  const signOf = (side) => {
    if (isRect) return 0
    if (side === 'top') return r === 0 ? 0 : tabs.vertical[r - 1][c]
    if (side === 'right') return c === cols - 1 ? 0 : tabs.horizontal[r][c]
    if (side === 'bottom') return r === rows - 1 ? 0 : tabs.vertical[r][c]
    return c === 0 ? 0 : tabs.horizontal[r][c - 1]
  }

  const cmds = [{ op: 'M', x: pad, y: pad }]
  appendEdge(cmds, pad, pad, 1, 0, cell, signOf('top'))
  appendEdge(cmds, pad + cell, pad, 0, 1, cell, signOf('right'))
  appendEdge(cmds, pad + cell, pad + cell, -1, 0, cell, signOf('bottom'))
  appendEdge(cmds, pad, pad + cell, 0, -1, cell, signOf('left'))
  return { cmds, pad }
}

export function tracePath(ctx, cmds) {
  ctx.beginPath()
  for (const seg of cmds) {
    if (seg.op === 'M') ctx.moveTo(seg.x, seg.y)
    else if (seg.op === 'L') ctx.lineTo(seg.x, seg.y)
    else ctx.bezierCurveTo(seg.x1, seg.y1, seg.x2, seg.y2, seg.x, seg.y)
  }
  ctx.closePath()
}

// --- Slicing ---------------------------------------------------------------

// Render one canvas per grid cell, clipped to the piece silhouette and filled
// with the matching crop of the master image. Browser-only.
export function slicePieces(master, { cols, rows, tabs, cell, shape = 'Irregular', dpr = 1 }) {
  const isRect = shape === 'Rectangle'
  const padFrac = isRect ? 0.06 : PAD_FRAC
  const pieces = []
  const uW = master.width / cols
  const uH = master.height / rows

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const { cmds, pad } = buildPiecePath(cell, tabs, { c, r, cols, rows, padFrac, isRect })
      const size = cell + 2 * pad
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(size * dpr)
      canvas.height = Math.ceil(size * dpr)
      const ctx = canvas.getContext('2d')
      ctx.scale(dpr, dpr)

      const padU = pad * (uW / cell)
      const srcX = c * uW - padU
      const srcY = r * uH - padU

      // Soft silhouette shadow.
      ctx.save()
      ctx.shadowColor = 'rgba(38, 33, 26, 0.25)'
      ctx.shadowBlur = isRect ? 4 : 8
      ctx.shadowOffsetY = isRect ? 2 : 3
      tracePath(ctx, cmds)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.02)'
      ctx.fill()
      ctx.restore()

      tracePath(ctx, cmds)
      ctx.clip()
      ctx.drawImage(master, srcX, srcY, uW + 2 * padU, uH + 2 * padU, 0, 0, size, size)

      tracePath(ctx, cmds)
      ctx.strokeStyle = isRect ? 'rgba(38, 33, 26, 0.35)' : 'rgba(38, 33, 26, 0.45)'
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()

      pieces.push({ canvas, c, r, size, pad })
    }
  }
  return pieces
}
