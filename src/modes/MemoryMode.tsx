import { useEffect, useRef, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import { checkAnswer } from '../lib/checking'
import { useSetting, useTypingClock } from './hooks'
import { memorySeconds } from './logic'
import type { ModeHost } from './types'
import { KeyboardGuide } from './KeyboardGuide'
import { ShareButton } from './ShareButton'

type Phase = 'ready' | 'showing' | 'typing' | 'checked'

export default function MemoryMode({ host, guide }: { host: ModeHost; guide: boolean }) {
  const cue = host.cues[host.index]
  const [phase, setPhase] = useState<Phase>('ready')
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<ReturnType<typeof checkAnswer>>()
  const [audio, setAudio] = useSetting<boolean>('kt-memory-audio', true)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const input = useRef<HTMLTextAreaElement>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const { clock, onInput, reset } = useTypingClock()
  const seconds = memorySeconds(cue.text)

  useEffect(() => {
    clearTimeout(timer.current)
    setPhase('ready')
    setAnswer('')
    setResult(undefined)
    reset()
    startButton.current?.focus({ preventScroll: true })
    return () => clearTimeout(timer.current)
  }, [cue.id, reset])

  function start() {
    setPhase('showing')
    timer.current = setTimeout(() => {
      setPhase('typing')
      if (audio) void host.replay()
      setTimeout(() => input.current?.focus({ preventScroll: true }), 0)
    }, seconds * 1000)
  }

  function submit() {
    if (phase === 'checked') {
      host.advance()
      return
    }
    if (!answer.trim()) return
    host.stopClip()
    const checked = checkAnswer(cue.text, answer)
    setResult(checked)
    setPhase('checked')
    host.onResult({
      cueId: cue.id,
      correct: checked.correct,
      total: checked.total,
      chars: clock.current.eligible ? checked.chars : 0,
      ms: clock.current.eligible ? clock.current.ms : 0,
      wpmEligible: clock.current.eligible,
      mistakes: checked.mistakes,
      spelling: checked.spelling,
    })
  }

  return (
    <div className="mode-body memory-mode">
      <div className="memory-stage" data-phase={phase}>
        {phase === 'ready' && (
          <>
            <button
              ref={startButton}
              type="button"
              className="button primary large"
              onClick={start}
            >
              {t.memoryStart}
            </button>
            <label className="mode-check">
              <input
                type="checkbox"
                checked={audio}
                onChange={(event) => setAudio(event.target.checked)}
              />
              {t.memoryAudio}
            </label>
          </>
        )}
        {phase === 'showing' && (
          <>
            <span className="memory-label">{t.memoryShowing}</span>
            <p className="memory-sentence" lang="en">
              {cue.text}
            </p>
            <span className="memory-timer" aria-hidden="true">
              <i style={{ animationDuration: `${seconds}s` }} />
            </span>
          </>
        )}
        {(phase === 'typing' || phase === 'checked') && (
          <span className="memory-label">{phase === 'typing' ? t.memoryHidden : t.answer}</span>
        )}
        {phase === 'checked' && (
          <p className="memory-sentence revealed" lang="en">
            {cue.text}
          </p>
        )}
      </div>
      {(phase === 'typing' || phase === 'checked') && (
        <>
          <label className="input-label" htmlFor="memory-input">
            {t.memoryInput}
          </label>
          <textarea
            ref={input}
            id="memory-input"
            lang="en"
            className="dictation-input"
            rows={2}
            value={answer}
            readOnly={phase === 'checked'}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onInput={onInput}
            onChange={(event) => setAnswer(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                submit()
              }
            }}
          />
          {result && (
            <div className="mode-diff" lang="en">
              {result.diff.map((word, i) => (
                <span className={`diff-${word.kind}`} key={i}>
                  {word.text}
                </span>
              ))}
            </div>
          )}
          <div className="practice-actions">
            <button
              type="button"
              className="button primary"
              onClick={submit}
              disabled={phase === 'typing' && !answer.trim()}
            >
              {phase === 'checked' ? t.next : t.check}
            </button>
            {result && (
              <span className="mode-score">
                {t.accuracy}:{' '}
                <b>
                  {result.accuracy ?? '—'}
                  {result.accuracy !== null ? '%' : ''}
                </b>
              </span>
            )}
            {result && result.accuracy !== null && (
              <ShareButton
                mode={t.modeNames.memory}
                stats={[{ label: t.accuracy, value: `${result.accuracy}%` }]}
              />
            )}
          </div>
        </>
      )}
      {guide && phase !== 'ready' && <KeyboardGuide />}
    </div>
  )
}
