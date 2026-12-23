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
// One sign per internal edge: +1 means the shared boundary bulges toward the
// increasing axis (into the right-hand / lower neighbour), −1 the opposite.
// The piece outline converts each shared entry into per-side local signs so
// neighbours always interlock (see edgeSign).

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

// Knob profiles live in canonical edge space: u runs 0→1 left-to-right (or
// top-to-bottom for vertical edges) and v is the outward depth multiplier.
// Every template starts and ends on the edge line (v = 0). `depth` scales the
// knob height and `width` / `shift` vary its spread, all per shared edge.
const CLASSIC_PROFILE = {
  start: 0.28,
  depth: 1,
  width: 1,
  shift: 0,
  // Symmetric mushroom: flat run, waist in, head overhang, dome.
  segments: [
    { op: 'C', c1: [0.32, 0.08], c2: [0.365, 0.2], end: [0.4, 0.35] },
    { op: 'C', c1: [0.38, 0.52], c2: [0.335, 0.62], end: [0.29, 0.72] },
    { op: 'C', c1: [0.288, 0.82], c2: [0.302, 0.95], end: [0.315, 1.02] },
    { op: 'C', c1: [0.41, 1.065], c2: [0.59, 1.065], end: [0.685, 1.02] },
    { op: 'C', c1: [0.698, 0.95], c2: [0.712, 0.82], end: [0.71, 0.72] },
    { op: 'C', c1: [0.665, 0.62], c2: [0.62, 0.52], end: [0.6, 0.35] },
    { op: 'C', c1: [0.635, 0.2], c2: [0.68, 0.08], end: [0.72, 0] },
  ],
}

// Irregular knob templates — deliberately unlike the classic mushroom so the
// "Irregular" mode reads as unconventional pieces: a ball, a teardrop, a
// rounded block, a hooked lean and a tight bump. Per-edge jitter varies size.
const IRREGULAR_TEMPLATES = [
  {
    start: 0.32,
    depth: 1.05,
    segments: [
      { op: 'C', c1: [0.33, 0.1], c2: [0.28, 0.35], end: [0.24, 0.6] },
      { op: 'C', c1: [0.2, 0.95], c2: [0.34, 1.2], end: [0.5, 1.2] },
      { op: 'C', c1: [0.66, 1.2], c2: [0.8, 0.95], end: [0.76, 0.6] },
      { op: 'C', c1: [0.72, 0.35], c2: [0.67, 0.1], end: [0.68, 0] },
    ],
  },
  {
    start: 0.28,
    depth: 0.95,
    segments: [
      { op: 'C', c1: [0.3, 0.16], c2: [0.36, 0.2], end: [0.4, 0.45] },
      { op: 'C', c1: [0.43, 0.7], c2: [0.46, 1.0], end: [0.5, 1.32] },
      { op: 'C', c1: [0.54, 1.0], c2: [0.57, 0.7], end: [0.6, 0.45] },
      { op: 'C', c1: [0.64, 0.2], c2: [0.7, 0.16], end: [0.72, 0] },
    ],
  },
  {
    start: 0.3,
    depth: 1.05,
    segments: [
      { op: 'C', c1: [0.28, 0.2], c2: [0.28, 0.85], end: [0.3, 1.0] },
      { op: 'C', c1: [0.36, 1.08], c2: [0.64, 1.08], end: [0.7, 1.0] },
      { op: 'C', c1: [0.72, 0.85], c2: [0.72, 0.2], end: [0.7, 0] },
    ],
  },
  {
    start: 0.34,
    depth: 1.0,
    segments: [
      { op: 'C', c1: [0.36, 0.2], c2: [0.3, 0.55], end: [0.28, 0.8] },
      { op: 'C', c1: [0.24, 1.05], c2: [0.44, 1.18], end: [0.6, 1.1] },
      { op: 'C', c1: [0.76, 1.02], c2: [0.8, 0.75], end: [0.72, 0.55] },
      { op: 'C', c1: [0.66, 0.38], c2: [0.66, 0.18], end: [0.78, 0] },
    ],
  },
  {
    start: 0.42,
    depth: 1.1,
    segments: [
      { op: 'C', c1: [0.42, 0.3], c2: [0.36, 0.55], end: [0.38, 0.8] },
      { op: 'C', c1: [0.4, 1.02], c2: [0.44, 1.12], end: [0.5, 1.12] },
      { op: 'C', c1: [0.56, 1.12], c2: [0.6, 1.02], end: [0.62, 0.8] },
      { op: 'C', c1: [0.64, 0.55], c2: [0.58, 0.3], end: [0.58, 0] },
    ],
  },
]

