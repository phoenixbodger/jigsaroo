import { Link } from 'react-router-dom'
import { useImageLibrary } from '../state/ImageLibraryContext.jsx'
import ImageThumb from './ImageThumb.jsx'

export const RANDOM_IMAGE = 'random'

// Choose the cover image for a puzzle — either "Random" (pick from the whole
// library at play time) or a specific saved picture. The library itself is
// managed from the settings page.
export default function ImagePicker({ value, onChange }) {
  const { images } = useImageLibrary()

  return (
    <div className="image-picker">
      <div className="image-picker__grid" role="radiogroup" aria-label="Choose the puzzle image">
        <button
          type="button"
          role="radio"
          aria-checked={value === RANDOM_IMAGE}
          className={`image-picker__card${value === RANDOM_IMAGE ? ' is-selected' : ''}`}
          onClick={() => onChange(RANDOM_IMAGE)}
        >
          <span className="image-picker__thumb image-picker__thumb--random" aria-hidden="true">
            🎲
          </span>
          <span className="image-picker__name">Random</span>
        </button>

        {images.map((image) => (
          <button
            key={image.id}
            type="button"
            role="radio"
            aria-checked={value === image.id}
            className={`image-picker__card${value === image.id ? ' is-selected' : ''}`}
            onClick={() => onChange(image.id)}
          >
            <ImageThumb entry={image} className="image-picker__thumb" />
            <span className="image-picker__name">{image.name}</span>
          </button>
        ))}
      </div>

      <Link className="image-picker__manage" to="/settings">
        Manage library →
      </Link>
    </div>
  )
}