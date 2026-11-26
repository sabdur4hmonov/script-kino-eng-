import { useEffect, useRef, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import type { ModeHost } from './types'

type Take = { url: string; peaks: number[]; seconds: number }

/** Peaks for a simple bar waveform plus the speech duration (silence at both ends trimmed). */
async function analyse(blob: Blob): Promise<Omit<Take, 'url'>> {
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const context = new AudioCtx()
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer())
    const data = buffer.getChannelData(0)
    const bars = 64
    const size = Math.max(1, Math.floor(data.length / bars))
    const peaks: number[] = []
    for (let i = 0; i < bars; i++) {
      let max = 0
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j++)
        max = Math.max(max, Math.abs(data[j]))
      peaks.push(max)
    }
    const top = Math.max(...peaks, 0.001)
    const threshold = top * 0.12
    let first = 0
    let last = data.length - 1
    while (first < data.length && Math.abs(data[first]) < threshold) first++
    while (last > first && Math.abs(data[last]) < threshold) last--
    return {
      peaks: peaks.map((peak) => peak / top),
      seconds: Math.max(0, (last - first) / buffer.sampleRate),
    }
  } finally {
    void context.close()
  }
}

export default function ShadowMode({ host }: { host: ModeHost }) {
  const cue = host.cues[host.index]
  const supported =
    typeof window.MediaRecorder === 'function' && !!navigator.mediaDevices?.getUserMedia
  const [recording, setRecording] = useState(false)
  const [take, setTake] = useState<Take>()
  const [problem, setProblem] = useState('')
  const [comparing, setComparing] = useState(false)
  const recorder = useRef<MediaRecorder | undefined>(undefined)
  const stopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const player = useRef<HTMLAudioElement>(null)
  const wasPlaying = useRef(false)
  const original = Math.max(0.1, cue.end - cue.start)

  useEffect(() => {
    setTake((current) => {
      if (current) URL.revokeObjectURL(current.url)
      return undefined
    })
    setProblem('')
    setComparing(false)
  }, [cue.id])

  useEffect(
    () => () => {
      clearTimeout(stopTimer.current)
      if (recorder.current?.state === 'recording') recorder.current.stop()
    },
    [],
  )

  // "Solishtirish": once the original clip stops, play the learner's take.
  useEffect(() => {
    if (comparing && wasPlaying.current && !host.playing) {
      setComparing(false)
      void player.current?.play().catch(() => undefined)
    }
    wasPlaying.current = host.playing
  }, [host.playing, comparing])

  async function record() {
    setProblem('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const media = new MediaRecorder(stream)
      recorder.current = media
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      media.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecording(false)
        clearTimeout(stopTimer.current)
        const blob = new Blob(chunks, { type: media.mimeType || 'audio/webm' })
        const url = URL.createObjectURL(blob)
        try {
          const info = await analyse(blob)
          setTake((current) => {
            if (current) URL.revokeObjectURL(current.url)
            return { url, ...info }
          })
        } catch {
          setTake((current) => {
            if (current) URL.revokeObjectURL(current.url)
            return { url, peaks: [], seconds: 0 }
          })
        }
      }
      host.stopClip()
      media.start()
      setRecording(true)
      stopTimer.current = setTimeout(
        () => {
          if (media.state === 'recording') media.stop()
        },
        Math.min(20, Math.max(3, original * 2 + 1)) * 1000,
      )
    } catch {
      setProblem(t.shadowNoMic)
      setRecording(false)
    }
  }

  const ratio = take?.seconds ? take.seconds / original : 0

  return (
    <div className="mode-body shadow-mode">
      <p className="shadow-sentence" lang="en">
        {cue.text}
      </p>
      {!supported ? (
        <p className="mode-note">{t.shadowUnsupported}</p>
      ) : (
        <>
          <div className="practice-actions shadow-actions">
            <button
              type="button"
              className={`button ${host.playing ? 'primary' : 'ghost'}`}
              onClick={() => void host.replay()}
            >
              {t.shadowListen}
            </button>
            {recording ? (
              <button
                type="button"
                className="button primary shadow-rec is-recording"
                onClick={() => recorder.current?.stop()}
              >
                <span className="rec-dot" aria-hidden="true" />
                {t.shadowStop}
              </button>
            ) : (
              <button
                type="button"
                className="button primary shadow-rec"
                onClick={() => void record()}
              >
                <span className="rec-dot" aria-hidden="true" />
                {t.shadowRecord}
              </button>
            )}
            <button
              type="button"
              className="button ghost"
              disabled={!take || recording}
              onClick={() => {
                setComparing(true)
                void host.replay()
              }}
            >
              {t.shadowCompare}
            </button>
            <button type="button" className="text-button skip" onClick={host.advance}>
              {t.next} ↗
            </button>
          </div>
          {problem && <p className="mode-note error">{problem}</p>}
          {take && (
            <div className="shadow-take">
              <span className="memory-label">{t.shadowYours}</span>
              <div className="shadow-wave" aria-hidden="true">
                {take.peaks.map((peak, i) => (
                  <i key={i} style={{ height: `${Math.max(6, peak * 100)}%` }} />
                ))}
              </div>
              <audio ref={player} src={take.url} controls />
              <p className="shadow-length">
                {t.shadowLength}: {t.shadowOriginal} <b>{original.toFixed(1)} s</b> ·{' '}
                {t.shadowYours}{' '}
                <b className={ratio && Math.abs(ratio - 1) <= 0.25 ? 'good' : ''}>
                  {take.seconds.toFixed(1)} s
                </b>
              </p>
            </div>
          )}
          <p className="mode-note">{t.shadowPrivacy}</p>
        </>
      )}
    </div>
  )
}
