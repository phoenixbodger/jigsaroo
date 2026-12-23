import { Link } from 'react-router-dom'
import GameCard from '../components/GameCard.jsx'
import { GAMES } from '../data/games.js'

export default function HomePage() {
  return (
    <div className="page home-page">
      <nav className="home-page__nav" aria-label="Site">
        <Link className="btn btn--ghost" to="/stats">
          📊 Stats
        </Link>
        <Link className="btn btn--ghost" to="/settings">
          ⚙ Settings
        </Link>
      </nav>

      <header className="page__hero">
        <span className="home-page__logo" aria-hidden="true">
          🧩
        </span>
        <h1>Jigsaroo</h1>
        <p>Pick a puzzle, set the rules, and start snapping pieces together.</p>
      </header>

      <section className="game-grid" aria-label="Jigsaw games">
        {GAMES.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </section>

      <p className="home-page__note">More games are on the way. 🚧</p>
    </div>
  )
}