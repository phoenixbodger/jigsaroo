import { Link } from 'react-router-dom'
import { GAMES, NO_TIMER, getGameById } from '../data/games.js'
import { formatDate, formatDuration, summarizeResults } from '../data/stats.js'
import { useStats } from '../state/StatsContext.jsx'

const RECENT_LIMIT = 10

function timerLabel(timer) {
  if (timer === NO_TIMER) return NO_TIMER
  if (timer == null || timer === '') return '—'
  return `${timer} min`
}

export default function StatsPage() {
  const { results, clearStats } = useStats()
  const summary = summarizeResults(results, RECENT_LIMIT)
  const playedGames = GAMES.filter((game) => (summary.byGame[game.id]?.count ?? 0) > 0)

  const handleClear = () => {
    if (window.confirm('Clear all puzzle stats? This cannot be undone.')) {
      clearStats()
    }
  }

  return (
    <div className="page">
      <header className="page__head">
        <Link className="back-link" to="/">
          ← All games
        </Link>
        <h1>Stats</h1>
        <p className="page__tagline">Your completed puzzles, personal bests and recent solves.</p>
      </header>

      {summary.totalGames === 0 ? (
        <section className="setup-card stats-empty">
          <p>
            <strong>No puzzles solved yet.</strong> Finish a puzzle and it will show up here.
          </p>
          <Link className="btn btn--primary" to="/">
            Pick a puzzle
          </Link>
        </section>
      ) : (
        <div className="stats-page">
          <section className="stats-overview" aria-label="Overall stats">
            <div className="stat-card">
              <span className="stat-card__value">{summary.totalGames}</span>
              <span className="stat-card__label">Puzzles solved</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">{formatDuration(summary.totalSeconds)}</span>
              <span className="stat-card__label">Total time</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">{formatDuration(summary.averageSeconds)}</span>
              <span className="stat-card__label">Average time</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">
                {summary.fastest ? formatDuration(summary.fastest.timeSeconds) : '—'}
              </span>
              <span className="stat-card__label">Fastest solve</span>
            </div>
          </section>

          <section className="setup-card">
            <div className="library-head">
              <h2 className="library-head__title">By game</h2>
            </div>
            <p className="library-head__hint">Personal bests for each puzzle you have finished.</p>
            <div className="stats-games">
              {playedGames.map((game) => {
                const stats = summary.byGame[game.id]
                return (
                  <article className="stats-game" key={game.id}>
                    <header className="stats-game__head">
                      <span
                        className="stats-game__icon"
                        style={{ backgroundColor: game.accent }}
                        aria-hidden="true"
                      >
                        {game.icon}
                      </span>
                      <div className="stats-game__title">
                        <h3>{game.name}</h3>
                        <span>{stats.count} solved</span>
                      </div>
                    </header>
                    <dl className="stats-game__figures">
                      <div>
                        <dt>Best time</dt>
                        <dd>{formatDuration(stats.bestSeconds)}</dd>
                      </div>
                      <div>
                        <dt>Average</dt>
                        <dd>{formatDuration(stats.averageSeconds)}</dd>
                      </div>
                      <div>
                        <dt>Fewest moves</dt>
                        <dd>{stats.bestMoves}</dd>
                      </div>
                    </dl>
                  </article>
                )
              })}
            </div>
          </section>

          <section className="setup-card">
            <div className="library-head">
              <h2 className="library-head__title">Recent solves</h2>
              <button type="button" className="btn btn--ghost" onClick={handleClear}>
                Clear stats
              </button>
            </div>
            <ol className="stats-recent">
              {summary.recent.map((entry, index) => {
                const game = getGameById(entry.gameId)
                return (
                  <li className="stats-recent__item" key={`${entry.at}-${index}`}>
                    <span className="stats-recent__game">
                      <span aria-hidden="true">{game?.icon ?? '🧩'}</span>{' '}
                      {game?.name ?? entry.gameId}
                    </span>
                    <span className="stats-recent__meta">
                      {entry.pieces} pcs · {entry.shape} · {timerLabel(entry.timer)} · {entry.image}
                    </span>
                    <span className="stats-recent__result">
                      {formatDuration(entry.timeSeconds)} · {entry.moves} moves
                    </span>
                    <span className="stats-recent__date">{formatDate(entry.at)}</span>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>
      )}
    </div>
  )
}
