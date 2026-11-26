// Daily progress across all movies, kept only in this browser (localStorage, ~1 KB per month).
import type { PracticeMode } from '../types'

export type RoundMode = PracticeMode | 'speed'
export type Round = {
  mode: RoundMode
  correct: number
  total: number
  chars: number
  ms: number
  wpmEligible: boolean
}
export type Day = {
  words: number
  chars: number
  ms: number
  correct: number
  total: number
  rounds: number
  bestWpm: number
}
export type Progress = {
  version: 1
  days: Record<string, Day>
  totalWords: number
  bestWpm: number
  speedBest: number
  goal: number
  unlocked: Record<string, string>
}

const KEY = 'kt-progress-v1'
export const PROGRESS_EVENT = 'kt-progress'
export const GOALS = [50, 100, 200, 500]

export function dayKey(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function emptyProgress(): Progress {
  return { version: 1, days: {}, totalWords: 0, bestWpm: 0, speedBest: 0, goal: 100, unlocked: {} }
}

const emptyDay = (): Day => ({
  words: 0,
  chars: 0,
  ms: 0,
  correct: 0,
  total: 0,
  rounds: 0,
  bestWpm: 0,
})
const finite = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Progress> | null
    if (!raw || raw.version !== 1 || typeof raw.days !== 'object') return emptyProgress()
    const days: Record<string, Day> = {}
    for (const [key, day] of Object.entries(raw.days ?? {}))
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && day && typeof day === 'object')
        days[key] = Object.fromEntries(
          Object.keys(emptyDay()).map((field) => [
            field,
            finite((day as Record<string, unknown>)[field]),
          ]),
        ) as Day
    return {
      version: 1,
      days,
      totalWords: finite(raw.totalWords),
      bestWpm: finite(raw.bestWpm),
      speedBest: finite(raw.speedBest),
      goal: GOALS.includes(raw.goal as number) ? (raw.goal as number) : 100,
      unlocked: typeof raw.unlocked === 'object' && raw.unlocked ? { ...raw.unlocked } : {},
    }
  } catch {
    return emptyProgress()
  }
}

export function saveProgress(progress: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
    /* private mode or full storage: progress just isn't remembered */
  }
}

export function wpmOf(chars: number, ms: number) {
  return ms > 0 ? Math.round(chars / 5 / (ms / 60000)) : 0
}

/** Consecutive practice days ending today (or yesterday, so the streak survives until midnight). */
export function streak(progress: Progress, today = new Date()) {
  const date = new Date(today)
  if (!progress.days[dayKey(date)]?.rounds) date.setDate(date.getDate() - 1)
  let count = 0
  while (progress.days[dayKey(date)]?.rounds) {
    count++
    date.setDate(date.getDate() - 1)
  }
  return count
}

export function lastDays(progress: Progress, count: number, today = new Date()) {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(today)
    date.setDate(date.getDate() - (count - 1 - i))
    const key = dayKey(date)
    return { key, date, ...(progress.days[key] ?? emptyDay()) }
  })
}

export type AchievementId =
  | 'first'
  | 'words100'
  | 'words1000'
  | 'words10000'
  | 'streak3'
  | 'streak7'
  | 'streak30'
  | 'wpm40'
  | 'wpm60'
  | 'wpm80'
  | 'perfect'
  | 'goal'

export const ACHIEVEMENTS: {
  id: AchievementId
  test: (p: Progress, round: Round, today: Date) => boolean
}[] = [
  { id: 'first', test: (p) => p.totalWords > 0 },
  { id: 'words100', test: (p) => p.totalWords >= 100 },
  { id: 'words1000', test: (p) => p.totalWords >= 1000 },
  { id: 'words10000', test: (p) => p.totalWords >= 10000 },
  { id: 'streak3', test: (p, _r, d) => streak(p, d) >= 3 },
  { id: 'streak7', test: (p, _r, d) => streak(p, d) >= 7 },
  { id: 'streak30', test: (p, _r, d) => streak(p, d) >= 30 },
  { id: 'wpm40', test: (p) => Math.max(p.bestWpm, p.speedBest) >= 40 },
  { id: 'wpm60', test: (p) => Math.max(p.bestWpm, p.speedBest) >= 60 },
  { id: 'wpm80', test: (p) => Math.max(p.bestWpm, p.speedBest) >= 80 },
  { id: 'perfect', test: (_p, r) => r.mode !== 'speed' && r.total >= 5 && r.correct >= r.total },
  { id: 'goal', test: (p, _r, d) => (p.days[dayKey(d)]?.words ?? 0) >= p.goal },
]

/** Adds one finished round. Pure: returns the new progress and newly unlocked achievements. */
export function applyRound(previous: Progress, round: Round, now = new Date()) {
  const progress: Progress = {
    ...previous,
    days: { ...previous.days },
    unlocked: { ...previous.unlocked },
  }
  const key = dayKey(now)
  const day = { ...(progress.days[key] ?? emptyDay()) }
  const words = Math.max(0, Math.round(round.correct))
  day.words += words
  day.correct += Math.max(0, round.correct)
  day.total += Math.max(0, round.total)
  day.rounds += 1
  // WPM only from typed (not pasted) rounds of at least one second and three words.
  if (round.wpmEligible && round.ms >= 1000 && round.chars > 0) {
    day.chars += round.chars
    day.ms += round.ms
    const speed = wpmOf(round.chars, round.ms)
    if (round.total >= 3 && speed <= 250) {
      day.bestWpm = Math.max(day.bestWpm, speed)
      if (round.mode === 'speed') progress.speedBest = Math.max(progress.speedBest, speed)
      else progress.bestWpm = Math.max(progress.bestWpm, speed)
    }
  }
  progress.days[key] = day
  progress.totalWords += words
  // keep about 13 months of history
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - 400)
  const oldest = dayKey(cutoff)
  for (const date of Object.keys(progress.days)) if (date < oldest) delete progress.days[date]
  const unlocked: AchievementId[] = []
  for (const achievement of ACHIEVEMENTS)
    if (!progress.unlocked[achievement.id] && achievement.test(progress, round, now)) {
      progress.unlocked[achievement.id] = key
      unlocked.push(achievement.id)
    }
  return { progress, unlocked }
}

export function recordRound(round: Round) {
  if (round.total <= 0) return []
  const { progress, unlocked } = applyRound(loadProgress(), round)
  saveProgress(progress)
  try {
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { unlocked } }))
  } catch {
    /* non-browser test environment */
  }
  return unlocked
}

export function setGoal(goal: number) {
  const progress = loadProgress()
  progress.goal = GOALS.includes(goal) ? goal : 100
  saveProgress(progress)
  try {
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { unlocked: [] } }))
  } catch {
    /* ignore */
  }
}
