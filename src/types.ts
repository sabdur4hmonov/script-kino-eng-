import type { WhisperChunk, WhisperModel } from './lib/whisper-types'

export type Cue = {
  id: string
  start: number
  end: number
  text: string
  words?: WhisperChunk[]
  model?: WhisperModel
  alternative?: string
}
export type Device = 'phone' | 'desktop'
export type PracticeMode = 'dictation' | 'gap' | 'memory' | 'race' | 'rain' | 'shadow'
export type Attempt = {
  cueId: string
  correct: number
  total: number
  chars: number
  ms: number
  wpmEligible?: boolean
  device: Device
  at: number
  mistakes?: string[]
  spelling?: string[]
  mode?: PracticeMode
}
export type Session = {
  fingerprint: string
  mediaName?: string
  mediaSize?: number
  cues: Cue[]
  source: string
  offset: number
  index: number
  edits: Record<string, string>
  attempts: Attempt[]
  mistakes: Record<string, number>
  spelling?: Record<string, number>
  ready?: Cue[]
  refinements?: Record<string, Cue>
  completed: boolean
  mode?: PracticeMode
  best?: Record<string, number>
  work?: {
    cueId: string
    answer: string
    ms: number
    wpmEligible?: boolean
    device: Device
    checked: boolean
    attemptAt?: number
    correction?: { previous?: string }
    revealed: boolean
  }
}
export type Track = {
  id: string
  language: string
  name: string
  codec: string
  supported: boolean
}
export type MediaScan = {
  input: import('mediabunny').Input
  audio: import('mediabunny').InputAudioTrack | null
  audioOnly: boolean
  localFile?: File
  tracks: Track[]
  audioWarning: boolean
  audioCodec: string
  extract: (id: string, signal: AbortSignal, progress: (n: number) => void) => Promise<Cue[]>
  dispose: () => void
}
