import { expect, test } from './mock-whisper'

test('keyboard viewport only scrolls covered input and honors reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByLabel('Video tanlang', { exact: true }).setInputFiles('test-media/sample.mp4')
  await expect(page.locator('.upload-subtitle')).toBeEnabled()
  await page.getByLabel('SRT / VTT qo‘shish', { exact: true }).setInputFiles('test-media/sample.srt')
  const input = page.locator('#dictation')
  await input.evaluate(element => (element as HTMLElement).focus({ preventScroll: true }))
  const hits = await input.evaluate(async (element) => {
    const viewport = window.visualViewport!
    const calls: string[] = []
    Object.defineProperty(viewport, 'height', { configurable: true, value: 250 })
    Object.defineProperty(element, 'scrollIntoView', { value: (options: ScrollIntoViewOptions) => calls.push(options.behavior ?? 'default') })
    let bottom = 200
    Object.defineProperty(element, 'getBoundingClientRect', { value: () => ({ top: 100, bottom }) })
    const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    viewport.dispatchEvent(new Event('resize'))
    await settle()
    bottom = 300
    viewport.dispatchEvent(new Event('resize'))
    await settle()
    window.dispatchEvent(new WheelEvent('wheel'))
    viewport.dispatchEvent(new Event('resize'))
    await settle()
    return calls
  })
  expect(hits).toEqual(['instant'])
})
