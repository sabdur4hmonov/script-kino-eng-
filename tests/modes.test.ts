import { describe, expect, it } from 'vitest'
import {
  fingerFor,
  gradeGap,
  memorySeconds,
  opponentPosition,
  pickGapIndices,
  raceProgress,
  racePlace,
  raceTarget,
  rainPool,
  rainScore,
  rainTarget,
  tokenize,
  wpm,
} from '../src/modes/logic'

describe('gap fill', () => {
  it('prefers past mistakes, then function words, never names', () => {
    const text = 'Yesterday I told Maria about the tickets.'
    expect(pickGapIndices(text)).toEqual([4]) // "about": longest function word
    expect(pickGapIndices(text, { mistakes: { tickets: 2 } })).toEqual([6])
    const words = tokenize(text).map((token) => token.word)
    for (const i of pickGapIndices(text, { count: 3 })) expect(words[i]).not.toBe('maria')
  })
  it('returns no blank when a sentence has no usable word', () => {
    expect(pickGapIndices('♪ 42 ♪')).toEqual([])
  })
  it('skips doubtful words and caps the count at the candidates', () => {
    expect(pickGapIndices('Go home.', { count: 3, doubtful: new Set(['home']) })).toEqual([0])
  })
  it('grades exact, spelling and wrong answers', () => {
    expect(gradeGap('about', 'About')).toBe('correct')
    expect(gradeGap('twenty', '20')).toBe('correct')
    expect(gradeGap('tickets', 'tikets')).toBe('spelling')
    expect(gradeGap('at', 'in')).toBe('wrong')
    expect(gradeGap('at', '')).toBe('wrong')
  })
})

describe('memory', () => {
  it('shows half a second per word with a two second minimum', () => {
    expect(memorySeconds('Hi there.')).toBe(2)
    expect(memorySeconds('We are going home tonight with all of them.')).toBe(4.5)
  })
})

describe('race', () => {
  it('builds a target without punctuation and blocks on a wrong character', () => {
    const target = raceTarget('Don’t forget, your tickets!')
    expect(target).toBe("Don't forget your tickets")
    expect(raceProgress(target, "don't f")).toEqual({ correct: 7, error: false, done: false })
    expect(raceProgress(target, "don't x")).toEqual({ correct: 6, error: true, done: false })
    expect(raceProgress(target, target.toLowerCase()).done).toBe(true)
  })
  it('computes wpm, opponent position and place', () => {
    expect(wpm(250, 60000)).toBe(50)
    expect(opponentPosition(60, 30000, 300)).toBeCloseTo(0.5)
    expect(opponentPosition(60, 120000, 300)).toBe(1)
    // 300 chars in 60 s = 60 WPM; a 80 WPM bot finishes earlier, a 40 WPM ghost later
    expect(racePlace(60000, 300, [80, 40])).toBe(2)
    expect(racePlace(60000, 300, [0, 40])).toBe(1)
  })
})

describe('word rain', () => {
  it('puts mistakes first and falls back to a default list', () => {
    const pool = rainPool(['The weather is nice today.', 'Nice weather again!'], { tickets: 3 })
    expect(pool[0]).toBe('tickets')
    expect(pool).toContain('weather')
    expect(pool).not.toContain('the')
    expect(pool.length).toBeGreaterThanOrEqual(8)
  })
  it('targets the lowest matching word and scores combos', () => {
    const words = [
      { text: 'apple', y: 0.2 },
      { text: 'april', y: 0.6 },
      { text: 'house', y: 0.9 },
    ]
    expect(rainTarget(words, 'ap')).toBe(1)
    expect(rainTarget(words, 'x')).toBe(-1)
    expect(rainScore('house', 0)).toBe(50)
    expect(rainScore('house', 10)).toBe(150)
  })
})

describe('keyboard guide', () => {
  it('maps keys to fingers', () => {
    expect(fingerFor('a')).toBe(0)
    expect(fingerFor('F')).toBe(3)
    expect(fingerFor('j')).toBe(4)
    expect(fingerFor(';')).toBe(7)
    expect(fingerFor(' ')).toBe(8)
    expect(fingerFor('é')).toBe(-1)
  })
})
