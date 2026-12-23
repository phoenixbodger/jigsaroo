// Quick render smoke test — mounts each route server-side and asserts content.
// Run with: node smoke-test.mjs
import { createServer } from 'vite'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const { default: App } = await vite.ssrLoadModule('/src/App.jsx')
const { getGameById, NO_TIMER } = await vite.ssrLoadModule('/src/data/games.js')
const { default: SetupForm } = await vite.ssrLoadModule('/src/components/SetupForm.jsx')

function render(entry) {
  return renderToString(
    React.createElement(MemoryRouter, { initialEntries: [entry] }, React.createElement(App)),
  )
    // renderToString inserts invisible comment separators between adjacent
    // text nodes; strip them so string assertions match what users see.
    .replace(/<!--[\s\S]*?-->/g, '')
}

const checks = [
  { name: 'home', entry: '/', must: ['Jigsaroo', 'Classic Jigsaw', 'Special Pieces', 'Stats'] },
  {
    name: 'setup classic',
    entry: '/setup/classic',
    must: ['Classic Jigsaw', '# of Pieces', 'Timer (min)', 'No timer', 'Rotation', 'Image', 'Random', 'Sunset', 'Start Game'],
    mustNot: ['Shape of Pieces'],
  },
  {
    name: 'setup special',
    entry: '/setup/special',
    must: ['Special Pieces', 'Shape of Pieces', 'Rectangle', 'Irregular', 'Timer (min)', 'Rotation', 'Image', 'Random', 'Dusk Peaks', 'Start Game'],
  },
  { name: 'setup unknown game', entry: '/setup/nope', must: ['find that game'] },
  {
    name: 'settings',
    entry: '/settings',
    must: ['Settings', 'Piece Shape', 'Regular', 'Square', 'Image Library', 'Add picture', 'Sunset', 'Dusk Peaks', 'Aurora Dusk'],
  },
  {
    name: 'play classic',
    entry: {
      pathname: '/play/classic',
      state: { config: { pieces: 50, timer: 10, rotate: true } },
    },
    must: ['Classic Jigsaw', 'Pieces', '50', 'Rotation', 'On', 'Timer', '10 min', '10:00', 'Elapsed', 'board', 'Shape', 'Regular', 'Hint'],
  },
  {
    name: 'play special',
    entry: {
      pathname: '/play/special',
      state: { config: { pieces: 100, timer: 20, shape: 'Irregular', rotate: false } },
    },
    must: ['Special Pieces', 'Shape', 'Irregular', 'Rotation', 'Off', '100', '20 min', '20:00'],
  },
  {
    name: 'play classic no timer',
    entry: {
      pathname: '/play/classic',
      state: { config: { pieces: 50, timer: NO_TIMER, rotate: true } },
    },
    must: ['Classic Jigsaw', 'Timer', 'No timer', 'Ready when you are', 'Start clock', '00:00', 'board'],
    mustNot: ['Time left', 'Elapsed'],
  },
  { name: 'play missing config', entry: '/play/classic', must: ['No game setup'] },
  { name: 'stats empty', entry: '/stats', must: ['Stats', 'No puzzles solved yet', 'Pick a puzzle'] },
]

let failed = 0
for (const check of checks) {
  const html = render(check.entry)
  const problems = []
  for (const text of check.must) {
    if (!html.includes(text)) problems.push(`missing: ${JSON.stringify(text)}`)
  }
  for (const text of check.mustNot ?? []) {
    if (html.includes(text)) problems.push(`unexpected: ${JSON.stringify(text)}`)
  }
  if (problems.length) {
    failed += 1
    console.log(`FAIL  ${check.name} — ${problems.join('; ')}`)
  } else {
    console.log(`PASS  ${check.name}`)
  }
}

