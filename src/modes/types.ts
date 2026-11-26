import type { Device, PracticeMode } from '../types'
import type { usePronunciation } from '../lib/use-pronunciation'

export type GameMode = Exclude<PracticeMode, 'dictation'>

export type ModeCue = {
  id: string
  text: string
  start: number
  end: number
  /** Lower-case words Whisper was unsure about — never used as answers. */
  doubtful: Set<string>
}

export type ModeResult = {
  cueId: string
  correct: number
  total: number
  chars: number
  ms: number
  wpmEligible: boolean
  mistakes: string[]
  spelling?: string[]
}

export type ModeHost = {
  mode: GameMode
  cues: ModeCue[]
  index: number
  completed: boolean
  mistakes: Record<string, number>
  best: Record<string, number>
  device: Device
  playing: boolean
  replay: () => Promise<void>
  stopClip: () => void
  advance: () => void
  pronunciation: ReturnType<typeof usePronunciation>
  onResult: (result: ModeResult) => void
  onBest: (key: string, value: number) => void
}
