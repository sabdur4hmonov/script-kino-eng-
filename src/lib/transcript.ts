import type { Cue } from '../types'
import type { WhisperChunk, WhisperModel } from './whisper-types'

export const doubtfulThreshold = 0.55
export type TranscriptWindow = {
  start: number
  end: number
  chunks: WhisperChunk[]
  wordTimestamps: boolean
  model: WhisperModel
}
export type Corpus = {
  duration: number
  windows: TranscriptWindow[]
  settings?: { model: WhisperModel; revision: string; pipelineVersion: number }
}
export const aheadSeconds = 300

export function nextWindow(corpus: Corpus, position: number, priority?: number) {
  const goal = Math.min(corpus.duration, (priority ?? position) + aheadSeconds)
  let start = priority ?? position
  for (const window of corpus.windows) {
    if (window.end <= start + 0.001) continue
    if (window.start > start + 0.001)
      return start < goal - 0.001 ? { start, end: Math.min(window.start, start + 30) } : undefined
    start = window.end
  }
  return start < goal - 0.001 ? { start, end: Math.min(corpus.duration, start + 30) } : undefined
}

function noise(text: string) {
  return (
    !/[a-z]/i.test(text) ||
    /^(?:\[[^\]]+\]|\([^)]*(?:music|singing)[^)]*\)|[♪♫].*[♪♫])$/i.test(text) ||
    /^(?:thank(?:s| you) for watching|please subscribe)[.! ]*$/i.test(text)
  )
}

export function sentences(window: TranscriptWindow, includeShort: boolean): Cue[] {
  return transcriptSentences([window], includeShort)
}

export function transcriptSentences(windows: TranscriptWindow[], includeShort: boolean, duration?: number): Cue[] {
  const cues: Cue[] = []
  let words: (WhisperChunk & { window: TranscriptWindow; relativeStart: number })[] = []
  const flush = () => {
    const text = words
      .map((word) => word.text)
      .join(' ')
      .replace(/\s+([.?!,])/g, '$1')
      .trim()
    const repetitions = text.toLowerCase().match(/[a-z']+/g) ?? []
    if (
      (includeShort || repetitions.length >= 3) &&
      !noise(text) &&
      !(repetitions.length >= 4 && new Set(repetitions).size === 1)
    ) {
      const first = words[0]
      const last = words.at(-1)!
      const start = first.start
      const end = last.end
      if (end > start)
        cues.push({
          id: `ai-${first.window.start}-${first.relativeStart}`,
          start,
          end,
          text,
          words: words.map(({ text, start, end, confidence, noSpeech }) => ({ text, start, end, confidence, noSpeech })),
          model: first.window.model,
        })
    }
    words = []
  }
  let end: number | undefined
  for (const window of windows) {
    if (end === undefined || Math.abs(window.start - end) > 0.001) flush()
    for (const chunk of window.chunks) {
      if (!Number.isFinite(chunk.start) || !Number.isFinite(chunk.end) || chunk.end <= chunk.start)
        continue
      if ((chunk.noSpeech ?? 0) >= 0.65 || (chunk.confidence ?? 1) < 0.12 || noise(chunk.text)) {
        flush()
        continue
      }
      const tokens = chunk.text.trim().split(/\s+/)
      for (const text of tokens) {
        const last = words.at(-1)
        if ((last && window.start + chunk.start - last.end >= 0.8) || words.length === 20) flush()
        words.push({ ...chunk, text, window, relativeStart: chunk.start, start: window.start + chunk.start, end: window.start + chunk.end })
        if (/[.?!][”"']?$/.test(text)) flush()
      }
    }
    end = window.end
  }
  const last = words.at(-1)
  const waitingForContinuation = duration !== undefined && end !== undefined && end < duration - 0.001 &&
    last !== undefined && end - last.end < 0.8
  if (!waitingForContinuation) flush()
  return cues.filter(
    (cue, index) =>
      !cues
        .slice(Math.max(0, index - 3), index)
        .some((previous) => previous.text.toLowerCase() === cue.text.toLowerCase()),
  )
}

export function coverage(corpus: Corpus) {
  let end = 0
  for (const part of corpus.windows) {
    if (part.start > end + 0.001) break
    end = Math.max(end, part.end)
  }
  return end
}
