import { useEffect, useMemo, useRef, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import { useSetting } from './hooks'
import { opponentPosition, raceProgress, racePlace, raceTarget, wpm } from './logic'
import type { ModeHost } from './types'
import { KeyboardGuide } from './KeyboardGuide'
import { ShareButton } from './ShareButton'

type Phase = 'ready' | 'countdown' | 'running' | 'done'

function Vehicle({ skin, tone }: { skin: 'car' | 'rocket'; tone: string }) {
  return skin === 'car' ? (
    <svg viewBox="0 0 48 24" width="44" height="22" aria-hidden="true">
      <rect x="4" y="5" width="38" height="14" rx="6" fill={tone} />
      <rect x="22" y="7" width="11" height="10" rx="3" fill="rgba(0,0,0,.35)" />
      <rect x="9" y="2" width="8" height="4" rx="2" fill="#111" />
      <rect x="9" y="18" width="8" height="4" rx="2" fill="#111" />
      <rect x="30" y="2" width="8" height="4" rx="2" fill="#111" />
      <rect x="30" y="18" width="8" height="4" rx="2" fill="#111" />
      <rect x="40" y="7" width="4" height="3" rx="1" fill="#fff6" />
      <rect x="40" y="14" width="4" height="3" rx="1" fill="#fff6" />
    </svg>
  ) : (
    <svg viewBox="0 0 48 24" width="44" height="22" aria-hidden="true">
      <path d="M8 12 2 6v12zM14 12c0-5 10-8 22-8l10 8-10 8c-12 0-22-3-22-8z" fill={tone} />
      <circle cx="31" cy="12" r="3.5" fill="rgba(0,0,0,.35)" />
      <path d="M14 7 8 2h8zM14 17l-6 5h8z" fill={tone} opacity=".75" />
      <path d="M8 9 0 12l8 3z" fill="#ff7a3d" className="flame" />
    </svg>
  )
}

export default function RaceMode({ host, guide }: { host: ModeHost; guide: boolean }) {
  const [bot, setBot] = useSetting<number>('kt-race-bot', 40)
  const [skin, setSkin] = useSetting<'car' | 'rocket'>('kt-race-skin', 'car')
  const [length, setLength] = useSetting<number>('kt-race-length', 1)
  const parts = host.cues.slice(host.index, host.index + length)
  const key = 'race:' + parts.map((cue) => cue.id).join('+')
  const target = useMemo(() => raceTarget(parts.map((cue) => cue.text).join(' ')), [parts])
  const ghost = host.best[key] ?? 0
  const [phase, setPhase] = useState<Phase>('ready')
  const [count, setCount] = useState(3)
  const [typed, setTyped] = useState('')
  const [now, setNow] = useState(0)
  const started = useRef(0)
  const errors = useRef(0)
  const finish = useRef<
    { ms: number; wpm: number; accuracy: number; place: number; best: boolean } | undefined
  >(undefined)
  const input = useRef<HTMLInputElement>(null)
  const progress = raceProgress(target, typed)

  useEffect(() => {
    setPhase('ready')
    setTyped('')
  }, [key])

  useEffect(() => {
    if (phase !== 'countdown') return
    if (count === 0) {
      started.current = performance.now()
      errors.current = 0
      setPhase('running')
      return
    }
    const timer = setTimeout(() => setCount((value) => value - 1), 800)
    return () => clearTimeout(timer)
  }, [phase, count])

  useEffect(() => {
    if (phase !== 'running') return
    input.current?.focus({ preventScroll: true })
    let frame = 0
    const tick = () => {
      setNow(performance.now() - started.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase])

  function begin() {
    setTyped('')
    setCount(3)
    setPhase('countdown')
    finish.current = undefined
  }

  function onType(value: string) {
    if (phase !== 'running') return
    const before = raceProgress(target, typed)
    const after = raceProgress(target, value)
    if (after.error && !before.error && value.length > typed.length) errors.current++
    // Allow a few wrong characters past the first error, TypeRacer style, then stop accepting.
    if (after.error && value.length > after.correct + 8) return
    setTyped(value)
    if (after.done) {
      const ms = performance.now() - started.current
      const speed = wpm(target.length, ms)
      const accuracy = Math.max(
        0,
        Math.round(((target.length - errors.current) / target.length) * 100),
      )
      const place = racePlace(ms, target.length, [bot, ghost])
      const best = speed > ghost
      if (best) host.onBest(key, speed)
      finish.current = { ms, wpm: speed, accuracy, place, best }
      setPhase('done')
      const words = target.split(' ').length
      host.onResult({
        cueId: parts[0].id,
        correct: Math.round((words * accuracy) / 100),
        total: words,
        chars: target.length,
        ms,
        wpmEligible: true,
        mistakes: [],
      })
    }
  }

  const elapsed = phase === 'running' ? now : (finish.current?.ms ?? 0)
  const lanes = [
    {
      name: t.raceYou,
      pos: phase === 'done' ? 1 : progress.correct / Math.max(1, target.length),
      tone: '#ffb547',
      you: true,
    },
    ...(ghost
      ? [
          {
            name: `${t.raceGhost} · ${ghost}`,
            pos: opponentPosition(ghost, elapsed, target.length),
            tone: '#8f8899',
            you: false,
          },
        ]
      : []),
    {
      name: `${t.raceBotName} · ${bot}`,
      pos: opponentPosition(bot, elapsed, target.length),
      tone: '#5fe0a3',
      you: false,
    },
  ]
  // current word as letter boxes
  const wordStart = target.lastIndexOf(' ', Math.max(0, progress.correct - 1)) + 1
  const wordEnd = (() => {
    const end = target.indexOf(' ', progress.correct)
    return end < 0 ? target.length : end
  })()
  const currentWord = target.slice(wordStart, wordEnd)
  const liveWpm =
    phase === 'running' && now > 800 ? wpm(progress.correct, now) : (finish.current?.wpm ?? 0)

  return (
    <div className="mode-body race-mode">
      <div className="mode-toolbar race-settings">
        <div className="speed" role="group" aria-label={t.raceBot}>
          {[20, 40, 60, 80].map((value) => (
            <button
              key={value}
              type="button"
              disabled={phase === 'running' || phase === 'countdown'}
              aria-pressed={bot === value}
              className={bot === value ? 'selected' : ''}
              onClick={() => setBot(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="speed" role="group" aria-label={t.raceSkin}>
          {(['car', 'rocket'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={skin === value}
              className={skin === value ? 'selected' : ''}
              onClick={() => setSkin(value)}
            >
              {value === 'car' ? t.raceCar : t.raceRocket}
            </button>
          ))}
        </div>
        <div className="speed" role="group" aria-label={t.raceLength}>
          {[1, 3].map((value) => (
            <button
              key={value}
              type="button"
              disabled={phase === 'running' || phase === 'countdown'}
              aria-pressed={length === value}
              className={length === value ? 'selected' : ''}
              onClick={() => setLength(value)}
            >
              {value === 1 ? t.raceOne : t.raceThree}
            </button>
          ))}
        </div>
      </div>

      <div className={`race-track skin-${skin}`}>
        {lanes.map((lane) => (
          <div className={`race-lane ${lane.you ? 'is-you' : ''}`} key={lane.name}>
            <span className="race-name">{lane.name}</span>
            <span className="race-road">
              <span className="race-vehicle" style={{ left: `calc(${lane.pos} * (100% - 44px))` }}>
                <Vehicle skin={skin} tone={lane.tone} />
              </span>
            </span>
          </div>
        ))}
        <span className="race-finish" aria-hidden="true" />
        {phase === 'countdown' && (
          <span className="race-count" aria-live="assertive">
            {count || 'GO'}
          </span>
        )}
      </div>

      <div className="race-hud">
        <span>
          <b>{liveWpm}</b> WPM
        </span>
        <span>{Math.round((elapsed / 1000) * 10) / 10} s</span>
        {ghost > 0 && (
          <span>
            {t.raceBest}: <b>{ghost}</b>
          </span>
        )}
      </div>

      <p className="race-text" lang="en" aria-label={target}>
        <span className="race-done">{target.slice(0, progress.correct)}</span>
        {progress.error && (
          <span className="race-error">{target.slice(progress.correct, typed.length) || ' '}</span>
        )}
        <span className="race-rest">
          {target.slice(progress.error ? typed.length : progress.correct)}
        </span>
      </p>

      {phase === 'running' && currentWord && (
        <div className="letter-boxes" aria-hidden="true">
          {[...currentWord].map((char, i) => {
            const at = wordStart + i
            const state =
              at < progress.correct
                ? 'ok'
                : progress.error && at < typed.length
                  ? 'bad'
                  : at === progress.correct
                    ? 'next'
                    : ''
            return (
              <span className={state} key={i}>
                {char}
              </span>
            )
          })}
        </div>
      )}

      {!target ? (
        <div className="practice-actions">
          <p className="mode-note">{t.raceNoText}</p>
          <button type="button" className="button ghost" onClick={host.advance}>
            {t.next}
          </button>
        </div>
      ) : phase === 'ready' || phase === 'countdown' ? (
        <div className="practice-actions">
          <button
            type="button"
            className="button primary large"
            disabled={phase === 'countdown'}
            onClick={begin}
          >
            {t.raceStart}
          </button>
        </div>
      ) : phase === 'running' ? (
        <>
          <label className="input-label" htmlFor="race-input">
            {t.raceInput}
            {progress.error && <span className="race-warning">{t.raceFixError}</span>}
          </label>
          <input
            ref={input}
            id="race-input"
            lang="en"
            className={`dictation-input race-input ${progress.error ? 'has-error' : ''}`}
            value={typed}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onPaste={(event) => event.preventDefault()}
            onDrop={(event) => event.preventDefault()}
            onChange={(event) => onType(event.target.value)}
          />
        </>
      ) : (
        finish.current && (
          <div className="race-result" aria-live="polite">
            <strong className="race-place">
              {finish.current.place}-{t.racePlace}
            </strong>
            <span>
              <b>{finish.current.wpm}</b> WPM
            </span>
            <span>
              <b>{finish.current.accuracy}%</b> {t.accuracy}
            </span>
            {finish.current.best && <span className="race-best">{t.raceNewBest}</span>}
            <div className="practice-actions">
              <button type="button" className="button primary" onClick={begin}>
                {t.raceAgain}
              </button>
              <button type="button" className="button ghost" onClick={host.advance}>
                {t.next}
              </button>
              <ShareButton
                mode={t.modeNames.race}
                stats={[
                  { label: 'WPM', value: String(finish.current.wpm) },
                  { label: t.accuracy, value: `${finish.current.accuracy}%` },
                  { label: t.racePlace, value: String(finish.current.place) },
                ]}
              />
            </div>
          </div>
        )
      )}
      {guide && phase === 'running' && (
        <KeyboardGuide next={progress.error ? undefined : target[progress.correct]} />
      )}
    </div>
  )
}