// GitHub Pages serves the app from /jigsaroo/, so the router's basename must
// match Vite's base. Without it, location.pathname '/jigsaroo/' matches no
// route, falls through to the '*' redirect, and rewrites the URL to the
// domain root. Render at the deployed subpath to pin that down.
const subpathHtml = renderToString(
  React.createElement(
    MemoryRouter,
    { basename: '/jigsaroo/', initialEntries: ['/jigsaroo/'] },
    React.createElement(App),
  ),
).replace(/<!--[\s\S]*?-->/g, '')
const subpathProblems = []
if (!subpathHtml.includes('Classic Jigsaw')) subpathProblems.push('home route did not render')
if (!subpathHtml.includes('href="/jigsaroo/stats"')) subpathProblems.push('stats link is not prefixed')
if (!subpathHtml.includes('href="/jigsaroo/settings"')) subpathProblems.push('settings link is not prefixed')
if (subpathHtml.includes('href="/stats"')) subpathProblems.push('unprefixed link found')
if (subpathProblems.length) {
  failed += 1
  console.log(`FAIL  subpath basename — ${subpathProblems.join('; ')}`)
} else {
  console.log('PASS  subpath basename')
}

// Data contract: games config drives the right setup fields.
const classic = getGameById('classic')
const special = getGameById('special')
const assert = (cond, msg) => {
  if (!cond) {
    failed += 1
    console.log(`FAIL  data — ${msg}`)
  } else {
    console.log(`PASS  data — ${msg}`)
  }
}
assert(
  classic.fields.map((f) => f.label).join('|') === '# of Pieces|Rotation|Timer (min)|Image',
  'classic fields',
)
assert(
  special.fields.map((f) => f.label).join('|') ===
    '# of Pieces|Rotation|Shape of Pieces|Timer (min)|Image',
  'special fields',
)
assert(
  classic.fields[3] && classic.fields[3].type === 'image' && classic.fields[3].label === 'Image',
  'classic image field',
)
assert(
  special.fields[4] && special.fields[4].type === 'image' && special.fields[4].label === 'Image',
  'special image field',
)
assert(String(classic.fields[0].options) === '20,50,100', 'classic pieces options')
assert(String(special.fields[0].options) === '20,50,100', 'special pieces options')
assert(String(special.fields[2].options) === 'Rectangle,Irregular', 'special shape options')
assert(String(classic.fields[2].options) === '5,10,20,No timer', 'classic timer options')
assert(String(special.fields[3].options) === '5,10,20,No timer', 'special timer options')
const classicRotation = classic.fields[1]
assert(
  classicRotation &&
    classicRotation.type === 'toggle' &&
    classicRotation.default === true &&
    classicRotation.label === 'Rotation',
  'rotation toggle present, default-on',
)
assert(typeof SetupForm === 'function', 'SetupForm renders as component')
assert(classic.fixedShape === 'Regular', 'classic jigsaw is fixed to interlocking shape')

// Image library contract.
const { getImageById, getImages } = await vite.ssrLoadModule('/src/data/images.js')
const builtins = getImages().filter((image) => image.kind === 'generated')
assert(builtins.length >= 3, 'built-in images are always available')
assert(getImageById('gen-1')?.name === 'Sunset', 'image lookup by id')
assert(getImageById('missing-id') == null, 'unknown image id resolves to null')

// App settings contract (SSR-safe — there is no localStorage in Node).
const settings = await vite.ssrLoadModule('/src/data/settings.js')
const setting = (cond, msg) => {
  if (!cond) {
    failed += 1
    console.log(`FAIL  settings — ${msg}`)
  } else {
    console.log(`PASS  settings — ${msg}`)
  }
}
setting(settings.getShape() === 'Regular', 'default shape is Regular')
setting(String(settings.SHAPES) === 'Regular,Square', 'shape options are Regular and Square')
setting(settings.setShape('Square') === undefined, 'setShape is callable without localStorage')
setting(settings.getShape() === 'Regular', 'setShape is a no-op without localStorage')
setting(
  settings.SETTING_TO_GAME_SHAPE.Square === 'Rectangle' &&
    settings.SETTING_TO_GAME_SHAPE.Regular === undefined,
  'preference only maps a matching shape name',
)

