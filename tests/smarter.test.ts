import { expect, test } from 'vitest'
import { checkAnswer } from '../src/lib/checking'

test('accepts common informal words, fillers, international variants, and treats near names as spelling', () => {
  expect(
    checkAnswer(
      'Um, I am going to organize the color center with Rachel, okay?',
      'I’m gonna organise the colour centre with Rachell okay',
    ).accuracy,
  ).toBe(95)
  expect(
    checkAnswer('I want to go because we got to leave.', "I wanna go 'cause we gotta leave.")
      .accuracy,
  ).toBe(100)
  expect(checkAnswer('I saw Rachel yesterday.', 'I saw someone yesterday.').mistakes).not.toContain(
    'rachel',
  )
  expect(checkAnswer('I saw her. Rachel left.', 'I saw her. Rachell left.').accuracy).toBeLessThan(
    100,
  )
})
test('counts spelling as half credit and leaves unrelated substitutions unchanged', () => {
  const result = checkAnswer('the green train', 'the gren train')
  expect(result.correct).toBe(2.5)
  expect(result.spelling).toEqual(['gren'])
  expect(result.mistakes).toEqual([])
  expect(result.diff.map((word) => word.kind)).toEqual(['correct', 'spelling', 'correct'])
  expect(checkAnswer('the wonderful train', 'the wondrful train').spelling).toEqual(['wondrful'])
  expect(checkAnswer('the green train', 'the yellow train').mistakes).toEqual(['green'])
})

test('May versus day receives half credit and is excluded from missing words', () => {
  const result = checkAnswer('I saw May yesterday.', 'I saw day yesterday.')
  expect(result.accuracy).toBe(88)
  expect(result.diff.some(word => word.kind === 'spelling' && word.text === 'day')).toBe(true)
  expect(result.mistakes).toEqual([])
})

test('aligns contraction alternatives, decimal digits and inflected regional spellings', () => {
  expect(checkAnswer('She has finished and I had left.', 'She’s finished and I’d left.').accuracy).toBe(100)
  expect(checkAnswer('It costs 3.05 dollars.', 'It costs three point zero five dollars.').accuracy).toBe(100)
  expect(checkAnswer('Our neighbours live on neighbouring streets.', 'Our neighbors live on neighboring streets.').accuracy).toBe(100)
})

test('a valid English substitution is wrong rather than a spelling error', () => {
  const result = checkAnswer('I saw a cat.', 'I saw a car.', undefined, new Set(['car', 'cat']))
  expect(result.spelling).toEqual([])
  expect(result.mistakes).toEqual(['cat'])
})