// Deterministically derive one irregular knob profile from an edge hash.
function irregularProfile(hash) {
  const template = IRREGULAR_TEMPLATES[hash % IRREGULAR_TEMPLATES.length]
  return {
    start: template.start,
    depth: template.depth * (0.85 + ((hash >>> 8) % 45) / 100), // 0.85 .. 1.29
    width: 0.88 + ((hash >>> 16) % 28) / 100, // 0.88 .. 1.15
    shift: (((hash >>> 24) % 13) - 6) / 100, // -0.06 .. 0.06
    segments: template.segments,
  }
}

// Append one edge of a piece to `cmds`. The edge runs from (x0, y0) along
// unit direction (dx, dy) with length `len`; `sign > 0` extrudes a tab
// outward, `sign < 0` carves a matching blank, `0` keeps the edge straight.
// Edges traversed against the canonical axis (bottom, left) set `flip`: the
// canonical profile is mirrored into local space *and* walked in reverse so
// both neighbours share one boundary and the outline stays a simple polygon
// (a forward walk would double back over the mouth, filling in the blank).
function appendEdge(cmds, x0, y0, dx, dy, len, sign, profile, flip) {
  const corner = { op: 'L', x: x0 + dx * len, y: y0 + dy * len }
  if (sign === 0) {
    cmds.push(corner)
    return
  }

  const nx = dy // outward normal (rotated −90°)
  const ny = -dx
  const h = (profile.depth ?? 1) * TAB_FRAC * len
  const width = profile.width ?? 1
  const shift = profile.shift ?? 0
  const P = (uc, v) => {
    const shaped = 0.5 + (uc - 0.5) * width + shift
    const u = flip ? 1 - shaped : shaped
    const off = sign * v * h
    return {
      x: x0 + dx * (u * len) + nx * off,
      y: y0 + dy * (u * len) + ny * off,
    }
  }
  const pushL = (point) => cmds.push({ op: 'L', x: point.x, y: point.y })
  const pushC = (c1, c2, endP) =>
    cmds.push({ op: 'C', x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y, x: endP.x, y: endP.y })

  // Profile in canonical order: implicit start point then each segment.
  const startPair = [profile.start, 0]
  const segments = profile.segments
  const endOf = (seg) => (seg.op === 'C' ? seg.end : [seg.u, seg.v])
  const startOf = (i) => (i === 0 ? startPair : endOf(segments[i - 1]))
  const startPoint = P(startPair[0], startPair[1])
  const endPoint = P(...endOf(segments[segments.length - 1]))

  if (!flip) {
    pushL(startPoint)
    for (const seg of segments) {
      if (seg.op === 'C') {
        pushC(P(seg.c1[0], seg.c1[1]), P(seg.c2[0], seg.c2[1]), P(seg.end[0], seg.end[1]))
      } else {
        pushL(P(seg.u, seg.v))
      }
    }
  } else {
    // Walk the canonical profile backwards, reversing each cubic's controls.
    pushL(endPoint)
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const seg = segments[i]
      const from = startOf(i)
      if (seg.op === 'C') {
        pushC(P(seg.c2[0], seg.c2[1]), P(seg.c1[0], seg.c1[1]), P(from[0], from[1]))
      } else {
        pushL(P(from[0], from[1]))
      }
    }
  }
  // Finish exactly on the far corner so the next edge starts from the same
  // point (the profile may have shifted the tab's own end along the edge).
  cmds.push(corner)
}


// Local outline sign for one side of the piece at (r, c): +1 extrudes a tab
// outward from that side, -1 carves a matching blank, 0 keeps it flat. Sides
// whose outward normal points along a negative axis (top, left) are negated
// so two neighbours sharing an edge receive opposite local signs — one
// piece's tab is the other's blank and they trace the same world boundary.
export function edgeSign(tabs, { c, r, cols, rows }, side) {
  if (side === 'top') return r === 0 ? 0 : -tabs.vertical[r - 1][c]
  if (side === 'right') return c === cols - 1 ? 0 : tabs.horizontal[r][c]
  if (side === 'bottom') return r === rows - 1 ? 0 : tabs.vertical[r][c]
  if (side === 'left') return c === 0 ? 0 : -tabs.horizontal[r][c - 1]
  return 0
}