// A preference only primes a picker when its name matches an option, so with
// the default Regular preference Special Pieces keeps its own default.
assert(
  render('/setup/special').includes('option-picker__option is-selected">Rectangle'),
  'Special Pieces keeps its own default shape without a matching preference',
)

// Stats contract: storage is SSR-safe without localStorage, the aggregation is
// pure, and the page renders stored results once storage is available.
const statsData = await vite.ssrLoadModule('/src/data/stats.js')
const statsCheck = (cond, msg) => {
  if (!cond) {
    failed += 1
    console.log(`FAIL  stats — ${msg}`)
  } else {
    console.log(`PASS  stats — ${msg}`)
  }
}
statsCheck(statsData.getResults().length === 0, 'no stored stats without localStorage')
const added = statsData.addResult({
  gameId: 'classic',
  pieces: 50,
  shape: 'Regular',
  rotate: true,
  timer: 10,
  timeSeconds: 125,
  moves: 40,
  image: 'Sunset',
  at: 1766400000000,
})
statsCheck(
  added.gameId === 'classic' && added.timeSeconds === 125 && added.moves === 40,
  'addResult returns a normalised entry without storage',
)
statsCheck(statsData.clearStats() === undefined, 'clearStats is callable without localStorage')
statsCheck(
  statsData.formatDuration(0) === '00:00' &&
    statsData.formatDuration(65) === '01:05' &&
    statsData.formatDuration(3725) === '1:02:05',
  'durations format as MM:SS and H:MM:SS',
)
statsCheck(
  statsData.formatDate(new Date(2026, 11, 22, 12, 0, 0).getTime()) === '22 Dec 2026',
  'dates format as day month year',
)
const sampleResults = [
  { gameId: 'classic', pieces: 50, shape: 'Regular', timer: 10, timeSeconds: 200, moves: 50, at: 1000 },
  { gameId: 'classic', pieces: 50, shape: 'Regular', timer: 10, timeSeconds: 100, moves: 30, at: 3000 },
  {
    gameId: 'special',
    pieces: 100,
    shape: 'Irregular',
    timer: NO_TIMER,
    timeSeconds: 400,
    moves: 80,
    at: 2000,
  },
]
const summary = statsData.summarizeResults(sampleResults, 2)
statsCheck(summary.totalGames === 3, 'summary counts every solve')
statsCheck(
  summary.totalSeconds === 700 && summary.averageSeconds === 233,
  'summary totals and averages time',
)
statsCheck(
  summary.fastest && summary.fastest.timeSeconds === 100,
  'summary tracks the fastest solve',
)
statsCheck(
  summary.byGame.classic?.count === 2 &&
    summary.byGame.classic.bestSeconds === 100 &&
    summary.byGame.classic.averageSeconds === 150 &&
    summary.byGame.classic.bestMoves === 30 &&
    summary.byGame.special?.bestSeconds === 400,
  'summary keeps per-game bests',
)
statsCheck(
  summary.recent.length === 2 && summary.recent[0].at === 3000 && summary.recent[1].at === 2000,
  'recent solves are newest first and limited',
)
statsCheck(
  statsData.summarizeResults([]).totalGames === 0 &&
    statsData.summarizeResults([]).recent.length === 0,
  'empty results summarise to zero',
)

