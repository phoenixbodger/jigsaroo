import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage.jsx'
import GameSetupPage from './pages/GameSetupPage.jsx'
import PlayPage from './pages/PlayPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import { ImageLibraryProvider } from './state/ImageLibraryContext.jsx'
import { SettingsProvider } from './state/SettingsContext.jsx'

export default function App() {
  return (
    <ImageLibraryProvider>
      <SettingsProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/setup/:gameId" element={<GameSetupPage />} />
          <Route path="/play/:gameId" element={<PlayPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SettingsProvider>
    </ImageLibraryProvider>
  )
}