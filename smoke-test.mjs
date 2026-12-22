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
const { getGameById } = await vite.ssrLoadModule('/src/data/games.js')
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
  { name: 'home', entry: '/', must: ['Jigsaroo', 'Classic Jigsaw', 'Special Pieces'] },
  {
    name: 'setup classic',
    entry: '/setup/classic',
    must: ['Classic Jigsaw', '# of Pieces', 'Timer (min)', 'Rotation', 'Image', 'Random', 'Sunset', 'Start Game'],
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
    must: ['Settings', 'Image Library', 'Add picture', 'Sunset', 'Dusk Peaks', 'Aurora Dusk'],
  },
  {
    name: 'play classic',
    entry: {
      pathname: '/play/classic',
      state: { config: { pieces: 50, timer: 10, rotate: true } },
    },
    must: ['Classic Jigsaw', 'Pieces', '50', 'Rotation', 'On', 'Timer', '10 min', '10:00', 'board'],
  },
  {
    name: 'play special',
    entry: {
      pathname: '/play/special',
      state: { config: { pieces: 100, timer: 20, shape: 'Irregular', rotate: false } },
    },
    must: ['Special Pieces', 'Shape', 'Irregular', 'Rotation', 'Off', '100', '20 min', '20:00'],
  },
  { name: 'play missing config', entry: '/play/classic', must: ['No game setup'] },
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
assert(String(classic.fields[2].options) === '5,10,20', 'classic timer options')
const classicRotation = classic.fields[1]
assert(
  classicRotation &&
    classicRotation.type === 'toggle' &&
    classicRotation.default === true &&
    classicRotation.label === 'Rotation',
  'rotation toggle present, default-on',
)
assert(typeof SetupForm === 'function', 'SetupForm renders as component')

// Image library contract.
const { getImageById, getImages } = await vite.ssrLoadModule('/src/data/images.js')
const builtins = getImages().filter((image) => image.kind === 'generated')
assert(builtins.length >= 3, 'built-in images are always available')
assert(getImageById('gen-1')?.name === 'Sunset', 'image lookup by id')
assert(getImageById('missing-id') == null, 'unknown image id resolves to null')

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


await vite.close()
if (failed) {
  console.log(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll smoke checks passed ✔')