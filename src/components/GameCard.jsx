import { Link } from 'react-router-dom'

export default function GameCard({ game }) {
  return (
    <Link to={`/setup/${game.id}`} className="game-card" title={`Play ${game.name}`}>
      <span className="game-card__icon" style={{ backgroundColor: game.accent }}>
        {game.icon}
      </span>
      <div className="game-card__body">
        <h2>{game.name}</h2>
        <p>{game.tagline}</p>
      </div>
      <span className="game-card__arrow" aria-hidden="true">
        →
      </span>
    </Link>
  )
}