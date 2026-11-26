// Pure helpers for the practice modes. Kept free of React/DOM so they can be unit tested.
import { editDistance, normalize } from '../lib/checking'

export const FUNCTION_WORDS = new Set([
  'a',
  'an',
  'the',
  'in',
  'on',
  'at',
  'to',
  'of',
  'for',
  'with',
  'from',
  'by',
  'about',
  'into',
  'over',
  'under',
  'after',
  'before',
  'up',
  'down',
  'out',
  'off',
  'and',
  'or',
  'but',
  'so',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'am',
  'do',
  'does',
  'did',
  'have',
  'has',
  'had',
  'will',
  'would',
  'can',
  'could',
  'should',
  'must',
  'might',
  'may',
  'not',
  'than',
  'then',
  'this',
  'that',
  'these',
  'those',
  'some',
  'any',
  'it',
  'its',
  'my',
  'your',
  'his',
  'her',
  'our',
  'their',
  'me',
  'him',
  'us',
  'them',
  'there',
  'here',
  'what',
  'who',
  'when',
  'where',
])

export type Token = { raw: string; word: string; index: number }

/** Splits a sentence into display tokens; `word` is the bare lower-case word ('' for punctuation-only). */
export function tokenize(text: string): Token[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((raw, index) => ({
      raw,
      index,
      word: raw
        .replace(/[’‘]/g, "'")
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
        .toLowerCase(),
    }))
}

function isName(tokens: Token[], i: number) {
  if (i === 0) return false
  const previous = tokens[i - 1].raw
  if (/[.!?]["”')]*$/.test(previous)) return false
  return /^["“'‘(]*[A-Z][a-z]/.test(tokens[i].raw)
}

/**
 * Picks which words to hide in gap-fill mode.
 * Priority: learner's past mistakes → function words → longest content words.
 * Never picks names, numbers, doubtful words or punctuation.
 */
export function pickGapIndices(
  text: string,
  options: { count?: number; mistakes?: Record<string, number>; doubtful?: Set<string> } = {},
): number[] {
  const { count = 1, mistakes = {}, doubtful = new Set() } = options
  const tokens = tokenize(text)
  const candidates = tokens.filter(
    (token, i) =>
      /^[\p{L}][\p{L}']*$/u.test(token.word) &&
      token.word.length >= 2 &&
      !isName(tokens, i) &&
      !doubtful.has(token.word),
  )
  const score = (token: Token) =>
    (mistakes[token.word] ? 1000 + mistakes[token.word] : 0) +
    (FUNCTION_WORDS.has(token.word) ? 100 : 0) +
    token.word.length
  return [...candidates]
    .sort((a, b) => score(b) - score(a) || a.index - b.index)
    .slice(0, Math.max(1, Math.min(count, candidates.length)))
    .map((token) => token.index)
    .sort((a, b) => a - b)
}

export type GapVerdict = 'correct' | 'spelling' | 'wrong'

/** Grades one gap: exact (after normalisation) → correct; one small typo on a longer word → spelling. */
export function gradeGap(expected: string, typed: string): GapVerdict {
  const a = normalize(expected).join(' ')
  const b = normalize(typed).join(' ')
  if (!b) return 'wrong'
  if (a === b) return 'correct'
  if (a.length >= 4 && editDistance(a, b) === 1) return 'spelling'
  return 'wrong'
}

/** Seconds a sentence stays visible in memory mode. */
export function memorySeconds(text: string) {
  const words = tokenize(text).filter((token) => token.word).length
  return Math.max(2, Math.round(words * 0.5 * 10) / 10)
}

/** Text the learner must type in race mode: no punctuation except apostrophes, single spaces. */
export function raceTarget(text: string) {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Length of the correctly typed prefix (case-insensitive) and whether a wrong character follows. */
export function raceProgress(target: string, typed: string) {
  let i = 0
  while (
    i < typed.length &&
    i < target.length &&
    typed[i].toLowerCase() === target[i].toLowerCase()
  )
    i++
  return {
    correct: i,
    error: i < typed.length,
    done: i === target.length && typed.length === target.length,
  }
}

export function wpm(chars: number, ms: number) {
  return ms > 0 ? Math.round(chars / 5 / (ms / 60000)) : 0
}

/** Fraction (0–1) of the track an opponent typing at `speed` WPM has covered after `ms`. */
export function opponentPosition(speed: number, ms: number, length: number) {
  if (length <= 0) return 1
  return Math.min(1, (((speed * 5) / 60000) * ms) / length)
}

/** Finishing place among the learner and opponents (1 = first). */
export function racePlace(ms: number, length: number, speeds: number[]) {
  return 1 + speeds.filter((speed) => speed > 0 && (length * 60000) / (speed * 5) < ms).length
}

const FALLBACK_WORDS = [
  'listen',
  'answer',
  'because',
  'between',
  'children',
  'different',
  'example',
  'important',
  'language',
  'morning',
  'question',
  'remember',
  'something',
  'together',
  'weather',
  'without',
]

/** Word pool for the rain game: mistakes first (weighted by count), then frequent movie words. */
export function rainPool(texts: string[], mistakes: Record<string, number> = {}, size = 60) {
  const frequency = new Map<string, number>()
  for (const text of texts)
    for (const token of tokenize(text))
      if (/^[a-z][a-z']{2,11}$/.test(token.word) && !FUNCTION_WORDS.has(token.word))
        frequency.set(token.word, (frequency.get(token.word) ?? 0) + 1)
  const mistakeWords = Object.entries(mistakes)
    .filter(([word]) => /^[a-z][a-z']{1,15}$/.test(word))
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
  const frequent = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
  const pool = [...new Set([...mistakeWords, ...frequent])].slice(0, size)
  return pool.length >= 8 ? pool : [...new Set([...pool, ...FALLBACK_WORDS])]
}

/** Index of the falling word the typed prefix targets: the lowest (largest y) word starting with it. */
export function rainTarget(words: { text: string; y: number }[], typed: string) {
  if (!typed) return -1
  const lower = typed.toLowerCase()
  let best = -1
  words.forEach((word, i) => {
    if (word.text.startsWith(lower) && (best < 0 || word.y > words[best].y)) best = i
  })
  return best
}

/** Fall speed (fraction of the play area per second) for a level. */
export function rainSpeed(level: number) {
  return Math.min(0.06 + (level - 1) * 0.018, 0.22)
}

export function rainScore(word: string, combo: number) {
  return word.length * 10 * Math.min(1 + Math.floor(combo / 5), 4)
}

// 8-finger touch-typing map: 0–3 left pinky→index, 4–7 right index→pinky, 8 thumbs.
const FINGERS: Record<string, number> = {}
;[
  ['`1qaz', 0],
  ['2wsx', 1],
  ['3edc', 2],
  ['45rtfgvb', 3],
  ['67yuhjnm', 4],
  ['8ik,', 5],
  ['9ol.', 6],
  ["0-=p[]';/\\", 7],
  [' ', 8],
].forEach(([keys, finger]) => {
  for (const key of keys as string) FINGERS[key] = finger as number
})

export function fingerFor(key: string) {
  return FINGERS[key.toLowerCase()] ?? -1
}

export const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl;', "zxcvbnm,.'"]
