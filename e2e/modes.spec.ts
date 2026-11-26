import { test, expect } from './mock-whisper'
import type { Page } from '@playwright/test'
import { resolve } from 'node:path'
const media = (name: string) => resolve('test-media', name)

test.use({ permissions: ['microphone'] })

async function open(page: Page) {
  await page.goto('/')
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles(media('sample.mp4'))
  await expect(page.getByRole('button', { name: 'SRT / VTT qo‘shish', exact: true })).toBeEnabled()
  await page.getByLabel('SRT / VTT qo‘shish', { exact: true }).setInputFiles(media('sample.srt'))
  await expect(page.getByRole('group', { name: 'Mashq rejimi' })).toBeVisible()
}
const tab = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Mashq rejimi' }).getByRole('button', { name, exact: true })

test('gap fill and memory modes record results without touching dictation stats', async ({
  page,
}, info) => {
  await open(page)
  await tab(page, 'Bo‘sh joy').click()
  const blank = page.getByLabel('Tushib qolgan so‘z 1')
  await expect(blank).toBeVisible()
  await blank.pressSequentially('your', { delay: 20 })
  await blank.press('Enter')
  await expect(page.locator('.mode-score b')).toHaveText('100%')
  await page.screenshot({ path: `test-results/${info.project.name}-mode-gap.png`, fullPage: true })
  await page.getByRole('button', { name: 'Keyingi jumla', exact: true }).click()
  await expect(page.locator('.line-count')).toContainText('2 / 3')
  // dictation stats stay at zero checked attempts
  await expect(page.locator('.stats-meta b').first()).toHaveText('0')

  await tab(page, 'Xotiradan').click()
  await page.getByRole('button', { name: 'Jumlani ko‘rsatish', exact: true }).click()
  await expect(page.locator('.memory-sentence')).toHaveText('We are going home tonight.')
  const input = page.getByRole('textbox', { name: 'Xotiradan yozing' })
  await expect(input).toBeVisible({ timeout: 6000 })
  await expect(page.locator('.memory-sentence')).toHaveCount(0)
  await input.pressSequentially('we are going home tonight', { delay: 15 })
  await input.press('Enter')
  await expect(page.locator('.mode-score b')).toHaveText('100%')
  await page.screenshot({
    path: `test-results/${info.project.name}-mode-memory.png`,
    fullPage: true,
  })
  // mode is remembered for this file
  await page.reload()
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles(media('sample.mp4'))
  await expect(tab(page, 'Xotiradan')).toHaveAttribute('aria-pressed', 'true')
})

test('race mode finishes, sets a personal best and shares a card', async ({ page }, info) => {
  await open(page)
  await tab(page, 'Poyga').click()
  await page.getByRole('button', { name: 'Poygani boshlash', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Jumlani yozing' })
  await expect(input).toBeFocused({ timeout: 5000 })
  await input.pressSequentially("don't forx", { delay: 15 })
  await expect(page.locator('.race-warning')).toBeVisible()
  await input.press('Backspace')
  await input.pressSequentially('get your twenty tickets', { delay: 15 })
  await expect(page.locator('.race-place')).toBeVisible()
  await expect(page.locator('.race-best')).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-mode-race.png`, fullPage: true })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Natijani ulashish' }).click()
  expect((await download).suggestedFilename()).toBe('kinotingla-natija.png')
  // a second race shows the personal-best ghost lane
  await page.getByRole('button', { name: 'Yana poyga', exact: true }).click()
  await expect(page.locator('.race-name').filter({ hasText: 'Rekordingiz' })).toBeVisible()
})

test('word rain clears a typed word and pauses with Escape', async ({ page }, info) => {
  await open(page)
  await tab(page, 'So‘z yomg‘iri').click()
  await page.getByRole('button', { name: 'O‘yinni boshlash', exact: true }).click()
  const drop = page.locator('.rain-drop').first()
  await expect(drop).toBeVisible({ timeout: 5000 })
  const word = (await drop.textContent())!.trim()
  const input = page.getByRole('textbox', { name: 'So‘zni yozing' })
  await input.pressSequentially(word, { delay: 10 })
  await expect(page.locator('.rain-hud b').first()).not.toHaveText('0')
  await expect(input).toHaveValue('')
  await page.screenshot({ path: `test-results/${info.project.name}-mode-rain.png`, fullPage: true })
  await input.press('Escape')
  await expect(page.getByRole('button', { name: 'Davom etish', exact: true })).toBeVisible()
})

test('shadowing records a take with a fake microphone', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'fake media devices are Chromium only')
  await open(page)
  await tab(page, 'Shadowing').click()
  await expect(page.locator('.shadow-sentence')).toHaveText("Don't forget your twenty tickets.")
  await page.getByRole('button', { name: 'Yozib olish', exact: true }).click()
  await page.getByRole('button', { name: 'To‘xtatish', exact: true }).click({ delay: 1200 })
  await expect(page.locator('.shadow-take audio')).toBeVisible({ timeout: 8000 })
  await expect(page.getByRole('button', { name: 'Solishtirish', exact: true })).toBeEnabled()
  await page.screenshot({
    path: `test-results/${info.project.name}-mode-shadow.png`,
    fullPage: true,
  })
})

test('keyboard guide highlights the next race key on desktop', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the guide is hidden on touch devices')
  await open(page)
  await tab(page, 'Poyga').click()
  await page.getByLabel('Klaviatura ustozi').check()
  await page.getByRole('button', { name: 'Poygani boshlash', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Jumlani yozing' })).toBeFocused({ timeout: 5000 })
  await expect(page.locator('.kg-next')).toHaveText('d')
  await expect(page.locator('.kg-finger')).toHaveText('chap o‘rta')
})