// Give the SSR render a localStorage shim so the stats page sees stored
// results — the normal route checks above deliberately run without storage.
const memoryStore = new Map()
globalThis.localStorage = {
  getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
  setItem: (key, value) => memoryStore.set(key, String(value)),
  removeItem: (key) => memoryStore.delete(key),
}
statsData.addResult({ ...sampleResults[0], image: 'Sunset' })
statsData.addResult(sampleResults[1])
statsData.addResult(sampleResults[2])
statsCheck(statsData.getResults().length === 3, 'results persist through localStorage')
const statsHtml = render('/stats')
statsCheck(
  statsHtml.includes('Puzzles solved') &&
    statsHtml.includes('11:40') &&
    statsHtml.includes('03:53') &&
    statsHtml.includes('Classic Jigsaw') &&
    statsHtml.includes('2 solved') &&
    statsHtml.includes('Special Pieces') &&
    statsHtml.includes('Recent solves') &&
    statsHtml.includes('Clear stats') &&
    statsHtml.includes('No timer'),
  'stats page renders stored results',
)
statsCheck(
  !statsHtml.includes('No puzzles solved yet'),
  'populated stats page hides the empty state',
)
statsData.clearStats()
statsCheck(statsData.getResults().length === 0, 'clearStats removes stored results')
delete globalThis.localStorage

// Jigsaw engine contract.
const jigsaw = await vite.ssrLoadModule('/src/games/jigsaw.js')
const engine = (cond, msg) => {
  if (!cond) {
    failed += 1
    console.log(`FAIL  engine — ${msg}`)
  } else {
    console.log(`PASS  engine — ${msg}`)
  }
}
const g20 = jigsaw.chooseGrid(20)
engine(g20 && g20.cells === 20, 'chooseGrid(20) is exact')
const g50 = jigsaw.chooseGrid(50)
engine(g50 && g50.cells === 50, 'chooseGrid(50) is exact')
const g100 = jigsaw.chooseGrid(100)
engine(g100 && g100.cells === 100, 'chooseGrid(100) is exact')
const g75 = jigsaw.chooseGrid(75)
engine(g75 && g75.cells >= 75 && g75.cells - 75 <= 12, 'chooseGrid(75) rounds up near target')
engine(jigsaw.chooseGrid(jigsaw.MAX_CELLS + 1) == null, 'chooseGrid rejects oversized counts')

// Hint connectivity: a piece only connects to its orthogonal grid neighbours.
const cellsKey = (cells) => cells.map((cell) => `${cell.c},${cell.r}`).join('|')
const hintCentre = jigsaw.adjoiningCells([{ c: 4, r: 2 }], { cols: 10, rows: 6 })
engine(
  cellsKey(hintCentre) === '4,1|5,2|4,3|3,2',
  'interior piece connects to its four orthogonal neighbours',
)
const hintCorner = jigsaw.adjoiningCells([{ c: 0, r: 0 }], { cols: 3, rows: 3 })
engine(cellsKey(hintCorner) === '1,0|0,1', 'corner piece connects to two neighbours')
const hintCluster = jigsaw.adjoiningCells([{ c: 0, r: 0 }, { c: 1, r: 0 }], {
  cols: 3,
  rows: 3,
})
engine(
  cellsKey(hintCluster) === '0,1|2,0|1,1',
  'docked cluster connects to shared outside neighbours once',
)

