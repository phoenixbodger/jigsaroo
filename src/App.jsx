import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage.jsx'
import GameSetupPage from './pages/GameSetupPage.jsx'
import PlayPage from './pages/PlayPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import StatsPage from './pages/StatsPage.jsx'
import { ImageLibraryProvider } from './state/ImageLibraryContext.jsx'
import { SettingsProvider } from './state/SettingsContext.jsx'
import { StatsProvider } from './state/StatsContext.jsx'

export default function App() {
  return (
    <ImageLibraryProvider>
      <SettingsProvider>
        <StatsProvider>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/setup/:gameId" element={<GameSetupPage />} />
            <Route path="/play/:gameId" element={<PlayPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </StatsProvider>
      </SettingsProvider>
    </ImageLibraryProvider>
  )
}