// Build the outline of the piece at (r, c) in piece-local coordinates with a
// cell-rect of `cell` px inset by `pad`. Returns the command list plus pad.
// `irregular` selects the per-edge varied knob profiles; classic mushroom
// tabs are used otherwise. `seed` keeps irregular variants stable per board.
export function buildPiecePath(
  cell,
  tabs,
  { c, r, cols, rows, padFrac = PAD_FRAC, isRect = false, irregular = false, seed = 0 },
) {
  const pad = cell * padFrac
  const signOf = (side) => (isRect ? 0 : edgeSign(tabs, { c, r, cols, rows }, side))
  // Both neighbours sharing an edge derive the same profile from the edge's
  // canonical grid coordinates and the board seed.
  const profileOf = (side) => {
    if (!irregular) return CLASSIC_PROFILE
    let er = r
    let ec = c
    let salt = 0x85ebca6b // horizontal edges (right / left)
    if (side === 'top') {
      er = r - 1
      salt = 0x9e3779b9 // vertical edges (top / bottom)
    } else if (side === 'bottom') {
      salt = 0x9e3779b9
    } else if (side === 'left') {
      ec = c - 1
    }
    return irregularProfile(hash2(er, ec, seed ^ salt))
  }

  const cmds = [{ op: 'M', x: pad, y: pad }]
  // Each edge: side, start point, direction, and whether its traversal runs
  // against the canonical axis (bottom, left) and must flip the profile.
  const edges = [
    ['top', pad, pad, 1, 0, false],
    ['right', pad + cell, pad, 0, 1, false],
    ['bottom', pad + cell, pad + cell, -1, 0, true],
    ['left', pad, pad + cell, 0, -1, true],
  ]
  for (const [side, x0, y0, dx, dy, flip] of edges) {
    appendEdge(cmds, x0, y0, dx, dy, cell, signOf(side), profileOf(side), flip)
  }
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

// --- Connectivity ----------------------------------------------------------

// Cells orthogonally adjacent (up, right, down, left) to at least one of the
// given cells on a cols x rows grid, in a stable order. Only side-by-side
// neighbours interlock — diagonal corners never touch — so this is exactly the
// set of pieces that connect to a piece (or to a docked cluster of pieces).
// The seed cells themselves are excluded, and the result is deduplicated
// across seeds.
export function adjoiningCells(cells, { cols, rows }) {
  const key = (c, r) => `${c},${r}`
  const seeds = new Set()
  for (const cell of cells ?? []) {
    if (cell) seeds.add(key(cell.c, cell.r))
  }
  const found = new Map()
  for (const cell of cells ?? []) {
    if (!cell) continue
    for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const c = cell.c + dc
      const r = cell.r + dr
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue
      const k = key(c, r)
      if (seeds.has(k) || found.has(k)) continue
      found.set(k, { c, r })
    }
  }
  return [...found.values()]
}

// --- Slicing ---------------------------------------------------------------

// True when the piece silhouette is a plain rectangle/square. The legacy
// Special Pieces name "Rectangle" and the settings-facing name "Square" mean
// the same flat edges.
export function isSquareShape(shape) {
  return shape === 'Rectangle' || shape === 'Square'
}

// Classify a shape name into the outline it draws: 'square' (flat edges),
// 'irregular' (unconventional, per-edge varied knobs), or 'regular' (the
// classic uniform-interlocking jigsaw outline, also the default).
export function shapeKind(shape) {
  if (isSquareShape(shape)) return 'square'
  if (shape === 'Irregular') return 'irregular'
  return 'regular'
}

// Render one canvas per grid cell, clipped to the piece silhouette and filled
// with the matching crop of the master image. Browser-only.
export function slicePieces(
  master,
  { cols, rows, tabs, cell, shape = 'Regular', seed = 0, dpr = 1 },
) {
  const kind = shapeKind(shape)
  const isRect = kind === 'square'
  const irregular = kind === 'irregular'
  const padFrac = isRect ? 0.06 : PAD_FRAC
  const pieces = []
  const uW = master.width / cols
  const uH = master.height / rows

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const { cmds, pad } = buildPiecePath(cell, tabs, {
        c,
        r,
        cols,
        rows,
        padFrac,
        isRect,
        irregular,
        seed,
      })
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
