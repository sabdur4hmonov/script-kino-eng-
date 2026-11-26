import { expect, it } from 'vitest'
import { configuredFeedbackUrl } from '../src/config'

it('hides empty and placeholder feedback URLs', () => {
  expect(configuredFeedbackUrl('')).toBeUndefined()
  expect(configuredFeedbackUrl('https://t.me/REPLACE_ME?start=app')).toBeUndefined()
})

it('keeps an explicitly configured Telegram link', () => {
  const url = 'https://t.me/kinotingla_feedback'
  expect(configuredFeedbackUrl(url)).toBe(url)
})
