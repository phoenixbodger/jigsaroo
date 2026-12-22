// Image library for the puzzle — a persistent list of pictures the player can
// choose from when setting up a puzzle. Built-in images are deterministic
// procedural art (represented by a seed, so they survive server-side rendering
// with no DOM). Custom pictures are user uploads stored as downscaled JPEG
// data URLs in localStorage. Browser-only functions are used lazily.
//
// Storage shape (localStorage): a JSON array of photo entries only. The
// built-in generated images are always present and can't be deleted.

import { MASTER_UNIT, coverCropImage, createMasterImage } from '../games/art.js'

const STORAGE_KEY = 'jigsaroo:images'
const MAX_UPLOAD_DIM = 1000
const THUMB_COLS = 4
const THUMB_ROWS = 3

// Built-in procedural defaults, present even with an empty library.
const DEFAULT_IMAGES = [
  { id: 'gen-1', kind: 'generated', seed: 1, name: 'Sunset' },
  { id: 'gen-2', kind: 'generated', seed: 2, name: 'Dusk Peaks' },
  { id: 'gen-3', kind: 'generated', seed: 3, name: 'Aurora Dusk' },
]

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// Photos only (generated images live in DEFAULT_IMAGES and are not stored).
function readStoredPhotos() {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p) => p && p.kind === 'photo' && typeof p.id === 'string' && typeof p.dataUrl === 'string',
    )
  } catch {
    return []
  }
}

function writeStoredPhotos(photos) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(photos))
  } catch {
    // Storage may be full or unavailable — fail silently rather than crash.
  }
}

// All available images: built-ins first, then the user's photos.
export function getImages() {
  return [...DEFAULT_IMAGES, ...readStoredPhotos()]
}

export function getImageById(id) {
  return getImages().find((image) => image.id === id) ?? null
}

// Read + downscale a File into a JPEG data URL small enough for localStorage.
function readAndDownscale(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the file'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, MAX_UPLOAD_DIM / Math.max(img.width, img.height))
        const width = Math.max(1, Math.round(img.width * scale))
        const height = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d').drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.onerror = () => reject(new Error('Could not decode the image'))
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

// Add a photo to the library. Returns the new entry (after persisting).
export async function addImage(file) {
  const dataUrl = await readAndDownscale(file)
  const photo = {
    id: createId(),
    kind: 'photo',
    name: file.name.replace(/\.[^.]+$/, '') || 'Untitled',
    dataUrl,
  }
  const photos = readStoredPhotos()
  photos.push(photo)
  writeStoredPhotos(photos)
  return photo
}

// Remove a photo by id. Built-in generated images cannot be deleted.
export function deleteImage(id) {
  if (typeof localStorage === 'undefined') return
  const photos = readStoredPhotos().filter((photo) => photo.id !== id)
  writeStoredPhotos(photos)
}

// Resolve an entry to a full-size master canvas ready for slicing into pieces.
export async function loadMasterImage(entry, cols, rows) {
  if (entry.kind === 'generated') {
    return createMasterImage(cols, rows, { seed: entry.seed })
  }
  const img = await loadImageElement(entry)
  return coverCropImage(img, cols * MASTER_UNIT, rows * MASTER_UNIT)
}

// Resolve an entry to a loaded HTMLImageElement (photos only; generated images
// need no element).
export function loadImageElement(entry) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load the image'))
    img.src = entry.dataUrl
  })
}

// A small data URL suitable for a thumbnail. Photos return their stored data
// URL directly; generated images are rendered from a small procedural master.
export function renderThumbnail(entry) {
  if (entry.kind === 'photo') return entry.dataUrl
  return createMasterImage(THUMB_COLS, THUMB_ROWS, { seed: entry.seed }).toDataURL(
    'image/jpeg',
    0.82,
  )
}