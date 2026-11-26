import { useEffect, useMemo, useRef, useState } from 'react'
import { uzProgress as t } from '../i18n/uz-progress'
import { recordRound, loadProgress } from '../lib/progress'
import { ShareButton } from '../modes/ShareButton'
import { useSetting } from '../modes/hooks'
import './progress.css'

// 200 frequent English words (public-domain frequency knowledge, no external list).
const COMMON =
  `the be to of and a in that have it for not on with he as you do at this but his by from
they we say her she or an will my one all would there their what so up out if about who get which go me
when make can like time no just him know take people into year your good some could them see other than
then now look only come its over think also back after use two how our work first well way even new want
because any these give day most us very find thing tell man woman child life world school still try last
ask need feel three never become leave put mean keep let begin seem help talk turn start show hear play
run move live believe hold bring happen write provide sit stand lose pay meet include continue set learn
change lead understand watch follow stop create speak read allow add spend grow open walk win offer
remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain
suggest raise pass sell require report decide pull movie story night home house money family friend
question answer music water food city room voice light minute idea face game word`
    .split(/\s+/)
    .filter(Boolean)

function shuffled(words: string[], count: number) {
  const out: string[] = []
  while (out.length < count) {
    const copy = [...words]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    out.push(...copy)
  }
  return out.slice(0, count)
}

export type SpeedResult = {
  wpm: number
  raw: number
  accuracy: number
  correct: number
  wrong: number
}

/** Monkeytype-style scoring: correct words' characters plus their spaces, per 5 chars per minute. */
export function scoreSpeed(
  target: string[],
  typed: string[],
  keystrokes: { ok: number; all: number },
  seconds: number,
): SpeedResult {
  let correctChars = 0
  let allChars = 0
  let correct = 0
  let wrong = 0
  typed.forEach((word, i) => {
    allChars += word.length + 1
    if (word === target[i]) {
      correct++
      correctChars += word.length + 1
    } else wrong++
  })
  const minutes = seconds / 60
  return {
    wpm: Math.round(correctChars / 5 / minutes),
    raw: Math.round(allChars / 5 / minutes),
    accuracy: keystrokes.all ? Math.round((keystrokes.ok / keystrokes.all) * 100) : 0,
    correct,
    wrong,
  }
}

