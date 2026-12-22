import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_CELLS,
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
  const shape = config.shape ?? 'Irregular'
  // Rotation is enabled by default; a game configures it off from setup by
  // sending `rotate: false`.
  const allowRotation = config.rotate !== false
  const grid = useMemo(() => chooseGrid(config.pieces), [config.pieces])

  const [seed, setSeed] = useState(1)
  const [stage, setStage] = useState(null)
  const [trayH, setTrayH] = useState(0)
  const [ready, setReady] = useState(false)
  const [preview, setPreview] = useState(false)
  const [previewSrc, setPreviewSrc] = useState(null)
  const [solved, setSolved] = useState(0)
  const [moves, setMoves] = useState(0)
  const [lastGrabbed, setLastGrabbed] = useState(null)

  const wrapRef = useRef(null)
  const layerRef = useRef(null)
  const gridRef = useRef(grid)
  const piecesRef = useRef([])
  const trayOrderRef = useRef([])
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

  // Lay the tray pieces out as a wrapping grid just below the board and size
  // the tray (and thus the wrapper) to fit them. Connected clusters are kept
  // together: each unit (cluster or singleton) gets one tray slot and its
  // members follow the root at their stored offsets.
  const reflowTray = useCallback(() => {
    if (!stage) return
    const order = trayOrderRef.current
    const pieces = piecesRef.current
    const pieceSize = pieces[0]?.size ?? stage.cell
    const slot = pieceSize * TRAY_SCALE + TRAY_GAP
    const trayW = stage.width
    const trayCols = Math.max(1, Math.floor((trayW - TRAY_PAD * 2 + TRAY_GAP) / slot))

    const units = []
    const seen = new Set()
    for (const idx of order) {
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
      root.ey = stage.height + BOARD_TRAY_GAP + TRAY_PAD + row * slot
      applyTransform(root)
      unit.members.forEach((m) => {
        if (m === root) return
        m.inTray = true
        m.ex = root.ex + (m.offX ?? 0)
        m.ey = root.ey + (m.offY ?? 0)
        applyTransform(m)
      })
    })
    const rows = units.length ? Math.ceil(units.length / trayCols) : 0
    setTrayH(rows ? TRAY_PAD * 2 + rows * slot - TRAY_GAP : TRAY_PAD * 2)
  }, [stage, applyTransform])
  // --- Refs kept in sync so the imperative handlers see fresh values --------
  const shellRef = useRef(null)
  const stageRef = useRef(stage)
  const movesRef = useRef(0)
  const solvedRef = useRef(0)
  const frozenRef = useRef(frozen)
  const startDragRef = useRef(null)
  const trySnapRef = useRef(null)
  const rotatePieceRef = useRef(rotatePiece)
  const reflowTrayRef = useRef(reflowTray)
  const onFirstMoveRef = useRef(onFirstMove)
  const onCompleteRef = useRef(onComplete)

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
    onFirstMoveRef.current = onFirstMove
  }, [onFirstMove])

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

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
    [setLastGrabbed],
  )

  useEffect(() => {
    startDragRef.current = startDrag
  }, [startDrag])

  // Randomly scatter the given pieces around the tray band under the board.
  const scatterPieces = useCallback(
    (st, pieces) => {
      const slot = st.cell * TRAY_SCALE + TRAY_GAP
      const trayCols = Math.max(1, Math.floor((st.width - TRAY_PAD * 2 + TRAY_GAP) / slot))
      const rows = Math.ceil(pieces.length / trayCols)
      const areaH = Math.max(TRAY_PAD * 2 + 20, rows * slot - TRAY_GAP + TRAY_PAD * 2)
      const top = st.height + BOARD_TRAY_GAP
      pieces.forEach((d) => {
        const visW = d.size * TRAY_SCALE
        const visH = d.size * TRAY_SCALE
        const xMin = TRAY_PAD
        const xMax = Math.max(xMin + 1, st.width - TRAY_PAD - visW)
        const yMin = top + TRAY_PAD
        const yMax = Math.max(yMin + 1, top + areaH - TRAY_PAD - visH)
        d.inTray = true
        d.rot =
          rotationRef.current && Math.random() < 0.3 ? Math.floor(Math.random() * 4) * 90 : 0
        d.ex = xMin + Math.random() * (xMax - xMin)
        d.ey = yMin + Math.random() * (yMax - yMin)
        applyTransform(d)
      })
      setTrayH(areaH)
    },
    [applyTransform],
  )

  const shuffleTray = useCallback(() => {
    const st = stageRef.current
    if (!st || frozenRef.current) return
    const loose = piecesRef.current.filter((p) => !p.placed)
    trayOrderRef.current = loose.map((p) => p.idx)
    scatterPieces(st, loose)
  }, [scatterPieces])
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
      const sliced = slicePieces(master, { cols, rows, tabs, cell, shape })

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
      trayOrderRef.current = pieces.map((p) => p.idx)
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
  }, [grid, seed, shape, scatterPieces, resolveMaster])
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
        setMoves((m) => m + 1)
        movesRef.current += 1
        // Keep the tray list in sync with what is actually in the tray: after a
        // free-form dock the merged cluster is on the board (inTray === false),
        // so it must leave the tray list even though it may not be placed yet.
        trayOrderRef.current = trayOrderRef.current.filter((idx) => {
          const p = piecesRef.current[idx]
          return p && p.inTray
        })
        reflowTrayRef.current()
        if (piecesRef.current.every((p) => p.placed)) {
          solvedRef.current = 1
          setSolved(1)
          onCompleteRef.current({ moves: movesRef.current })
        }
        return
      }

      // Dropped loose: park it in the tray or leave it floating on the board.
      const st = stageRef.current
      const group = drag.d.group
      const ids = new Set(group ? group.map((m) => m.idx) : [drag.d.idx])
      if (st && drag.d.ey >= st.height + BOARD_TRAY_GAP) {
        trayOrderRef.current = trayOrderRef.current
          .filter((idx) => !ids.has(idx))
          .concat([...ids])
        if (group) group.forEach((m) => { m.inTray = true })
        else drag.d.inTray = true
        reflowTrayRef.current()
      } else {
        trayOrderRef.current = trayOrderRef.current.filter((idx) => !ids.has(idx))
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
  }, [applyTransform])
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
          className="btn btn--ghost"
          onClick={shuffleTray}
          disabled={frozen || solved === 1}
        >
          Shuffle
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