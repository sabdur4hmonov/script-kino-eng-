import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

test('landing fetches under 250 KB of JavaScript before any media selection', async ({ page }) => {
  const scripts = new Set<string>()
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.hostname === '127.0.0.1' && url.pathname.startsWith('/assets/') && url.pathname.endsWith('.js'))
      scripts.add(url.pathname)
  })
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible()
  expect(scripts.size).toBeGreaterThan(0)
  expect([...scripts].some(path => /(?:App|worker|ffmpeg|demo)-/.test(path))).toBe(false)
  const bytes = await Promise.all([...scripts].map(path => stat(join('dist', path)).then(info => info.size)))
  expect(bytes.reduce((total, size) => total + size, 0)).toBeLessThanOrEqual(250_000)
})