export default function SpeedTest({
  onClose,
  movieWords,
}: {
  onClose: () => void
  movieWords?: string[]
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [duration, setDuration] = useSetting<number>('kt-speed-duration', 30)
  const usableMovie = (movieWords ?? []).filter((word) => /^[a-z][a-z']{1,11}$/.test(word))
  const [source, setSource] = useSetting<'common' | 'movie'>('kt-speed-source', 'common')
  const pool = source === 'movie' && usableMovie.length >= 20 ? usableMovie : COMMON
  const [round, setRound] = useState(0)
  const target = useMemo(() => shuffled(pool, 400), [pool, round])
  const [typed, setTyped] = useState<string[]>([])
  const [current, setCurrent] = useState('')
  const [started, setStarted] = useState(0)
  const [now, setNow] = useState(0)
  const [result, setResult] = useState<SpeedResult>()
  const [best, setBest] = useState(() => loadProgress().speedBest)
  const [newBest, setNewBest] = useState(false)
  const keys = useRef({ ok: 0, all: 0 })

  useEffect(() => {
    dialog.current?.showModal()
    input.current?.focus()
  }, [])

  function reset() {
    setRound((value) => value + 1)
    setTyped([])
    setCurrent('')
    setStarted(0)
    setResult(undefined)
    setNewBest(false)
    keys.current = { ok: 0, all: 0 }
    setTimeout(() => input.current?.focus(), 0)
  }

  useEffect(reset, [duration, source]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!started || result) return
    const timer = setInterval(() => {
      const elapsed = (performance.now() - started) / 1000
      setNow(elapsed)
      if (elapsed >= duration) {
        clearInterval(timer)
        finish()
      }
    }, 100)
    return () => clearInterval(timer)
  })

  function finish() {
    const words = [...typed, ...(current ? [current] : [])]
    const score = scoreSpeed(target, words, keys.current, duration)
    setResult(score)
    const previous = loadProgress().speedBest
    recordRound({
      mode: 'speed',
      correct: score.correct,
      total: score.correct + score.wrong,
      chars: Math.round((score.wpm * 5 * duration) / 60),
      ms: duration * 1000,
      wpmEligible: true,
    })
    if (score.wpm > previous && score.correct + score.wrong >= 3) {
      setNewBest(true)
      setBest(score.wpm)
    }
  }

  function onChange(value: string) {
    if (result) return
    if (!started && value.trim()) setStarted(performance.now())
    const index = typed.length
    const expected = target[index] ?? ''
    if (value.endsWith(' ')) {
      const word = value.trim()
      if (!word) return
      keys.current.all++
      if (word === expected) keys.current.ok++
      setTyped((list) => [...list, word])
      setCurrent('')
      return
    }
    if (value.length > current.length) {
      const char = value[value.length - 1]
      keys.current.all++
      if (expected[value.length - 1] === char) keys.current.ok++
    }
    setCurrent(value.toLowerCase())
  }

  const index = typed.length
  const windowStart = Math.max(0, index - 8)
  const visible = target.slice(windowStart, index + 30)
  const left = Math.max(0, duration - (started ? now : 0))
  const liveWpm =
    started && now > 1 ? Math.round(scoreSpeed(target, typed, keys.current, now).wpm) : 0

  return (
    <dialog
      ref={dialog}
      className="help-dialog speed-dialog"
      aria-labelledby="speed-title"
      onClose={onClose}
    >
      <div className="help-heading">
        <h2 id="speed-title">{t.speedTitle}</h2>
        <button className="button" onClick={() => dialog.current?.close()}>
          {t.close}
        </button>
      </div>
      <div className="speed-settings">
        <div className="speed" role="group" aria-label={t.speedDuration}>
          {[15, 30, 60].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={duration === value}
              className={duration === value ? 'selected' : ''}
              onClick={() => setDuration(value)}
            >
              {value}
              {t.speedSeconds}
            </button>
          ))}
        </div>
        {usableMovie.length >= 20 && (
          <div className="speed" role="group">
            {(['common', 'movie'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={source === value}
                className={source === value ? 'selected' : ''}
                onClick={() => setSource(value)}
              >
                {value === 'movie' ? t.speedMovieWords : t.speedCommonWords}
              </button>
            ))}
          </div>
        )}
      </div>
      {!result ? (
        <>
          <div className="speed-hud" aria-live="off">
            <span>
              <b>{Math.ceil(left)}</b> {t.speedSeconds} {t.speedTimeLeft}
            </span>
            <span>
              <b>{liveWpm}</b> WPM
            </span>
            {best > 0 && (
              <span>
                {t.speedBest}: <b>{best}</b>
              </span>
            )}
          </div>
          <p className="speed-words" lang="en" onClick={() => input.current?.focus()}>
            {visible.map((word, i) => {
              const at = windowStart + i
              if (at < index)
                return (
                  <span key={at} className={typed[at] === word ? 'sw done' : 'sw miss'}>
                    {word}{' '}
                  </span>
                )
              if (at === index)
                return (
                  <span key={at} className="sw current">
                    {[...word].map((char, j) => (
                      <i
                        key={j}
                        className={
                          j < current.length
                            ? current[j] === char
                              ? 'ok'
                              : 'bad'
                            : j === current.length
                              ? 'caret'
                              : ''
                        }
                      >
                        {char}
                      </i>
                    ))}
                    {current.length > word.length && (
                      <i className="bad">{current.slice(word.length)}</i>
                    )}{' '}
                  </span>
                )
              return (
                <span key={at} className="sw">
                  {word}{' '}
                </span>
              )
            })}
          </p>
          <label className="input-label" htmlFor="speed-input">
            {t.speedInput}
          </label>
          <input
            ref={input}
            id="speed-input"
            lang="en"
            className="dictation-input speed-input"
            value={current}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onPaste={(event) => event.preventDefault()}
            onChange={(event) => onChange(event.target.value)}
          />
          <p className="pg-note">{t.speedHint}</p>
        </>
      ) : (
        <div className="speed-result" aria-live="polite">
          <p className="speed-big">
            <b>{result.wpm}</b> WPM
          </p>
          {newBest && <p className="race-best">{t.speedNewBest}</p>}
          <dl className="pg-records">
            <div>
              <dt>{t.accuracy}</dt>
              <dd>{result.accuracy}%</dd>
            </div>
            <div>
              <dt>{t.speedRaw}</dt>
              <dd>{result.raw}</dd>
            </div>
            <div>
              <dt>{t.speedCorrectWords}</dt>
              <dd>{result.correct}</dd>
            </div>
            <div>
              <dt>{t.speedWrongWords}</dt>
              <dd>{result.wrong}</dd>
            </div>
          </dl>
          <div className="practice-actions">
            <button type="button" className="button primary" onClick={reset}>
              {t.speedRestart}
            </button>
            <ShareButton
              mode={t.speedTitle}
              extras={{ label: `${t.speedTitle.toUpperCase()} · ${duration} ${t.speedSeconds}` }}
              stats={[
                { label: 'WPM', value: String(result.wpm) },
                { label: t.accuracy, value: `${result.accuracy}%` },
                { label: t.speedCorrectWords, value: String(result.correct) },
              ]}
            />
          </div>
        </div>
      )}
    </dialog>
  )
}