const tabs = jigsaw.buildTabs(10, 6, 7)
engine(tabs.horizontal.length === 6 && tabs.horizontal[0].length === 9, 'tab grid horizontal shape')
engine(tabs.vertical.length === 5 && tabs.vertical[0].length === 10, 'tab grid vertical shape')
const leftPiece = jigsaw.buildPiecePath(100, tabs, {
  c: 4,
  r: 2,
  cols: 10,
  rows: 6,
  padFrac: 0.38,
})
const rightPiece = jigsaw.buildPiecePath(100, tabs, {
  c: 5,
  r: 2,
  cols: 10,
  rows: 6,
  padFrac: 0.38,
})
engine(leftPiece.cmds[0]?.op === 'M', 'piece path starts with a move')
engine(leftPiece.pad === 38, 'piece pad matches padFrac')
// Adjacent pieces must share the same edge sign so they interlock.
engine(Math.sign(tabs.horizontal[2][4]) !== 0, 'interior edges are never flat')
engine(leftPiece.cmds.length === rightPiece.cmds.length, 'neighbours draw equal geometry')
// Interlocking pieces are actually drawn with curves, not straight squares.
// Every curve segment must carry full bezier control points: a missing x1/y1
// turns into NaN in bezierCurveTo, which the canvas drops — flattening every
// tab back into a straight edge.
const tabbed = jigsaw.buildPiecePath(100, tabs, { c: 4, r: 2, cols: 10, rows: 6 })
const curveSegs = tabbed.cmds.filter((seg) => seg.op === 'C')
engine(curveSegs.length > 0, 'interlocking pieces are drawn with tab curves')
engine(
  curveSegs.every((seg) =>
    ['x1', 'y1', 'x2', 'y2', 'x', 'y'].every((key) => Number.isFinite(seg[key])),
  ),
  'curve segments carry full bezier control points',
)
// An interior piece with outward tabs on all four sides must bulge past its
// cell rect in every direction; if curves were dropped it would stay square.
// Horizontal [row][col] and vertical [row][col] signs are chosen so piece
// (1,1) in this 3x3 grid has a tab on its top, right, bottom and left.
const starTabs = {
  horizontal: [[1, 1], [-1, 1], [1, 1]],
  vertical: [[1, -1, 1], [1, 1, 1]],
}
const bulged = jigsaw.buildPiecePath(100, starTabs, { c: 1, r: 1, cols: 3, rows: 3 })
const bulgeXs = bulged.cmds.flatMap((seg) =>
  seg.op === 'C' ? [seg.x1, seg.x2, seg.x] : [seg.x],
)
const bulgeYs = bulged.cmds.flatMap((seg) =>
  seg.op === 'C' ? [seg.y1, seg.y2, seg.y] : [seg.y],
)
engine(
  Math.min(...bulgeXs) < bulged.pad &&
    Math.max(...bulgeXs) > bulged.pad + 100 &&
    Math.min(...bulgeYs) < bulged.pad &&
    Math.max(...bulgeYs) > bulged.pad + 100,
  'tabbed pieces protrude beyond the cell rect',
)

// Neighbours share each edge with opposite local signs, so one piece's tab
// is the other's blank instead of both knobs facing each other.
const anchor = { c: 4, r: 2, cols: 10, rows: 6 }
engine(
  jigsaw.edgeSign(tabs, anchor, 'right') === -jigsaw.edgeSign(tabs, { ...anchor, c: 5 }, 'left'),
  'horizontal neighbours get opposite edge signs',
)
engine(
  jigsaw.edgeSign(tabs, anchor, 'bottom') === -jigsaw.edgeSign(tabs, { ...anchor, r: 3 }, 'top'),
  'vertical neighbours get opposite edge signs',
)

