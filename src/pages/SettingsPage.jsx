import { Link } from 'react-router-dom'
import ImageThumb from '../components/ImageThumb.jsx'
import { useImageLibrary } from '../state/ImageLibraryContext.jsx'

export default function SettingsPage() {
  const { images, addImage, deleteImage } = useImageLibrary()
  const photos = images.filter((image) => image.kind === 'photo')

  const handleAdd = (event) => {
    const file = event.target.files && event.target.files[0]
    if (file) addImage(file)
    event.target.value = ''
  }

  const handleDelete = (image) => {
    if (window.confirm(`Delete “${image.name}” from your image library?`)) {
      deleteImage(image.id)
    }
  }

  return (
    <div className="page">
      <header className="page__head">
        <Link className="back-link" to="/">
          ← All games
        </Link>
        <h1>Settings</h1>
        <p className="page__tagline">Manage the pictures your puzzles are built from.</p>
      </header>

      <section className="setup-card">
        <div className="library-head">
          <h2 className="library-head__title">Image Library</h2>
          <label className="btn btn--primary library-head__add">
            Add picture
            <input type="file" accept="image/*" onChange={handleAdd} />
          </label>
        </div>

        <p className="library-head__hint">
          These pictures can be picked on the setup page for each puzzle — or chosen randomly.
        </p>

        <div className="library-grid">
          {images.map((image) => (
            <figure key={image.id} className="library-item">
              <ImageThumb entry={image} className="library-item__thumb" />
              <figcaption className="library-item__meta">
                <span className="library-item__name">{image.name}</span>
                <span className="library-item__type">
                  {image.kind === 'photo' ? 'Photo' : 'Built-in'}
                </span>
              </figcaption>
              {image.kind === 'photo' && (
                <button
                  type="button"
                  className="library-item__delete"
                  onClick={() => handleDelete(image)}
                >
                  Delete
                </button>
              )}
            </figure>
          ))}
        </div>

        {photos.length === 0 && (
          <p className="library-empty">
            No custom pictures yet — use <strong>Add picture</strong> to upload your own photos.
          </p>
        )}
      </section>
    </div>
  )
}