import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('analytics frame exposes no practice input or media URL', async ({ page, context }) => {
  const vendorFixture = process.env.KINOTINGLA_BEACON_FIXTURE
  const beacon = vendorFixture ? await readFile(vendorFixture, 'utf8') : `
    const script = document.querySelector('[data-cf-beacon]')
    fetch('https://cloudflareinsights.com/cdn-cgi/rum', {
      method: 'POST',
      body: JSON.stringify({
        token: JSON.parse(script.dataset.cfBeacon).token,
        location: location.href,
        referrer: document.referrer,
        element: document.querySelector('input,video,img')?.outerHTML,
      }),
    })
  `
  await context.route('https://static.cloudflareinsights.com/beacon.min.js', route => route.fulfill({
    contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: beacon,
  }))
  await context.route('https://cloudflareinsights.com/**', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    status: 204,
  }))
  await page.goto('/')
  await page.locator('.media-link input').fill('https://example.test/private-film.mp4?private=secret')
  await page.evaluate(() => {
    const input = document.querySelector('.media-link input')!
    input.id = 'PRIVATE-user-file-selector'
    const img = document.createElement('img')
    img.id = 'PRIVATE-user-subtitle'
    img.src = '/og-image.png?PRIVATE-user-file'
    document.body.prepend(img)
  })

  const nextPayload = () => context.waitForEvent('request', {
    predicate: request => request.url().startsWith('https://cloudflareinsights.com/') && request.method() === 'POST',
  })
  const payload = nextPayload()
  await page.evaluate(() => {
    const frame = document.createElement('iframe')
    frame.src = '/analytics.html'
    frame.hidden = true
    frame.referrerPolicy = 'no-referrer'
    frame.addEventListener('load', () => frame.contentWindow?.postMessage({
      type: 'kinotingla-analytics', token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    }, location.origin), { once: true })
    document.body.append(frame)
  })
  const isolated = page.frameLocator('iframe[src="/analytics.html"]')
  await expect(isolated.locator('script[data-cf-beacon]')).toHaveCount(1)
  await expect(isolated.locator('input, video, img, [id^=PRIVATE]')).toHaveCount(0)
  const requests = [await payload]
  if (vendorFixture) {
    const onHide = nextPayload()
    await isolated.locator('body').evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    requests.push(await onHide)
  }
  for (const request of requests) {
    expect(request.postData()).not.toMatch(/private-film|PRIVATE-user|secret/)
    expect(request.postData()).toContain('/analytics')
  }
})
