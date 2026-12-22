import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { addImage as persistAddImage, deleteImage as persistDeleteImage, getImages } from '../data/images.js'

// Shared, reactive access to the image library so the settings page and the
// setup form always show the same, up-to-date list of pictures.
const ImageLibraryContext = createContext(null)

export function ImageLibraryProvider({ children }) {
  const [images, setImages] = useState(() => getImages())

  const refresh = useCallback(() => setImages(getImages()), [])

  const addImage = useCallback(
    async (file) => {
      await persistAddImage(file)
      refresh()
    },
    [refresh],
  )

  const deleteImage = useCallback(
    (id) => {
      persistDeleteImage(id)
      refresh()
    },
    [refresh],
  )

  const value = useMemo(
    () => ({ images, addImage, deleteImage }),
    [images, addImage, deleteImage],
  )

  return <ImageLibraryContext.Provider value={value}>{children}</ImageLibraryContext.Provider>
}

export function useImageLibrary() {
  const ctx = useContext(ImageLibraryContext)
  if (!ctx) {
    throw new Error('useImageLibrary must be used within an ImageLibraryProvider')
  }
  return ctx
}