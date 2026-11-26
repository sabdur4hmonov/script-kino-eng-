import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import { prefersReducedMotion, useSetting } from './hooks'
import { rainPool, rainScore, rainSpeed, rainTarget } from './logic'
import type { ModeHost } from './types'
import { KeyboardGuide } from './KeyboardGuide'
import { ShareButton } from './ShareButton'

type Drop = { id: number; text: string; x: number; y: number }
type Burst = { id: number; x: number; y: number }
type Phase = 'ready' | 'running' | 'paused' | 'over'

export default function RainMode({ host, guide }: { host: ModeHost; guide: boolean }) {
  const pool = useMemo(
    () =>
      rainPool(
        host.cues.map((cue) => cue.text),
        host.mistakes,
      ),
    // the pool is fixed per game start; mistakes recorded mid-game shouldn't reshuffle it
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host.cues.length],
  )
  const [listen, setListen] = useSetting<boolean>('kt-rain-listen', false)
  const canListen = !!host.pronunciation.voice
  const listening = listen && canListen
  const [phase, setPhase] = useState<Phase>('ready')
  const [drops, setDrops] = useState<Drop[]>([])
  const [bursts, setBursts] = useState<Burst[]>([])
  const [typed, setTyped] = useState('')
  const [stats, setStats] = useState({
    score: 0,
    level: 1,
    lives: 3,
    combo: 0,
    cleared: 0,
    missed: 0,
  })
  const [error, setError] = useState(false)
  const state = useRef({
    drops: [] as Drop[],
    spawnIn: 0,
    nextId: 1,
    last: 0,
    played: 0,
    chars: 0,
    ...stats,
  })
  const input = useRef<HTMLInputElement>(null)
  const best = host.best.rain ?? 0
  const reduced = prefersReducedMotion()

  const speakDrop = useCallback(
    (drop?: Drop) => {
      if (drop) host.pronunciation.speak(drop.text)
    },
    [host.pronunciation],
  )

  const end = useCallback(() => {
    const s = state.current
    setPhase('over')
    if (s.score > best) host.onBest('rain', s.score)
    if (s.cleared + s.missed > 0)
      host.onResult({
        cueId: 'rain',
        correct: s.cleared,
        total: s.cleared + s.missed,
        chars: s.chars,
        ms: s.played,
        wpmEligible: true,
        mistakes: [],
      })
  }, [best, host])

  useEffect(() => {
    if (phase !== 'running') return
    input.current?.focus({ preventScroll: true })
    let frame = 0
    state.current.last = performance.now()
    const tick = (time: number) => {
      const s = state.current
      const dt = Math.min(0.1, (time - s.last) / 1000)
      s.last = time
      s.played += dt * 1000
      const speed = rainSpeed(s.level) * (listening ? 0.6 : 1)
      let lost = 0
      s.drops = s.drops.filter((drop) => {
        drop.y += speed * dt
        if (drop.y >= 1) {
          lost++
          return false
        }
        return true
      })
      if (lost) {
        s.lives = Math.max(0, s.lives - lost)
        s.missed += lost
        s.combo = 0
      }
      s.spawnIn -= dt
      const limit = listening ? 1 : Math.min(3 + s.level, 7)
      if (s.spawnIn <= 0 && s.drops.length < limit) {
        const text = pool[Math.floor(Math.random() * pool.length)]
        if (!s.drops.some((drop) => drop.text === text)) {
          const drop = { id: s.nextId++, text, x: 6 + Math.random() * 74, y: 0 }
          s.drops.push(drop)
          if (listening) speakDrop(drop)
        }
        s.spawnIn = Math.max(0.7, 1.8 - s.level * 0.12)
      }
      setDrops(s.drops.map((drop) => ({ ...drop })))
      setStats({
        score: s.score,
        level: s.level,
        lives: s.lives,
        combo: s.combo,
        cleared: s.cleared,
        missed: s.missed,
      })
      if (s.lives <= 0) {
        end()
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const hide = () => {
      if (document.hidden) setPhase('paused')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [phase, pool, listening, speakDrop, end])

  function start() {
    state.current = {
      drops: [],
      spawnIn: 0.3,
      nextId: 1,
      last: 0,
      played: 0,
      chars: 0,
      score: 0,
      level: 1,
      lives: 3,
      combo: 0,
      cleared: 0,
      missed: 0,
    }
    setDrops([])
    setTyped('')
    setError(false)
    setStats({ score: 0, level: 1, lives: 3, combo: 0, cleared: 0, missed: 0 })
    setPhase('running')
  }

  function onType(raw: string) {
    const value = raw.toLowerCase().trim()
    const s = state.current
    const target = rainTarget(s.drops, value)
    if (value && target < 0) {
      if (!error) s.combo = 0
      setError(true)
      setTyped(raw)
      return
    }
    setError(false)
    if (target >= 0 && s.drops[target].text === value) {
      const [hit] = s.drops.splice(target, 1)
      s.score += rainScore(hit.text, s.combo)
      s.combo++
      s.cleared++
      s.chars += hit.text.length + 1
      s.level = 1 + Math.floor(s.cleared / 10)
      if (!reduced) {
        const burst = { id: hit.id, x: hit.x, y: hit.y }
        setBursts((current) => [...current, burst])
        setTimeout(
          () => setBursts((current) => current.filter((item) => item.id !== burst.id)),
          500,
        )
      }
      setTyped('')
      return
    }
    setTyped(raw)
  }

  const targetIndex = rainTarget(drops, typed.toLowerCase().trim())
  const targetDrop = targetIndex >= 0 ? drops[targetIndex] : undefined

  return (
    <div className="mode-body rain-mode">
      <div className="mode-toolbar">
        <label className="mode-check">
          <input
            type="checkbox"
            checked={listening}
            disabled={!canListen || phase === 'running'}
            onChange={(event) => setListen(event.target.checked)}
          />
          {t.rainListen}
        </label>
        <div className="rain-hud" aria-live="off">
          <span>
            {t.rainScore} <b>{stats.score}</b>
          </span>
          <span>
            {t.rainLevel} <b>{stats.level}</b>
          </span>
          <span className="rain-lives" aria-label={`${t.rainLives}: ${stats.lives}`}>
            {Array.from({ length: 3 }, (_, i) => (
              <i key={i} className={i < stats.lives ? 'on' : ''} />
            ))}
          </span>
          {stats.combo >= 5 && (
            <span className="rain-combo">
              {t.rainCombo} ×{Math.min(1 + Math.floor(stats.combo / 5), 4)}
            </span>
          )}
        </div>
      </div>
      {!canListen && <p className="mode-note">{t.rainListenNoVoice}</p>}
      {listening && <p className="mode-note">{t.rainListenHint}</p>}

      <div className={`rain-field ${phase}`}>
        {drops.map((drop) => (
          <span
            key={drop.id}
            className={`rain-drop ${drop === targetDrop ? 'is-target' : ''}`}
            style={{ left: `${drop.x}%`, top: `calc(${drop.y} * (100% - 34px))` }}
            lang="en"
          >
            {listening ? (
              <span className="rain-hidden" aria-label={t.rainHeard}>
                {'•'.repeat(drop.text.length)}
              </span>
            ) : drop === targetDrop ? (
              <>
                <b>{drop.text.slice(0, typed.trim().length)}</b>
                {drop.text.slice(typed.trim().length)}
              </>
            ) : (
              drop.text
            )}
          </span>
        ))}
        {bursts.map((burst) => (
          <span
            key={burst.id}
            className="rain-burst"
            style={{ left: `${burst.x + 4}%`, top: `calc(${burst.y} * (100% - 34px))` }}
            aria-hidden="true"
          >
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ transform: `rotate(${i * 45}deg) translateY(-22px)` }} />
            ))}
          </span>
        ))}
        <span className="rain-ground" aria-hidden="true" />
        {phase !== 'running' && (
          <div className="rain-overlay">
            {phase === 'over' && (
              <>
                <h3>{t.rainOver}</h3>
                <p>
                  {t.rainScore}: <b>{stats.score}</b> · {t.rainBest}:{' '}
                  <b>{Math.max(best, stats.score)}</b>
                </p>
              </>
            )}
            {phase === 'paused' ? (
              <button
                type="button"
                className="button primary large"
                onClick={() => {
                  setPhase('running')
                  input.current?.focus()
                }}
              >
                {t.rainResume}
              </button>
            ) : (
              <button type="button" className="button primary large" onClick={start}>
                {phase === 'over' ? t.rainAgain : t.rainStart}
              </button>
            )}
            {phase === 'over' && stats.score > 0 && (
              <ShareButton
                mode={t.modeNames.rain}
                stats={[
                  { label: t.rainScore, value: String(stats.score) },
                  { label: t.rainLevel, value: String(stats.level) },
                ]}
              />
            )}
            {phase === 'ready' && best > 0 && (
              <p>
                {t.rainBest}: <b>{best}</b>
              </p>
            )}
          </div>
        )}
      </div>

      <label className="input-label" htmlFor="rain-input">
        {t.rainInput}
      </label>
      <input
        ref={input}
        id="rain-input"
        lang="en"
        className={`dictation-input rain-input ${error ? 'has-error' : ''}`}
        value={typed}
        disabled={phase !== 'running'}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onPaste={(event) => event.preventDefault()}
        onChange={(event) => onType(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            setPhase('paused')
          } else if (event.key === 'Tab' && listening) {
            event.preventDefault()
            speakDrop(state.current.drops[0])
          }
        }}
      />
      {guide && phase === 'running' && !listening && (
        <KeyboardGuide next={targetDrop ? targetDrop.text[typed.trim().length] : undefined} />
      )}
    </div>
  )
}
