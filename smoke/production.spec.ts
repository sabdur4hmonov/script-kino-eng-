import { expect, test } from '@playwright/test'

test('production headers protect the landing page and allow a local subtitle lesson', async ({ page }) => {
  const violations: string[] = []
  page.on('console', message => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text())
  })
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(response?.headers()['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()')
  const dictionary = await page.request.get('/english-words.txt')
  expect(dictionary.ok()).toBe(true)
  expect(dictionary.headers()['cache-control']).toBe('public, max-age=31536000')
  await expect(page.locator('h1')).toBeVisible()
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles('test-media/sample.mp4')
  await expect(page.getByRole('button', { name: 'SRT / VTT qo‘shish', exact: true })).toBeEnabled()
  await page.getByLabel('SRT / VTT qo‘shish', { exact: true }).setInputFiles('test-media/sample.srt')
  await page.locator('#dictation').fill('do not forget your twenty tickets')
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click()
  await expect(page.locator('.answer-heading b')).toHaveText('100%')
  expect(violations).toEqual([])
})

test('the demo has official credits and resumes in a separate session', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Namunani sinab ko‘ring' }).click()
  await expect(page.getByRole('link', { name: 'Tears of Steel © Blender Foundation · qisqartirildi' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'CC BY 3.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/3.0/')
  const before = await page.locator('.line-count').innerText()
  await page.getByRole('button', { name: /^O‘tkazib yuborish/ }).click()
  await expect(page.locator('.line-count')).not.toHaveText(before)
  const after = await page.locator('.line-count').innerText()
  await expect(page.getByText('Shu brauzerda saqlandi', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Namunani sinab ko‘ring' }).click()
  await expect(page.locator('.line-count')).toHaveText(after)
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles('test-media/sample.mp4')
  await expect(page.getByRole('link', { name: 'CC BY 3.0' })).toHaveCount(0)
})
