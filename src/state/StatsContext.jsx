import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import {
  addResult as persistResult,
  clearStats as persistClearStats,
  getResults,
} from '../data/stats.js'

// Shared, reactive access to the puzzle stats so the play page can record a
// finished puzzle and the stats page immediately reflects it.
const StatsContext = createContext(null)

export function StatsProvider({ children }) {
  const [results, setResults] = useState(() => getResults())

  const addResult = useCallback((result) => {
    persistResult(result)
    setResults(getResults())
  }, [])

  const clearStats = useCallback(() => {
    persistClearStats()
    setResults(getResults())
  }, [])

  const value = useMemo(
    () => ({ results, addResult, clearStats }),
    [results, addResult, clearStats],
  )

  return <StatsContext.Provider value={value}>{children}</StatsContext.Provider>
}

export function useStats() {
  const ctx = useContext(StatsContext)
  if (!ctx) {
    throw new Error('useStats must be used within a StatsProvider')
  }
  return ctx
}
