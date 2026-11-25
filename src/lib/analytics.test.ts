import { afterEach, expect, it, vi } from 'vitest'
import { loadAnalytics } from './analytics'

afterEach(() => vi.unstubAllGlobals())

it('starts one analytics frame in production and sends only its token', () => {
  let frame: { id: string; src: string; referrerPolicy: string } | undefined
  const postMessage = vi.fn()
  vi.stubGlobal('location', { origin: 'https://example.org' })
  vi.stubGlobal('document', {
    getElementById: () => frame,
    createElement: () => ({
      contentWindow: { postMessage },
      addEventListener: (_event: string, load: () => void) => load(),
    }),
    body: { append: (element: typeof frame) => { frame = element } },
  })
  loadAnalytics(false, 'example-token')
  loadAnalytics(true, '  ')
  expect(frame).toBeUndefined()
  loadAnalytics(true, 'example-token')
  loadAnalytics(true, 'another-token')
  expect(frame).toMatchObject({ src: '/analytics.html', referrerPolicy: 'no-referrer' })
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { type: 'kinotingla-analytics', token: 'example-token' }, 'https://example.org',
  )
})
