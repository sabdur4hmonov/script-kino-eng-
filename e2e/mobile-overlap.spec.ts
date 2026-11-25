import { test, expect } from '@playwright/test'

for (const width of [360, 390, 430]) {
  test(`example card does not overlap the link form at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    const card = await page.locator('.example-card').boundingBox()
    const form = await page.locator('.media-link').boundingBox()
    expect(card).not.toBeNull()
    expect(form).not.toBeNull()
    expect(card!.y + card!.height).toBeLessThanOrEqual(form!.y)
  })
}
