// Puzzle statistics — one entry per finished puzzle, kept in localStorage.
// Browser-only functions are used lazily and always fall back to safe defaults
// so server-side rendering (Node) keeps working.
//
// Storage shape (localStorage): a JSON array of result entries, oldest first,
// capped at MAX_RESULTS so storage can never grow without bound.

const STORAGE_KEY = 'jigsaroo:stats'
export const MAX_RESULTS = 200

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

// Coerce one result into the shape the stats page reads, so hand-edited or
// stale storage can never break the summary.
function normaliseResult(result) {
  const entry = result && typeof result === 'object' ? result : {}
  const at = Number(entry.at)
  return {
    gameId: typeof entry.gameId === 'string' ? entry.gameId : '',
    pieces: Math.max(0, Math.round(Number(entry.pieces) || 0)),
    shape: typeof entry.shape === 'string' ? entry.shape : 'Regular',
    rotate: entry.rotate !== false,
    timer:
      typeof entry.timer === 'string' || typeof entry.timer === 'number' ? entry.timer : null,
    timeSeconds: Math.max(0, Math.round(Number(entry.timeSeconds) || 0)),
    moves: Math.max(0, Math.round(Number(entry.moves) || 0)),
    image: typeof entry.image === 'string' ? entry.image : 'Random',
    at: Number.isFinite(at) && at > 0 ? at : Date.now(),
  }
}

// All stored results, oldest first.
export function getResults() {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry) => entry && typeof entry === 'object').map(normaliseResult)
  } catch {
    return []
  }
}

// Record a finished puzzle and persist it. Keeps only the newest MAX_RESULTS.
export function addResult(result) {
  const entry = normaliseResult(result)
  if (typeof localStorage === 'undefined') return entry
  const next = [...getResults(), entry].slice(-MAX_RESULTS)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage may be full or unavailable — fail silently rather than crash.
  }
  return entry
}

// Remove every stored result (the stats page's "Clear stats" action).
export function clearStats() {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage may be unavailable — nothing to clear.
  }
}

// Seconds -> "MM:SS", or "H:MM:SS" once past an hour.
export function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const pad = (n) => String(n).padStart(2, '0')
  return hours ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`
}

// Timestamp (ms) -> "22 Dec 2026"; deterministic on server and browser.
export function formatDate(timestamp) {
  const date = new Date(Number(timestamp))
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`
}

// Roll stored results up into the numbers the stats page shows: overall
// totals, one bucket per game id, and the newest solves first.
export function summarizeResults(results, recentLimit = 10) {
  const list = (Array.isArray(results) ? results : []).map(normaliseResult)
  const buckets = new Map()
  let totalSeconds = 0
  let fastest = null

  for (const entry of list) {
    totalSeconds += entry.timeSeconds
    if (!fastest || entry.timeSeconds < fastest.timeSeconds) fastest = entry
    let bucket = buckets.get(entry.gameId)
    if (!bucket) {
      bucket = { count: 0, seconds: 0, bestSeconds: Infinity, bestMoves: Infinity }
      buckets.set(entry.gameId, bucket)
    }
    bucket.count += 1
    bucket.seconds += entry.timeSeconds
    if (entry.timeSeconds < bucket.bestSeconds) bucket.bestSeconds = entry.timeSeconds
    if (entry.moves < bucket.bestMoves) bucket.bestMoves = entry.moves
  }

  const byGame = {}
  for (const [gameId, bucket] of buckets) {
    byGame[gameId] = {
      count: bucket.count,
      averageSeconds: Math.round(bucket.seconds / bucket.count),
      bestSeconds: bucket.bestSeconds === Infinity ? 0 : bucket.bestSeconds,
      bestMoves: bucket.bestMoves === Infinity ? 0 : bucket.bestMoves,
    }
  }

  const recent = [...list].sort((a, b) => b.at - a.at).slice(0, Math.max(0, recentLimit))

  return {
    totalGames: list.length,
    totalSeconds,
    averageSeconds: list.length ? Math.round(totalSeconds / list.length) : 0,
    fastest,
    byGame,
    recent,
  }
}
