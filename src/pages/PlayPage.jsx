import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { NO_TIMER, getGameById } from '../data/games.js'
import { getImageById } from '../data/images.js'
import JigsawBoard from '../components/JigsawBoard.jsx'
import { useSettings } from '../state/SettingsContext.jsx'
import { useStats } from '../state/StatsContext.jsx'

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
  const { addResult } = useStats()

  // Elapsed time is the puzzle's one clock: it drives the countdown when the
  // setup picked a timer, and simply counts up when it picked "No timer".
  const noTimer = config?.timer === NO_TIMER
  const timerMinutes = noTimer ? 0 : config?.timer ?? 5
  const totalSeconds = timerMinutes * 60
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [gameKey, setGameKey] = useState(0)
  const [result, setResult] = useState(null)

  const runningRef = useRef(false)
  const elapsedRef = useRef(elapsedSeconds)
  useEffect(() => {
    runningRef.current = running
  }, [running])
  useEffect(() => {
    elapsedRef.current = elapsedSeconds
  }, [elapsedSeconds])

  useEffect(() => {
    setElapsedSeconds(0)
    setResult(null)
  }, [timerMinutes, noTimer])

  useEffect(() => {
    if (!running) return undefined
    const interval = setInterval(() => {
      setElapsedSeconds((seconds) => {
        const next = seconds + 1
        // A timed game stops the clock at the buzzer; a no-timer game keeps
        // counting for as long as the player keeps working on the puzzle.
        return noTimer ? next : Math.min(next, totalSeconds)
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [running, noTimer, totalSeconds])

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
  const imageLabel =
    config.image && config.image !== 'random'
      ? getImageById(config.image)?.name ?? 'Random'
      : 'Random'

  const timeIsUp = !noTimer && elapsedSeconds >= totalSeconds
  const secondsLeft = noTimer ? 0 : Math.max(0, totalSeconds - elapsedSeconds)

  const startTimerIfNeeded = useCallback(() => {
    if (!runningRef.current && (noTimer || elapsedRef.current < totalSeconds)) {
      setRunning(true)
    }
  }, [noTimer, totalSeconds])

  const handleComplete = useCallback(
    ({ moves }) => {
      const timeSeconds = elapsedRef.current
      setRunning(false)
      setResult({ moves, timeLabel: formatTime(timeSeconds) })
      // Record the finished puzzle for the stats page.
      addResult({
        gameId: game.id,
        pieces: config.pieces,
        shape,
        rotate: config.rotate !== false,
        timer: config.timer,
        timeSeconds,
        moves,
        image: imageLabel,
        at: Date.now(),
      })
    },
    [addResult, config.pieces, config.rotate, config.timer, game.id, imageLabel, shape],
  )

  const restart = useCallback(() => {
    setRunning(false)
    setElapsedSeconds(0)
    setResult(null)
    setGameKey((key) => key + 1)
  }, [])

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
            <dd>{imageLabel}</dd>
          </div>
          <div className="summary-chip">
            <dt>Timer</dt>
            <dd>{noTimer ? NO_TIMER : `${config.timer} min`}</dd>
          </div>
        </dl>

        <div className={`timer${timeIsUp ? ' is-up' : ''}`}>
          <span className="timer__label">
            {result
              ? 'Solved!'
              : timeIsUp
                ? "Time's up!"
                : running
                  ? noTimer
                    ? 'Time elapsed'
                    : 'Time left'
                  : 'Ready when you are'}
          </span>
          <span className="timer__value">{formatTime(noTimer ? elapsedSeconds : secondsLeft)}</span>
          {!noTimer && (
            <span className="timer__elapsed">
              Elapsed <strong>{formatTime(elapsedSeconds)}</strong>
            </span>
          )}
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
            {running ? 'Pause' : noTimer ? 'Start clock' : 'Start timer'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={restart}>
            Restart
          </button>
        </div>
      </div>
    </div>
  )
}