// ...and their shared boundary coincides in world space: a protruding tab on
// one piece lands exactly where its neighbour has a concave blank.
function splitEdges(piece, cell) {
  const { cmds, pad } = piece
  const corners = [
    [pad + cell, pad],
    [pad + cell, pad + cell],
    [pad, pad + cell],
    [pad, pad],
  ]
  const edges = []
  let current = []
  let next = 0
  for (let i = 1; i < cmds.length && next < corners.length; i += 1) {
    current.push(cmds[i])
    const [cx, cy] = corners[next]
    if (Math.abs(cmds[i].x - cx) < 1e-6 && Math.abs(cmds[i].y - cy) < 1e-6) {
      edges.push(current)
      current = []
      next += 1
    }
  }
  return edges
}
const worldTabs = {
  horizontal: Array.from({ length: 3 }, () => [1, 1]),
  vertical: Array.from({ length: 2 }, () => [1, 1, 1]),
}
const pieceA = jigsaw.buildPiecePath(100, worldTabs, { c: 0, r: 0, cols: 3, rows: 3 })
const pieceB = jigsaw.buildPiecePath(100, worldTabs, { c: 1, r: 0, cols: 3, rows: 3 })
const worldPoints = (edge, ox, oy, start) =>
  [
    // An edge's first command starts from its corner rather than ending on it.
    [start[0] + ox, start[1] + oy],
    ...edge.flatMap((seg) =>
      seg.op === 'C'
        ? [
            [seg.x1 + ox, seg.y1 + oy],
            [seg.x2 + ox, seg.y2 + oy],
            [seg.x + ox, seg.y + oy],
          ]
        : [[seg.x + ox, seg.y + oy]],
    ),
  ]
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .sort()
const sharedA = worldPoints(
  splitEdges(pieceA, 100)[1],
  -pieceA.pad,
  -pieceA.pad,
  [pieceA.pad + 100, pieceA.pad],
)
const sharedB = worldPoints(
  splitEdges(pieceB, 100)[3],
  100 - pieceB.pad,
  -pieceB.pad,
  [pieceB.pad, pieceB.pad + 100],
)
engine(
  sharedA.length === sharedB.length && sharedA.every((point, i) => point === sharedB[i]),
  'neighbours trace the same shared boundary in world space',
)
engine(
  jigsaw
    .buildPiecePath(100, tabs, { c: 4, r: 2, cols: 10, rows: 6, isRect: true, padFrac: 0.06 })
    .cmds.every((seg) => seg.op === 'M' || seg.op === 'L'),
  'square pieces have straight edges only',
)
// Square silhouette naming maps to the same flat pieces as Rectangle.
engine(
  jigsaw.isSquareShape('Square') === true && jigsaw.isSquareShape('Rectangle') === true,
  'Square and Rectangle select flat pieces',
)
engine(
  jigsaw.shapeKind('Regular') === 'regular' &&
    jigsaw.shapeKind(undefined) === 'regular' &&
    jigsaw.shapeKind('Irregular') === 'irregular' &&
    jigsaw.shapeKind('Square') === 'square' &&
    jigsaw.shapeKind('Rectangle') === 'square',
  'shape names classify as regular, irregular or square',
)

// Irregular mode draws a different silhouette from the classic tabs, while
// its neighbours still trace the exact same shared boundary.
const regularCell = jigsaw.buildPiecePath(100, tabs, { c: 4, r: 2, cols: 10, rows: 6, seed: 7 })
const irregularCell = jigsaw.buildPiecePath(100, tabs, {
  c: 4,
  r: 2,
  cols: 10,
  rows: 6,
  irregular: true,
  seed: 7,
})
const signature = (piece) =>
  piece.cmds
    .map((seg) =>
      seg.op === 'C'
        ? `C${seg.x1.toFixed(2)},${seg.y1.toFixed(2)},${seg.x2.toFixed(2)},${seg.y2.toFixed(2)},${seg.x.toFixed(2)},${seg.y.toFixed(2)}`
        : `${seg.op}${seg.x.toFixed(2)},${seg.y.toFixed(2)}`,
    )
    .join('|')
