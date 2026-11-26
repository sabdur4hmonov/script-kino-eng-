import { useEffect, useRef, useState } from 'react'
import { uzProgress as t } from '../i18n/uz-progress'
import {
  ACHIEVEMENTS,
  GOALS,
  PROGRESS_EVENT,
  dayKey,
  lastDays,
  loadProgress,
  setGoal,
  streak,
  wpmOf,
} from '../lib/progress'
import { ShareButton } from '../modes/ShareButton'
import './progress.css'

function Chart({ days }: { days: ReturnType<typeof lastDays> }) {
  const max = Math.max(...days.map((day) => day.words), 1)
  const speeds = days.map((day) => wpmOf(day.chars, day.ms))
  const maxSpeed = Math.max(...speeds, 1)
  const w = 14 * 24
  const h = 120
  const points = speeds
    .map((speed, i) => (speed ? `${i * 24 + 10},${h - (speed / maxSpeed) * (h - 16) - 4}` : ''))
    .filter(Boolean)
    .join(' ')
  return (
    <figure className="pg-chart">
      <svg viewBox={`0 0 ${w} ${h + 18}`} role="img" aria-label={t.chartTitle}>
        {days.map((day, i) => {
          const barHeight = day.words ? Math.max(4, (day.words / max) * (h - 16)) : 2
          return (
            <g key={day.key}>
              <rect
                x={i * 24 + 3}
                y={h - barHeight}
                width="14"
                height={barHeight}
                rx="3"
                className={
                  i === days.length - 1 ? 'pg-bar today' : day.words ? 'pg-bar' : 'pg-bar empty'
                }
              >
                <title>
                  {day.key}: {day.words} {t.goalWords}
                  {speeds[i] ? ` · ${speeds[i]} WPM` : ''}
                </title>
              </rect>
              <text x={i * 24 + 10} y={h + 14} textAnchor="middle" className="pg-axis">
                {day.date.getDate()}
              </text>
            </g>
          )
        })}
        {points.split(' ').length > 1 && <polyline points={points} className="pg-line" />}
      </svg>
      <figcaption>
        <span className="pg-key bars">{t.chartWords}</span>
        <span className="pg-key line">{t.chartWpm}</span>
      </figcaption>
    </figure>
  )
}

