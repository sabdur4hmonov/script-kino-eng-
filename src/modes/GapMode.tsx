import { useEffect, useMemo, useRef, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import { useSetting, useTypingClock } from './hooks'
import { gradeGap, pickGapIndices, tokenize } from './logic'
import type { GapVerdict } from './logic'
import type { ModeHost } from './types'
import { ReplayButton } from './ReplayButton'
import { KeyboardGuide } from './KeyboardGuide'

export default function GapMode({ host, guide }: { host: ModeHost; guide: boolean }) {
  const cue = host.cues[host.index]
  const [count, setCount] = useSetting<number>('kt-gap-count', 1)
  // Snapshot mistakes per sentence so recording a result doesn't move the blanks.
  const mistakes = useRef(host.mistakes)
  const indices = useMemo(() => {
    mistakes.current = host.mistakes
    return pickGapIndices(cue.text, { count, mistakes: mistakes.current, doubtful: cue.doubtful })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue.id, cue.text, count])
  const tokens = useMemo(() => tokenize(cue.text), [cue.text])
  const [values, setValues] = useState<Record<number, string>>({})
  const [verdicts, setVerdicts] = useState<Record<number, GapVerdict>>()
  const first = useRef<HTMLInputElement>(null)
  const { clock, onInput, reset } = useTypingClock()

  useEffect(() => {
    setValues({})
    setVerdicts(undefined)
    reset()
    first.current?.focus({ preventScroll: true })
  }, [cue.id, count, reset])

  function check() {
    if (verdicts) {
      host.advance()
      return
    }
    if (!indices.some((i) => values[i]?.trim())) return
    host.stopClip()
    const result: Record<number, GapVerdict> = {}
    let correct = 0
    let chars = 0
    const wrong: string[] = []
    const spelling: string[] = []
    for (const i of indices) {
      const verdict = gradeGap(tokens[i].word, values[i] ?? '')
      result[i] = verdict
      if (verdict === 'correct') {
        correct += 1
        chars += (values[i] ?? '').trim().length + 1
      } else if (verdict === 'spelling') {
        correct += 0.5
        spelling.push(tokens[i].word)
      } else wrong.push(tokens[i].word)
    }
    setVerdicts(result)
    host.onResult({
      cueId: cue.id,
      correct,
      total: indices.length,
      chars,
      ms: clock.current.ms,
      wpmEligible: clock.current.eligible,
      mistakes: wrong,
      spelling,
    })
  }

  const score = verdicts
    ? Math.round(
        (indices.reduce(
          (sum, i) => sum + (verdicts[i] === 'correct' ? 1 : verdicts[i] === 'spelling' ? 0.5 : 0),
          0,
        ) /
          Math.max(1, indices.length)) *
          100,
      )
    : 0

  return (
    <div className="mode-body gap-mode">
      <div className="mode-toolbar">
        <ReplayButton host={host} />
        <div className="speed" role="group" aria-label={t.gapBlanks}>
          {[1, 2, 3].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={count === value}
              className={count === value ? 'selected' : ''}
              onClick={() => setCount(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <p className="gap-sentence" lang="en">
        {tokens.map((token, i) => {
          if (!indices.includes(i)) return <span key={i}>{token.raw} </span>
          const [, before, , after] =
            token.raw.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u) ?? []
          const verdict = verdicts?.[i]
          return (
            <span key={i} className="gap-slot">
              {before}
              <span className="gap-field">
                <input
                  ref={i === indices[0] ? first : undefined}
                  aria-label={`${t.gapLabel} ${indices.indexOf(i) + 1}`}
                  className={verdict ? `gap-input gap-${verdict}` : 'gap-input'}
                  style={{ width: `${Math.max(3, token.word.length + 1.5)}ch` }}
                  value={values[i] ?? ''}
                  readOnly={!!verdicts}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  onInput={onInput}
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [i]: event.target.value }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      check()
                    }
                  }}
                />
                {verdict && verdict !== 'correct' && (
                  <small className="gap-answer">{token.word}</small>
                )}
              </span>
              {after}{' '}
            </span>
          )
        })}
      </p>
      {!indices.length && <p className="mode-note">{t.gapNoWord}</p>}
      <div className="practice-actions">
        <button
          type="button"
          className="button primary"
          onClick={check}
          disabled={!verdicts && !indices.some((i) => values[i]?.trim())}
        >
          {verdicts ? t.next : t.check}
        </button>
        {!verdicts && (
          <button type="button" className="text-button skip" onClick={host.advance}>
            {t.skip} ↗
          </button>
        )}
        {verdicts && (
          <span
            className={`mode-score ${score >= 90 ? 'score-good' : score >= 50 ? 'score-mid' : 'score-low'}`}
          >
            {t.gapResult}: <b>{score}%</b>
          </span>
        )}
      </div>
      {guide && <KeyboardGuide />}
    </div>
  )
}