engine(
  signature(irregularCell) !== signature(regularCell),
  'irregular pieces differ from the classic outline',
)
engine(
  irregularCell.cmds
    .filter((seg) => seg.op === 'C')
    .every((seg) =>
      ['x1', 'y1', 'x2', 'y2', 'x', 'y'].every((key) => Number.isFinite(seg[key])),
    ),
  'irregular curves carry full bezier control points',
)
const canvasLimit = 100 + 2 * irregularCell.pad
engine(
  irregularCell.cmds.every((seg) =>
    (seg.op === 'C' ? [seg.x1, seg.y1, seg.x2, seg.y2, seg.x, seg.y] : [seg.x, seg.y]).every(
      (value) => value >= 0 && value <= canvasLimit,
    ),
  ),
  'irregular overhang stays inside the padded canvas',
)
const irrTabs = {
  horizontal: Array.from({ length: 3 }, () => [1, 1]),
  vertical: Array.from({ length: 2 }, () => [1, 1, 1]),
}
const irrA = jigsaw.buildPiecePath(100, irrTabs, {
  c: 0,
  r: 0,
  cols: 3,
  rows: 3,
  irregular: true,
  seed: 9,
})
const irrB = jigsaw.buildPiecePath(100, irrTabs, {
  c: 1,
  r: 0,
  cols: 3,
  rows: 3,
  irregular: true,
  seed: 9,
})
const irrSharedA = worldPoints(
  splitEdges(irrA, 100)[1],
  -irrA.pad,
  -irrA.pad,
  [irrA.pad + 100, irrA.pad],
)
const irrSharedB = worldPoints(
  splitEdges(irrB, 100)[3],
  100 - irrB.pad,
  -irrB.pad,
  [irrB.pad, irrB.pad + 100],
)
engine(
  irrSharedA.length === irrSharedB.length && irrSharedA.every((point, i) => point === irrSharedB[i]),
  'irregular neighbours trace the same shared boundary in world space',
)

// Canvas fill()/clip() default to the nonzero winding rule. A doubled-back
// outline would fill the blank notches in, so sample the outline and check a
// blank notch centre sits outside the filled silhouette (winding 0).
function sampleOutline(cmds, steps = 12) {
  const points = []
  let cx = 0
  let cy = 0
  for (const seg of cmds) {
    if (seg.op === 'C') {
      for (let i = 1; i <= steps; i += 1) {
        const t = i / steps
        const mt = 1 - t
        points.push([
          mt * mt * mt * cx + 3 * mt * mt * t * seg.x1 + 3 * mt * t * t * seg.x2 + t * t * t * seg.x,
          mt * mt * mt * cy + 3 * mt * mt * t * seg.y1 + 3 * mt * t * t * seg.y2 + t * t * t * seg.y,
        ])
      }
      cx = seg.x
      cy = seg.y
    } else {
      cx = seg.x
      cy = seg.y
      points.push([cx, cy])
    }
  }
  return points
}
function windingAt(pt, poly) {
  let w = 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const cross = (b[0] - a[0]) * (pt[1] - a[1]) - (pt[0] - a[0]) * (b[1] - a[1])
    if (a[1] <= pt[1]) {
      if (b[1] > pt[1] && cross > 0) w += 1
    } else if (b[1] <= pt[1] && cross < 0) {
      w -= 1
    }
  }
  return w
}
const blankTabs = {
  horizontal: Array.from({ length: 3 }, () => [1, 1]),
  vertical: Array.from({ length: 2 }, () => [-1, -1, -1]),
}
const bottomBlank = jigsaw.buildPiecePath(100, blankTabs, { c: 0, r: 0, cols: 3, rows: 3 })
const leftBlank = jigsaw.buildPiecePath(100, blankTabs, { c: 1, r: 0, cols: 3, rows: 3 })
engine(
  windingAt([bottomBlank.pad + 50, bottomBlank.pad + 94], sampleOutline(bottomBlank.cmds)) === 0 &&
    windingAt([leftBlank.pad + 6, leftBlank.pad + 50], sampleOutline(leftBlank.cmds)) === 0,
  'concave blanks are cut out of the outline (nonzero winding)',
)
const irregularBlank = jigsaw.buildPiecePath(100, blankTabs, {
  c: 0,
  r: 0,
  cols: 3,
  rows: 3,
  irregular: true,
  seed: 4,
})
engine(
  windingAt([irregularBlank.pad + 50, irregularBlank.pad + 94], sampleOutline(irregularBlank.cmds)) === 0,
  'irregular concave blanks are cut out of the outline',
)


await vite.close()
if (failed) {
  console.log(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll smoke checks passed ✔')