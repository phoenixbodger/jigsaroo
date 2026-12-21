import { Link, useNavigate, useParams } from 'react-router-dom'
import SetupForm from '../components/SetupForm.jsx'
import { getGameById } from '../data/games.js'

export default function GameSetupPage() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const game = getGameById(gameId)

  if (!game) {
    return (
      <div className="page">
        <p className="page__tagline">We couldn’t find that game.</p>
        <Link className="btn btn--primary" to="/">
          Back to all games
        </Link>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page__head">
        <Link className="back-link" to="/">
          ← All games
        </Link>
        <h1>{game.name}</h1>
        <p className="page__tagline">{game.tagline}</p>
      </header>

      <div className="setup-card">
        <SetupForm
          game={game}
          onSubmit={(config) => navigate(`/play/${game.id}`, { state: { config } })}
        />
      </div>
    </div>
  )
}