import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { getGameById } from '../data/games.js'
import { getImageById } from '../data/images.js'
import JigsawBoard from '../components/JigsawBoard.jsx'
import { useSettings } from '../state/SettingsContext.jsx'

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export default function PlayPage() {
  const { gameId } = useParams()
  const location = useLocation()
  const game = getGameById(gameId)
  const config = location.state?.config ?? null
  const { shape: defaultShape } = useSettings()

  const timerMinutes = config?.timer ?? 5
  const [secondsLeft, setSecondsLeft] = useState(timerMinutes * 60)
  const [running, setRunning] = useState(false)
  const [gameKey, setGameKey] = useState(0)
  const [result, setResult] = useState(null)

  const runningRef = useRef(false)
  const secondsLeftRef = useRef(secondsLeft)
  useEffect(() => {
    runningRef.current = running
  }, [running])
  useEffect(() => {
    secondsLeftRef.current = secondsLeft
  }, [secondsLeft])

  useEffect(() => {
    setSecondsLeft(timerMinutes * 60)
    setResult(null)
  }, [timerMinutes])

  useEffect(() => {
    if (!running) return undefined
    const interval = setInterval(() => {
      setSecondsLeft((seconds) => (seconds > 0 ? seconds - 1 : 0))
    }, 1000)
    return () => clearInterval(interval)
  }, [running])

  if (!game || !config) {
    return (
      <div className="page">
        <p className="page__tagline">No game setup found — choose your puzzle first.</p>
        <Link className="btn btn--primary" to="/">
          Go to all games
        </Link>
      </div>
    )
  }

  // A game's fixed shape (Classic Jigsaw is always interlocking) beats anything
  // in the config or in settings, so a stale config can never square it. For
  // other games an explicit per-game choice wins, then the settings preference
  // supplies the default.
  const shape = game.fixedShape ?? config.shape ?? defaultShape

  const timeIsUp = secondsLeft <= 0

  const startTimerIfNeeded = useCallback(() => {
    if (!runningRef.current && secondsLeftRef.current > 0) {
      setRunning(true)
    }
  }, [])

  const handleComplete = useCallback(
    ({ moves }) => {
      setRunning(false)
      setResult({
        moves,
        timeLabel: formatTime(timerMinutes * 60 - secondsLeftRef.current),
      })
    },
    [timerMinutes],
  )

  const restart = useCallback(() => {
    setRunning(false)
    setSecondsLeft(timerMinutes * 60)
    setResult(null)
    setGameKey((key) => key + 1)
  }, [timerMinutes])

  return (
    <div className="page">
      <header className="page__head">
        <Link className="back-link" to={`/setup/${game.id}`}>
          ← Setup
        </Link>
        <h1>{game.name}</h1>
        <p className="page__tagline">Drag the pieces onto the board and snap them together.</p>
      </header>

      <div className="play-card">
        <dl className="summary-chips">
          <div className="summary-chip">
            <dt>Pieces</dt>
            <dd>{config.pieces}</dd>
          </div>
          {config.rotate !== undefined && (
            <div className="summary-chip">
              <dt>Rotation</dt>
              <dd>{config.rotate ? 'On' : 'Off'}</dd>
            </div>
          )}
          <div className="summary-chip">
            <dt>Shape</dt>
            <dd>{shape}</dd>
          </div>
          <div className="summary-chip">
            <dt>Image</dt>
            <dd>{config.image && config.image !== 'random' ? getImageById(config.image)?.name ?? 'Random' : 'Random'}</dd>
          </div>
          <div className="summary-chip">
            <dt>Timer</dt>
            <dd>{config.timer} min</dd>
          </div>
        </dl>

        <div className={`timer${timeIsUp ? ' is-up' : ''}`}>
          <span className="timer__label">
            {result
              ? 'Solved!'
              : timeIsUp
                ? "Time's up!"
                : running
                  ? 'Time left'
                  : 'Ready when you are'}
          </span>
          <span className="timer__value">{formatTime(secondsLeft)}</span>
        </div>

        <JigsawBoard
          key={`${game.id}:${gameKey}`}
          game={game}
          config={{ ...config, shape }}
          frozen={timeIsUp}
          completeInfo={result}
          onFirstMove={startTimerIfNeeded}
          onComplete={handleComplete}
          onRestartRequest={restart}
        />

        <div className="play-card__actions">
          <button type="button" className="btn btn--primary" onClick={() => setRunning((r) => !r)}>
            {running ? 'Pause' : 'Start timer'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={restart}>
            Restart
          </button>
        </div>
      </div>
    </div>
  )
}