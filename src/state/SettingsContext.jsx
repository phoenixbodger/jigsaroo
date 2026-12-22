import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { getShape, setShape as persistShape } from '../data/settings.js'

// Shared, reactive access to app settings so the settings page and the play
// page always agree on the current preferences.
const SettingsContext = createContext(null)

export function SettingsProvider({ children }) {
  const [shape, setShapeState] = useState(() => getShape())

  const setShape = useCallback((next) => {
    persistShape(next)
    setShapeState(getShape())
  }, [])

  const value = useMemo(() => ({ shape, setShape }), [shape, setShape])

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) {
    throw new Error('useSettings must be used within a SettingsProvider')
  }
  return ctx
}