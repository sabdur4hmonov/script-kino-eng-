import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

test('verified FFmpeg plays AC3 with ready subtitles and follows native playback controls', async ({ page, context }) => {
  const directory = process.env.KINOTINGLA_FFMPEG_FIXTURES
  test.skip(!directory, 'Set KINOTINGLA_FFMPEG_FIXTURES to the directory containing the pinned core assets')
  test.setTimeout(90_000)
  await context.route('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.9/**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)!
    await route.fulfill({ body: await readFile(join(directory!, name)), headers: { 'access-control-allow-origin': '*' } })
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaCapabilities', { value: {
      decodingInfo: async () => ({ supported: false }),
    } })
    const native = window.Audio
    window.Audio = new Proxy(native, {
      construct(target, args) {
        const audio = new target(...args)
        Object.assign(window, { fallbackAudio: audio })
        return audio
      },
    })
  })
  const audio = () => page.evaluate(() => {
    const player = (window as unknown as { fallbackAudio?: HTMLAudioElement }).fallbackAudio
    return player && { paused: player.paused, rate: player.playbackRate }
  })
  await page.goto('/')
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles('test-media/sample-ac3.mkv')
  await page.getByRole('button', { name: 'Subtitrlarni olish', exact: true }).click()
  await page.getByRole('button', { name: 'Qayta tinglash', exact: true }).click()
  await expect.poll(audio, { timeout: 45_000 }).toMatchObject({ paused: false })
  const video = page.locator('video')
  await video.evaluate(element => element.pause())
  await expect.poll(audio).toMatchObject({ paused: true })
  await video.evaluate(element => { element.playbackRate = 0.75; return element.play() })
  await expect.poll(audio).toMatchObject({ paused: false, rate: 0.75 })
  await video.evaluate(element => { element.currentTime = 1.7 })
  await expect.poll(audio).toMatchObject({ paused: false })
  await expect.poll(audio).toMatchObject({ paused: true })
  await page.getByLabel('SRT / VTT qo‘shish', { exact: true }).setInputFiles('test-media/sample.srt')
  await page.getByRole('button', { name: 'Qayta tinglash', exact: true }).click()
  await expect.poll(audio).toMatchObject({ paused: false })
})
