import { test, expect } from './mock-whisper'
import { resolve } from 'node:path'

test('dictation feeds today’s progress, the first achievement and a shareable card', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByLabel('Video tanlang', { exact: true })
    .setInputFiles(resolve('test-media', 'sample.mp4'))
  await expect(page.getByRole('button', { name: 'SRT / VTT qo‘shish', exact: true })).toBeEnabled()
  await page
    .getByLabel('SRT / VTT qo‘shish', { exact: true })
    .setInputFiles(resolve('test-media', 'sample.srt'))
  const input = page.getByRole('textbox', { name: 'Eshitganingizni inglizcha yozing' })
  await input.pressSequentially('do not forget your twenty tickets', { delay: 30 })
  await input.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Yangi yutuq' })).toContainText(
    'Birinchi qadam',
  )
  await page.getByRole('button', { name: 'Natijalarim', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Natijalarim' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.pg-goal strong')).toHaveText('6')
  await expect(
    dialog.locator('.pg-badges li.on').filter({ hasText: 'Birinchi qadam' }),
  ).toHaveCount(1)
  await expect(dialog.locator('.pg-badges li.on').filter({ hasText: 'Benuqson' })).toHaveCount(1)
  await expect(dialog.locator('.pg-chart svg')).toBeVisible()
  await dialog.getByRole('button', { name: '200', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '200', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Bugungi natijani ulashish' }).click()
  expect((await download).suggestedFilename()).toBe('kinotingla-natija.png')
  await page.screenshot({ path: `test-results/progress-dialog.png`, fullPage: false })
})

test('the speed test runs from the landing page and records a best', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Tezlik testi', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Tezlik testi' })
  await dialog.getByRole('button', { name: '15s', exact: true }).click()
  const input = dialog.getByRole('textbox', { name: 'So‘zlarni yozing' })
  await expect(input).toBeFocused()
  for (let i = 0; i < 12; i++) {
    const word = (await dialog.locator('.sw.current').textContent())!.trim()
    await input.pressSequentially(word + ' ', { delay: 8 })
  }
  await expect(dialog.locator('.speed-big b')).toBeVisible({ timeout: 20_000 })
  expect(Number(await dialog.locator('.speed-big b').textContent())).toBeGreaterThan(20)
  await expect(dialog.getByText('Yangi rekord!')).toBeVisible()
  await page.screenshot({ path: `test-results/speed-test.png` })
  await dialog.getByRole('button', { name: 'Yopish', exact: true }).click()
  await page.getByRole('button', { name: 'Natijalarim', exact: true }).click()
  await expect(
    page.getByRole('dialog', { name: 'Natijalarim' }).locator('.pg-records dd').nth(1),
  ).not.toHaveText('0')
})
