import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_CELLS,
  adjoiningCells,
  buildTabs,
  chooseGrid,
  hash2,
  slicePieces,
} from '../games/jigsaw.js'
import { canvasToDataURL, createMasterImage } from '../games/art.js'
import { getImageById, getImages, loadMasterImage } from '../data/images.js'

const SNAP_FRAC = 0.55
const MAX_STAGE_HEIGHT = 620
const TRAY_PAD = 10
const TRAY_GAP = 8
const TRAY_SCALE = 0.7
const BOARD_TRAY_GAP = 12
const MAX_TRAYS = 5
const HINT_MS = 3000

// Stable map key for a solved-grid cell, matching pieces and hints by position.
const cellKey = (c, r) => `${c},${r}`

// Rotate a grid delta (in cells) by `r` quarter-turns clockwise (screen coords).
function rotDelta(dc, dr, r) {
  switch (((r % 4) + 4) % 4) {
    case 0: return [dc, dr]
    case 1: return [-dr, dc]
    case 2: return [-dc, -dr]
    case 3: return [dr, -dc]
    default: return [dc, dr]
  }
}

// Imperatively-managed board: a single wrapper holds the board on top and a
// tray below. Pieces are small canvases appended to one pieces layer and are
// positioned in wrapper coordinates, so they can float over the board or be
// parked (auto-arranged) in the tray. React owns the shell, toolbar, overlays.
export default function JigsawBoard({
  game,
  config,
  frozen = false,
  completeInfo = null,
  onFirstMove = () => {},
  onComplete = () => {},
  onRestartRequest = () => {},
}) {
  // The board has the final word on shape: a game's fixed shape (Classic
  // Jigsaw is always interlocking) beats anything from the config, so a stale
  // config or preference can never square it. Otherwise the config's explicit
  // choice wins, falling back to the classic tabbed silhouette.
  const shape = game.fixedShape ?? config.shape ?? 'Regular'
  // Rotation is enabled by default; a game configures it off from setup by
  // sending `rotate: false`.
  const allowRotation = config.rotate !== false
  const grid = useMemo(() => chooseGrid(config.pieces), [config.pieces])

  const [seed, setSeed] = useState(1)
  const [stage, setStage] = useState(null)
  const [trayH, setTrayH] = useState(0)
  const [trayLayout, setTrayLayout] = useState([])
  const [ready, setReady] = useState(false)
  const [preview, setPreview] = useState(false)
  const [previewSrc, setPreviewSrc] = useState(null)
  const [solved, setSolved] = useState(0)
  const [moves, setMoves] = useState(0)
  const [lastGrabbed, setLastGrabbed] = useState(null)
  const [hintOn, setHintOn] = useState(false)

  const wrapRef = useRef(null)
  const layerRef = useRef(null)
  const gridRef = useRef(grid)
  const piecesRef = useRef([])
  const traysRef = useRef([])
  const nextTrayKeyRef = useRef(1)
  const dragRef = useRef(null)
  const movedRef = useRef(false)
  const seedRef = useRef(seed)
  const boardHRef = useRef(0)
  const shapeRef = useRef(shape)
  const rotationRef = useRef(allowRotation)
  gridRef.current = grid
  shapeRef.current = shape
  rotationRef.current = allowRotation
  boardHRef.current = stage ? stage.height : 0

  const cells = grid ? grid.cells : 0

  const applyTransform = useCallback((d) => {
    const el = d?.el
    if (!el) return
    const scale = d.inTray ? TRAY_SCALE : 1
    el.style.transform = `translate(${d.ex}px, ${d.ey}px) rotate(${d.rot}deg) scale(${scale})`
  }, [])

  // Rotate a piece (and the group it belongs to) 90° clockwise. The cluster
  // pivots rigidly around its root: every member spins and its offset orbits.
  const rotatePiece = useCallback(
    (idx) => {
      if (!rotationRef.current) return
      const d = piecesRef.current[idx]
      if (!d || d.placed || frozen) return
      const group = d.group ?? [d]
      const root = group[0]
      group.forEach((m) => {
        const ox = m.offX ?? 0
        const oy = m.offY ?? 0
        m.rot = (m.rot + 90) % 360
        m.offX = -oy
        m.offY = ox
        m.ex = root.ex + m.offX
        m.ey = root.ey + m.offY
        applyTransform(m)
      })
      setLastGrabbed(idx)
    },
    [applyTransform, frozen],
  )

  // Compute the vertical bands each tray occupies below the board. Bands stack
  // top-to-bottom in tray order; a band's height fits the pieces assigned to it.
  const computeBands = useCallback((st) => {
    const pieceSize = piecesRef.current[0]?.size ?? st.cell
    const slot = pieceSize * TRAY_SCALE + TRAY_GAP
    const trayCols = Math.max(1, Math.floor((st.width - TRAY_PAD * 2 + TRAY_GAP) / slot))
    const pieces = piecesRef.current
    const bands = []
    let top = st.height + BOARD_TRAY_GAP
    for (const tray of traysRef.current) {
      const count = tray.slots.reduce((n, idx) => (pieces[idx] && pieces[idx].inTray ? n + 1 : n), 0)
      const rows = count ? Math.ceil(count / trayCols) : 0
      const height = TRAY_PAD * 2 + Math.max(rows * slot - TRAY_GAP, 28)
      bands.push({ key: tray.key, top, height, count })
      top += height
    }
    return { bands, slot, trayCols }
  }, [])

  // Remove any slot entries whose piece is no longer in its tray (i.e. pieces
  // that have moved onto the board). Keeps the tray lists in sync after a snap
  // or dock merges a cluster on the board.
  const pruneTrays = useCallback(() => {
    traysRef.current.forEach((tray) => {
      tray.slots = tray.slots.filter((idx) => {
        const p = piecesRef.current[idx]
        return p && p.inTray
      })
    })
  }, [])

  // Lay each tray's pieces out as a wrapping grid inside its own band and size
  // the tray area (and thus the wrapper) to fit all bands. Connected clusters
  // are kept together: each unit (cluster or singleton) gets one tray slot and
  // its members follow the root at their stored offsets.
  const reflowTray = useCallback(() => {
    if (!stage) return
    const pieces = piecesRef.current
    const { bands, slot, trayCols } = computeBands(stage)

    traysRef.current.forEach((tray) => {
      const band = bands.find((b) => b.key === tray.key)
      if (!band) return
      const units = []
      const seen = new Set()
      for (const idx of tray.slots) {
        if (seen.has(idx)) continue
        const d = pieces[idx]
        if (!d || !d.el) continue
        const group = d.group ?? [d]
        const root = group[0]
        // Only lay out what is really in the tray — a docked cluster that is
        // floating on the board (root.inTray === false) must stay where it is.
        if (!root || !root.inTray) continue
        units.push({ root, members: group })
        group.forEach((m) => seen.add(m.idx))
      }

      units.forEach((unit, i) => {
        const col = i % trayCols
        const row = Math.floor(i / trayCols)
        const root = unit.root
        root.inTray = true
        root.ex = TRAY_PAD + col * slot
        root.ey = band.top + TRAY_PAD + row * slot
        applyTransform(root)
        unit.members.forEach((m) => {
          if (m === root) return
          m.inTray = true
          m.ex = root.ex + (m.offX ?? 0)
          m.ey = root.ey + (m.offY ?? 0)
          applyTransform(m)
        })
      })
    })

    setTrayH(bands.reduce((n, b) => n + b.height, 0))
    setTrayLayout(bands.map(({ key, top, height, count }) => ({ key, top, height, count })))
  }, [stage, computeBands, applyTransform])
  // --- Refs kept in sync so the imperative handlers see fresh values --------
  const shellRef = useRef(null)
  const stageRef = useRef(stage)
  const movesRef = useRef(0)
  const solvedRef = useRef(0)
  const frozenRef = useRef(frozen)
  const startDragRef = useRef(null)
  const trySnapRef = useRef(null)
  const rotatePieceRef = useRef(rotatePiece)
  const computeBandsRef = useRef(computeBands)
  const pruneTraysRef = useRef(pruneTrays)
  const reflowTrayRef = useRef(reflowTray)
  const onFirstMoveRef = useRef(onFirstMove)
  const onCompleteRef = useRef(onComplete)
  const hintTimerRef = useRef(0)

  useEffect(() => {
    frozenRef.current = frozen
    if (frozen) {
      // Drop anything mid-drag when the timer runs out.
      const drag = dragRef.current
      if (drag) {
        drag.d.el.classList.remove('is-lifted')
        dragRef.current = null
      }
    }
  }, [frozen])

  useEffect(() => {
    stageRef.current = stage
  }, [stage])

  useEffect(() => {
    rotatePieceRef.current = rotatePiece
  }, [rotatePiece])

  useEffect(() => {
    reflowTrayRef.current = reflowTray
  }, [reflowTray])

  useEffect(() => {
    computeBandsRef.current = computeBands
  }, [computeBands])

  useEffect(() => {
    pruneTraysRef.current = pruneTrays
  }, [pruneTrays])

  useEffect(() => {
    onFirstMoveRef.current = onFirstMove
  }, [onFirstMove])

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  // --- Hint ---------------------------------------------------------------
  // Forget any hint highlight and stop its auto-clear timer.
  const clearHint = useCallback(() => {
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = 0
    }
    piecesRef.current.forEach((p) => p.el.classList.remove('is-hint', 'is-hint-origin'))
    setHintOn(false)
  }, [])

  // Highlight the pieces that connect to the last grabbed piece: its
  // orthogonal neighbours in the solved grid — or the neighbours of the whole
  // docked cluster it belongs to — wherever those pieces currently sit (tray,
  // board or placed). The highlight fades after a few seconds.
  const showHint = useCallback(() => {
    const d = lastGrabbed != null ? piecesRef.current[lastGrabbed] : null
    const st = stageRef.current
    if (!d || !st || frozenRef.current || solvedRef.current) return
    const group = d.group ?? [d]
    const cells = group.map((m) => ({ c: m.c, r: m.r }))
    const connectors = new Set(
      adjoiningCells(cells, { cols: st.cols, rows: st.rows }).map((cell) =>
        cellKey(cell.c, cell.r),
      ),
    )
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    piecesRef.current.forEach((p) => {
      p.el.classList.remove('is-hint', 'is-hint-origin')
      if (connectors.has(cellKey(p.c, p.r))) p.el.classList.add('is-hint')
      else if (group.includes(p)) p.el.classList.add('is-hint-origin')
    })
    setHintOn(true)
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = 0
      clearHint()
    }, HINT_MS)
  }, [lastGrabbed, clearHint])

  // Drop any pending hint timer when the board unmounts.
  useEffect(
    () => () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    },
    [],
  )

  // Briefly animate a snap-to-grid (the transition comes from .is-snapping).
  const snapAnimate = useCallback(
    (group) => {
      group.forEach((m) => {
        m.el.classList.add('is-snapping')
        applyTransform(m)
      })
      window.setTimeout(() => {
        group.forEach((m) => m.el.classList.remove('is-snapping'))
      }, 240)
    },
    [applyTransform],
  )
  // Snap a piece (or the group it belongs to) into its exact board position,
  // or dock it onto any matching neighbour to grow a cluster — whether or not
  // either side sits on the board yet. Returns true when snapped/docked.
  const trySnap = useCallback(
    (d) => {
      const st = stageRef.current
      if (!st) return false
      const cell = st.cell
      const thr = SNAP_FRAC * cell

      // 1) Grid snap: an upright piece (or upright cluster) locks to the board
      // when the grabbed piece is at its own grid cell.
      if (d.rot % 360 === 0) {
        const tx = d.c * cell - d.pad
        const ty = d.r * cell - d.pad
        if (Math.abs(d.ex - tx) < thr && Math.abs(d.ey - ty) < thr) {
          const group = d.group ?? [d]
          const root = group[0]
          group.forEach((m) => {
            m.ex = m.c * cell - m.pad
            m.ey = m.r * cell - m.pad
            m.inTray = false
            m.placed = true
            m.group = group
            m.el.classList.add('is-placed')
          })
          group.forEach((m) => {
            m.offX = m.ex - root.ex
            m.offY = m.ey - root.ey
          })
          snapAnimate(group)
          return true
        }
      }

      // 2) Free-form dock: snap the closest matching edge between the dragged
      // group and any other piece on the board. Both sides must share the same
      // orientation; the distance test uses piece centres so rotated clusters
      // dock correctly too.
      const gA = d.group ?? [d]
      const r = Math.round(((d.rot % 360) / 90) % 4)
      let best = null
      for (const a of gA) {
        if (a.inTray) continue
        const acx = a.ex + a.size / 2
        const acy = a.ey + a.size / 2
        for (const p of piecesRef.current) {
          if (p === a || p.inTray) continue
          if (p.group && p.group === gA) continue
          if (p.rot % 360 !== a.rot % 360) continue
          const dc = a.c - p.c
          const dr = a.r - p.r
          if (Math.abs(dc) + Math.abs(dr) !== 1) continue
          const [dx, dy] = rotDelta(dc, dr, r)
          const dist = Math.hypot(
            acx - (p.ex + p.size / 2 + dx * cell),
            acy - (p.ey + p.size / 2 + dy * cell),
          )
          if (dist < thr && (!best || dist < best.dist)) best = { p, dist }
        }
      }

      if (best) {
        const p = best.p
        const gB = p.group ?? [p]
        const root = gB[0]
        const placed = p.placed
        const merged = gA.concat(gB)
        gA.forEach((m) => {
          const [dx, dy] = rotDelta(m.c - p.c, m.r - p.r, r)
          m.ex = p.ex + dx * cell
          m.ey = p.ey + dy * cell
          m.inTray = false
          m.placed = placed
          m.group = merged
          m.el.classList.toggle('is-placed', placed)
        })
        merged.forEach((m) => {
          m.offX = m.ex - root.ex
          m.offY = m.ey - root.ey
          m.group = merged
          m.placed = placed
          m.inTray = false
        })
        snapAnimate(merged)
        return true
      }
      return false
    },
    [snapAnimate],
  )

  useEffect(() => {
    trySnapRef.current = trySnap
  }, [trySnap])

  // Start dragging a piece (or the whole group it belongs to).
  const startDrag = useCallback(
    (e, d) => {
      if (frozenRef.current || solvedRef.current) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const shell = shellRef.current
      if (!shell) return
      clearHint()
      const rect = shell.getBoundingClientRect()
      dragRef.current = {
        d,
        dx: e.clientX - rect.left - d.ex,
        dy: e.clientY - rect.top - d.ey,
        offX: d.offX ?? 0,
        offY: d.offY ?? 0,
        group: d.group,
        moved: false,
      }
      if (d.group) d.group.forEach((m) => { m.el.style.zIndex = '900' })
      else d.el.style.zIndex = '900'
      d.el.classList.add('is-lifted')
      setLastGrabbed(d.idx)
    },
    [setLastGrabbed, clearHint],
  )

  useEffect(() => {
    startDragRef.current = startDrag
  }, [startDrag])

  // Randomly scatter the given pieces around their own tray bands under the
  // board. Each piece stays in the tray it belongs to — shuffling never mixes
  // your sorting between trays.
  const scatterPieces = useCallback(
    (st, pieces) => {
      const { bands } = computeBands(st)
      pieces.forEach((d) => {
        const key =
          traysRef.current.find((t) => t.slots.includes(d.idx))?.key ?? traysRef.current[0]?.key
        const band = bands.find((b) => b.key === key) ?? bands[0]
        if (!band) return
        const visW = d.size * TRAY_SCALE
        const visH = d.size * TRAY_SCALE
        const xMin = TRAY_PAD
        const xMax = Math.max(xMin + 1, st.width - TRAY_PAD - visW)
        const yMin = band.top + TRAY_PAD
        const yMax = Math.max(yMin + 1, band.top + band.height - TRAY_PAD - visH)
        d.inTray = true
        d.rot =
          rotationRef.current && Math.random() < 0.3 ? Math.floor(Math.random() * 4) * 90 : 0
        d.ex = xMin + Math.random() * (xMax - xMin)
        d.ey = yMin + Math.random() * (yMax - yMin)
        applyTransform(d)
      })
      setTrayH(bands.reduce((n, b) => n + b.height, 0))
      setTrayLayout(bands.map(({ key, top, height, count }) => ({ key, top, height, count })))
    },
    [applyTransform, computeBands],
  )

  const shuffleTray = useCallback(() => {
    const st = stageRef.current
    if (!st || frozenRef.current) return
    clearHint()
    const loose = piecesRef.current.filter((p) => !p.placed)
    scatterPieces(st, loose)
  }, [scatterPieces, clearHint])

  // Append an empty tray band below the last one, and (re)lay the trays out.
  const addTray = useCallback(() => {
    if (frozenRef.current || solvedRef.current || !stageRef.current) return
    if (traysRef.current.length >= MAX_TRAYS) return
    traysRef.current.push({ key: nextTrayKeyRef.current++, slots: [] })
    reflowTrayRef.current()
  }, [])

  // Remove the bottom tray, folding any pieces it held into the tray above so
  // nothing is lost. At least one tray always remains.
  const removeTray = useCallback(() => {
    if (frozenRef.current || solvedRef.current || !stageRef.current) return
    const trays = traysRef.current
    if (trays.length <= 1) return
    const removed = trays.pop()
    const dest = trays[trays.length - 1]
    if (dest) {
      dest.slots = dest.slots.concat(
        removed.slots.filter((idx) => {
          const p = piecesRef.current[idx]
          return p && p.inTray
        }),
      )
    }
    reflowTrayRef.current()
  }, [])
  // Resolve the puzzle's cover image to a full-size master canvas. If a
  // specific image was chosen, load it; otherwise (or if it's gone from the
  // library) pick a random one from the library, falling back to procedural
  // art when nothing is available.
  const resolveMaster = useCallback(
    async (cols, rows) => {
      const target = config.image
      if (target && target !== 'random') {
        const entry = getImageById(target)
        if (entry) {
          try {
            return await loadMasterImage(entry, cols, rows)
          } catch {
            // Fall through to a random pick below.
          }
        }
      }
      const all = getImages()
      if (all.length) {
        const entry = all[Math.floor(Math.random() * all.length)]
        try {
          return await loadMasterImage(entry, cols, rows)
        } catch {
          // Fall through to procedural art.
        }
      }
      return createMasterImage(cols, rows, { seed })
    },
    [config.image, seed],
  )

  // Build the imperative board: pieces layer, master image, sliced canvases.
  useEffect(() => {
    if (!grid) return
    const wrap = wrapRef.current
    const shell = shellRef.current
    if (!wrap || !shell) return
    let cancelled = false

    const cols = grid.cols
    const rows = grid.rows
    const maxW = Math.max(260, wrap.clientWidth)
    const cell = Math.floor(Math.min(maxW / cols, MAX_STAGE_HEIGHT / rows))
    const width = cell * cols
    const height = cell * rows
    const nextStage = { cols, rows, cell, width, height }

    const build = async () => {
      if (cancelled) return
      setReady(false)
      clearHint()
      setLastGrabbed(null)
      const master = await resolveMaster(cols, rows)
      if (cancelled) return

      if (layerRef.current && layerRef.current.parentNode === shell) {
        shell.removeChild(layerRef.current)
      }
      const layer = document.createElement('div')
      layer.className = 'board__pieces'
      shell.appendChild(layer)
      layerRef.current = layer

      const tabs = buildTabs(cols, rows, seed)
      const sliced = slicePieces(master, { cols, rows, tabs, cell, shape, seed })

      const pieces = sliced.map((s, idx) => ({
        el: s.canvas,
        idx,
        c: s.c,
        r: s.r,
        size: s.size,
        pad: s.pad,
        ex: 0,
        ey: 0,
        rot: 0,
        inTray: true,
        placed: false,
        group: null,
        offX: 0,
        offY: 0,
      }))
      piecesRef.current = pieces
      traysRef.current = [{ key: 1, slots: pieces.map((p) => p.idx) }]
      nextTrayKeyRef.current = 2
      dragRef.current = null

      // The grid-patterned layer covers just the board area; tray pieces float
      // below it inside the shell.
      layer.style.top = '0'
      layer.style.left = '0'
      layer.style.width = `${width}px`
      layer.style.height = `${height}px`

      pieces.forEach((d) => {
        const el = d.el
        el.className = 'jps-piece'
        el.style.width = `${d.size}px`
        el.style.height = `${d.size}px`
        el.style.zIndex = String(20 + d.idx)
        el.addEventListener('pointerdown', (e) => startDragRef.current(e, d))
        el.addEventListener('dblclick', (e) => {
          e.preventDefault()
          if (!rotationRef.current) return
          rotatePieceRef.current(d.idx)
        })
        layer.appendChild(el)
      })

      setStage(nextStage)
      setReady(true)
      setSolved(0)
      solvedRef.current = 0
      setMoves(0)
      movesRef.current = 0
      setPreviewSrc(canvasToDataURL(master))

      scatterPieces(nextStage, pieces)
    }

    build()

    return () => {
      cancelled = true
      if (layerRef.current && layerRef.current.parentNode === shell) {
        shell.removeChild(layerRef.current)
      }
    }
  }, [grid, seed, shape, scatterPieces, resolveMaster, clearHint])
  // Global drag follow + drop handling (attached once; handlers read refs).
  useEffect(() => {
    const onMove = (e) => {
      const drag = dragRef.current
      if (!drag) return
      e.preventDefault()
      const shell = shellRef.current
      if (!shell) return
      const rect = shell.getBoundingClientRect()
      const x = e.clientX - rect.left - drag.dx
      const y = e.clientY - rect.top - drag.dy

      if (!drag.moved) {
        if (Math.abs(x - drag.d.ex) < 3 && Math.abs(y - drag.d.ey) < 3) return
        drag.moved = true
        movedRef.current = true
        onFirstMoveRef.current()
        const group = drag.group
        if (group) {
          group.forEach((m) => {
            m.placed = false
            m.inTray = false
            m.el.classList.remove('is-snapping', 'is-placed')
          })
        } else {
          drag.d.inTray = false
          drag.d.el.classList.remove('is-snapping', 'is-placed')
        }
      }

      drag.d.ex = x
      drag.d.ey = y
      if (drag.group && drag.group.length > 1) {
        drag.group.forEach((m) => {
          if (m === drag.d) return
          m.ex = x + (m.offX ?? 0) - (drag.offX ?? 0)
          m.ey = y + (m.offY ?? 0) - (drag.offY ?? 0)
          applyTransform(m)
        })
      }
      applyTransform(drag.d)
    }

    const endDrag = () => {
      const drag = dragRef.current
      if (!drag) return
      dragRef.current = null
      drag.d.el.classList.remove('is-lifted')
      const restoreZ = (m) => {
        m.el.style.zIndex = String(20 + m.idx)
      }
      if (drag.group) drag.group.forEach(restoreZ)
      else restoreZ(drag.d)
      if (!drag.moved || frozenRef.current || solvedRef.current) return

      if (trySnapRef.current(drag.d)) {
        clearHint()
        setMoves((m) => m + 1)
        movesRef.current += 1
        // Keep every tray list in sync with what is actually in the trays:
        // after a free-form dock the merged cluster is on the board
        // (inTray === false), so it must leave the tray lists even though it
        // may not be placed yet.
        pruneTraysRef.current()
        reflowTrayRef.current()
        if (piecesRef.current.every((p) => p.placed)) {
          solvedRef.current = 1
          setSolved(1)
          onCompleteRef.current({ moves: movesRef.current })
        }
        return
      }

      // Dropped loose: park it in the tray band it landed in, or leave it
      // floating on the board.
      const st = stageRef.current
      const group = drag.d.group
      const ids = new Set(group ? group.map((m) => m.idx) : [drag.d.idx])
      if (st && drag.d.ey >= st.height + BOARD_TRAY_GAP) {
        const { bands } = computeBandsRef.current(st)
        let target = bands.find((b) => drag.d.ey >= b.top && drag.d.ey < b.top + b.height)
        if (!target) target = bands[bands.length - 1] // below the lowest band — keep it in the last tray
        // A piece can live in exactly one tray, so pull it out of every tray
        // first, then slot it into the band it landed in.
        traysRef.current.forEach((t) => {
          t.slots = t.slots.filter((idx) => !ids.has(idx))
        })
        const tray = target && traysRef.current.find((t) => t.key === target.key)
        if (tray) tray.slots = tray.slots.concat([...ids])
        if (group) group.forEach((m) => { m.inTray = true })
        else drag.d.inTray = true
        reflowTrayRef.current()
      } else {
        traysRef.current.forEach((t) => {
          t.slots = t.slots.filter((idx) => !ids.has(idx))
        })
        if (group) group.forEach((m) => { m.inTray = false })
        else drag.d.inTray = false
      }
    }

    const onUp = (e) => {
      const d = dragRef.current && dragRef.current.d
      if (d && d.el.hasPointerCapture && d.el.hasPointerCapture(e.pointerId)) {
        d.el.releasePointerCapture(e.pointerId)
      }
      endDrag()
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [applyTransform, clearHint])
  const boardArea = stage
    ? { width: stage.width, height: stage.height }
    : { width: '100%', height: '100%' }
  const shellH = stage ? stage.height + BOARD_TRAY_GAP + trayH : 0

  return (
    <div className="board">
      <div className="board__toolbar">
        <button
          type="button"
          className={`btn btn--ghost${preview ? ' is-active' : ''}`}
          onClick={() => setPreview((v) => !v)}
        >
          {preview ? 'Hide preview' : 'Preview'}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => lastGrabbed != null && rotatePiece(lastGrabbed)}
          disabled={!allowRotation || lastGrabbed == null || frozen || solved === 1}
          title={allowRotation ? 'Rotate the last grabbed piece' : 'Rotation is disabled for this game'}
        >
          Rotate
        </button>
        <button
          type="button"
          className={`btn btn--ghost${hintOn ? ' is-active' : ''}`}
          onClick={showHint}
          disabled={!ready || frozen || solved === 1 || lastGrabbed == null}
          title={
            lastGrabbed == null
              ? 'Grab a piece first — Hint highlights the pieces that connect to it'
              : 'Highlight the pieces that connect to the last grabbed piece'
          }
        >
          Hint
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={shuffleTray}
          disabled={frozen || solved === 1}
        >
          Shuffle
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={addTray}
          disabled={!ready || frozen || solved === 1 || trayLayout.length >= MAX_TRAYS}
          title={trayLayout.length >= MAX_TRAYS ? `At most ${MAX_TRAYS} trays` : 'Add an empty sorting tray below the board'}
        >
          + Tray
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={removeTray}
          disabled={!ready || frozen || solved === 1 || trayLayout.length <= 1}
          title={trayLayout.length <= 1 ? 'At least one tray is required' : 'Remove the last tray and fold its pieces into the tray above'}
        >
          − Tray
        </button>
        <button type="button" className="btn btn--ghost" onClick={onRestartRequest}>
          Restart
        </button>
      </div>

      <div className="board__wrap" ref={wrapRef}>
        <div
          ref={shellRef}
          className="board__shell"
          style={{
            position: 'relative',
            flex: '0 0 auto',
            maxWidth: '100%',
            width: stage ? stage.width : 0,
            height: shellH,
          }}
        >
          <div className="board__stage" style={boardArea}>
            {preview && previewSrc && (
              <img className="board__preview" src={previewSrc} alt="Puzzle preview" draggable={false} />
            )}
          </div>

          {trayLayout.map((band, i) => (
            <div
              key={band.key}
              className={`board__tray${band.count === 0 ? ' is-empty' : ''}`}
              style={{ top: band.top, height: band.height }}
              title={`Tray ${i + 1} — ${band.count} piece${band.count === 1 ? '' : 's'}`}
            >
              <span className="board__tray-label">Tray {i + 1}</span>
            </div>
          ))}

          {!ready && <div className="board__loading">Building pieces…</div>}

          {ready && (solved === 1 || completeInfo) && !frozen && (
            <div className="board__overlay" style={boardArea}>
              <span className="board__overlay-icon">🎉</span>
              <h3>Puzzle complete!</h3>
              <p className="board__overlay-stats">
                {completeInfo
                  ? `${completeInfo.moves} moves in ${completeInfo.timeLabel}`
                  : `${moves} moves`}
              </p>
              <div className="board__overlay-actions">
                <button type="button" className="btn btn--primary" onClick={onRestartRequest}>
                  Play again
                </button>
              </div>
            </div>
          )}

          {ready && frozen && !solved && !completeInfo && (
            <div className="board__overlay" style={boardArea}>
              <span className="board__overlay-icon">⏰</span>
              <h3>Time&rsquo;s up!</h3>
              <p>Restart to have another go at it.</p>
              <div className="board__overlay-actions">
                <button type="button" className="btn btn--primary" onClick={onRestartRequest}>
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}