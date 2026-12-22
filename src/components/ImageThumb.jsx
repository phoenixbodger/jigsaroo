import { useEffect, useState } from 'react'
import { renderThumbnail } from '../data/images.js'

// A thumbnail for an image-library entry. Photos have their data URL ready
// immediately; generated images are rendered from a small procedural master
// (browser-only) via an effect, showing a placeholder until then.
export default function ImageThumb({ entry, className = '' }) {
  const [src, setSrc] = useState(entry.kind === 'photo' ? entry.dataUrl : null)

  useEffect(() => {
    if (entry.kind === 'generated') {
      setSrc(renderThumbnail(entry))
    }
  }, [entry])

  if (src) {
    return <img className={className} src={src} alt={entry.name} draggable={false} />
  }
  return <span className={`${className} image-picker__thumb--placeholder`} aria-hidden="true" />
}