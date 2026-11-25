import { expect, test } from '@playwright/test'

test('production headers protect the landing page and allow a local subtitle lesson', async ({ page }) => {
  const violations: string[] = []
  page.on('console', message => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text())
  })
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(response?.headers()['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()')
  await expect(page.locator('h1')).toBeVisible()
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles('test-media/sample.mp4')
  await expect(page.getByRole('button', { name: 'SRT / VTT qo‘shish', exact: true })).toBeEnabled()
  await page.getByLabel('SRT / VTT qo‘shish', { exact: true }).setInputFiles('test-media/sample.srt')
  await page.locator('#dictation').fill('do not forget your twenty tickets')
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click()
  await expect(page.locator('.answer-heading b')).toHaveText('100%')
  expect(violations).toEqual([])
})
