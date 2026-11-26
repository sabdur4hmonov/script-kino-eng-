import { describe, expect, it } from 'vitest'
import { applyRound, dayKey, emptyProgress, lastDays, streak, wpmOf } from '../src/lib/progress'
import type { Round } from '../src/lib/progress'

const round = (over: Partial<Round> = {}): Round => ({
  mode: 'dictation',
  correct: 5,
  total: 5,
  chars: 30,
  ms: 12000,
  wpmEligible: true,
  ...over,
})
const at = (iso: string) => new Date(iso + 'T12:00:00')

describe('progress', () => {
  it('adds words, typing time and best WPM per day', () => {
    const { progress, unlocked } = applyRound(emptyProgress(), round(), at('2026-11-26'))
    const day = progress.days['2026-11-26']
    expect(day.words).toBe(5)
    expect(day.rounds).toBe(1)
    expect(wpmOf(day.chars, day.ms)).toBe(30)
    expect(progress.bestWpm).toBe(30)
    expect(unlocked).toEqual(expect.arrayContaining(['first', 'perfect']))
  })
  it('keeps pasted rounds out of WPM and keeps speed-test bests separate', () => {
    let p = applyRound(emptyProgress(), round({ wpmEligible: false, chars: 500 })).progress
    expect(p.bestWpm).toBe(0)
    p = applyRound(
      p,
      round({ mode: 'speed', chars: 250, ms: 60000, total: 50, correct: 48 }),
    ).progress
    expect(p.speedBest).toBe(50)
    expect(p.bestWpm).toBe(0)
  })
  it('counts a streak that survives until midnight and breaks after a missed day', () => {
    let p = emptyProgress()
    for (const date of ['2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25'])
      p = applyRound(p, round(), at(date)).progress
    expect(streak(p, at('2026-11-25'))).toBe(4)
    expect(streak(p, at('2026-11-26'))).toBe(4) // not practised yet today
    expect(streak(p, at('2026-11-27'))).toBe(0)
  })
  it('unlocks each achievement once and the daily goal', () => {
    let p = { ...emptyProgress(), goal: 50 }
    let all: string[] = []
    for (let i = 0; i < 10; i++) {
      const result = applyRound(p, round({ correct: 10, total: 10 }), at('2026-11-26'))
      p = result.progress
      all = all.concat(result.unlocked)
    }
    expect(all.filter((id) => id === 'goal')).toHaveLength(1)
    expect(all).toContain('words100')
  })
  it('lists the last days with empty days filled in', () => {
    const p = applyRound(emptyProgress(), round(), at('2026-11-26')).progress
    const days = lastDays(p, 3, at('2026-11-26'))
    expect(days.map((d) => d.key)).toEqual(['2026-11-24', '2026-11-25', '2026-11-26'])
    expect(days.map((d) => d.words)).toEqual([0, 0, 5])
    expect(dayKey(at('2026-01-05'))).toBe('2026-01-05')
  })
})