export default function ProgressDialog({
  onClose,
  onSpeedTest,
}: {
  onClose: () => void
  onSpeedTest?: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [progress, setProgress] = useState(loadProgress)
  useEffect(() => {
    dialog.current?.showModal()
    const update = () => setProgress(loadProgress())
    window.addEventListener(PROGRESS_EVENT, update)
    return () => window.removeEventListener(PROGRESS_EVENT, update)
  }, [])

  const today = progress.days[dayKey()] ?? {
    words: 0,
    chars: 0,
    ms: 0,
    correct: 0,
    total: 0,
    rounds: 0,
    bestWpm: 0,
  }
  const days = lastDays(progress, 14)
  const todayWpm = wpmOf(today.chars, today.ms)
  const accuracy = today.total ? Math.round((today.correct / today.total) * 100) : 0
  const minutes = Math.round(today.ms / 60000)
  const series = streak(progress)
  const goalRatio = Math.min(1, today.words / progress.goal)
  const ring = 2 * Math.PI * 42
  const activeDays = Object.values(progress.days).filter((day) => day.rounds).length

  return (
    <dialog
      ref={dialog}
      className="help-dialog progress-dialog"
      aria-labelledby="progress-title"
      onClose={onClose}
    >
      <div className="help-heading">
        <h2 id="progress-title">{t.progressTitle}</h2>
        <button className="button" onClick={() => dialog.current?.close()}>
          {t.close}
        </button>
      </div>

      <section className="pg-today">
        <div className="pg-goal" aria-label={`${t.goalLabel}: ${today.words} / ${progress.goal}`}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" className="pg-ring-track" />
            <circle
              cx="50"
              cy="50"
              r="42"
              className="pg-ring"
              strokeDasharray={ring}
              strokeDashoffset={ring * (1 - goalRatio)}
            />
          </svg>
          <strong>{today.words}</strong>
          <span>
            {t.today} · {t.todayWords}
          </span>
        </div>
        <div className="pg-today-stats">
          <p>
            <b>{todayWpm}</b> {t.todayWpm}
          </p>
          <p>
            <b>{accuracy}%</b> {t.todayAccuracy}
          </p>
          <p>
            <b>{minutes}</b> {t.todayMinutes}
          </p>
          <p className="pg-streak">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M12 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"
                fill="currentColor"
              />
            </svg>
            <b>{series}</b> {t.streakLabel}
          </p>
        </div>
      </section>
      <p className="pg-note">
        {today.words >= progress.goal
          ? t.goalDone
          : `${t.goalLeft}: ${progress.goal - today.words} ${t.goalWords}. ${series ? '' : t.streakHint}`}
      </p>
      <div className="pg-goal-pick speed" role="group" aria-label={t.goalLabel}>
        <span>{t.goalLabel}</span>
        {GOALS.map((goal) => (
          <button
            key={goal}
            type="button"
            aria-pressed={progress.goal === goal}
            className={progress.goal === goal ? 'selected' : ''}
            onClick={() => setGoal(goal)}
          >
            {goal}
          </button>
        ))}
      </div>

      <section>
        <h3>{t.chartTitle}</h3>
        {progress.totalWords ? <Chart days={days} /> : <p className="pg-note">{t.chartEmpty}</p>}
      </section>

      <section>
        <h3>{t.records}</h3>
        <dl className="pg-records">
          <div>
            <dt>{t.bestWpm}</dt>
            <dd>{progress.bestWpm}</dd>
          </div>
          <div>
            <dt>{t.speedBest}</dt>
            <dd>{progress.speedBest}</dd>
          </div>
          <div>
            <dt>{t.totalWords}</dt>
            <dd>{progress.totalWords.toLocaleString('uz-UZ')}</dd>
          </div>
          <div>
            <dt>{t.activeDays}</dt>
            <dd>{activeDays}</dd>
          </div>
        </dl>
      </section>

      <section>
        <h3>{t.achievementsTitle}</h3>
        <ul className="pg-badges">
          {ACHIEVEMENTS.map(({ id }) => {
            const [name, hint] = t.achievements[id]
            const unlocked = progress.unlocked[id]
            return (
              <li key={id} className={unlocked ? 'on' : ''} title={hint}>
                <span className="pg-badge-mark" aria-hidden="true">
                  {unlocked ? '★' : '☆'}
                </span>
                <b>{name}</b>
                <small>
                  {unlocked
                    ? new Date(unlocked + 'T12:00:00').toLocaleDateString('uz-UZ', {
                        day: 'numeric',
                        month: 'long',
                      })
                    : hint}
                </small>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="practice-actions pg-actions">
        {onSpeedTest && (
          <button type="button" className="button primary" onClick={onSpeedTest}>
            {t.openSpeedTest}
          </button>
        )}
        {progress.totalWords > 0 && (
          <ShareButton
            mode="kinotingla"
            label={t.shareToday}
            extras={{
              title: t.shareTodayTitle,
              label: new Date()
                .toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long' })
                .toUpperCase(),
              bars: days.map((day) => day.words),
              label2: t.chartTitle,
            }}
            stats={[
              { label: t.shareWords, value: String(today.words) },
              {
                label: 'WPM',
                value: String(todayWpm || Math.max(progress.bestWpm, progress.speedBest)),
              },
              { label: t.shareStreak, value: `${series} ${t.shareDays}` },
            ]}
          />
        )}
      </div>
      <p className="pg-note">{t.progressPrivacy}</p>
    </dialog>
  )
}
