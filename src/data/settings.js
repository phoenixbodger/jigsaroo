// App settings — lightweight preferences that survive reloads, kept in
// localStorage. Browser-only functions are used lazily and always fall back
// to a safe default so server-side rendering (Node) keeps working.
//
// Storage shape (localStorage): a single JSON object under one key, so future
// settings slot in without extra keys.

const STORAGE_KEY = 'jigsaroo:settings'

export const SHAPE_IDS = {
  regular: 'Regular',
  square: 'Square',
}

export const SHAPES = [SHAPE_IDS.regular, SHAPE_IDS.square]

// Preserve the classic look unless the player changes it.
export const DEFAULT_SHAPE = SHAPE_IDS.regular

// Translate the user-facing preference into the shape values games use.
// "Square" is a plain rectangle, matching the Special Pieces "Rectangle"
// option. "Regular" (classic interlocking tabs) has no matching option in the
// Special Pieces picker, so that game keeps its own default.
export const SETTING_TO_GAME_SHAPE = {
  [SHAPE_IDS.square]: 'Rectangle',
}

function readSettings() {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeSettings(settings) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage may be full or unavailable — fail silently rather than crash.
  }
}

// The stored piece shape, or the default if nothing was stored (or the stored
// value is unknown — storage may be stale or hand-edited).
export function getShape() {
  const value = readSettings().shape
  return SHAPES.includes(value) ? value : DEFAULT_SHAPE
}

export function setShape(shape) {
  if (!SHAPES.includes(shape)) return
  writeSettings({ ...readSettings(), shape })
}