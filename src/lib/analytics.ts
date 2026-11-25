import { CF_ANALYTICS_TOKEN } from '../config'

export function loadAnalytics(production = import.meta.env.PROD, token = CF_ANALYTICS_TOKEN) {
  if (!production || !token.trim() || document.getElementById('cloudflare-web-analytics')) return
  const frame = document.createElement('iframe')
  frame.id = 'cloudflare-web-analytics'
  frame.src = '/analytics.html'
  frame.referrerPolicy = 'no-referrer'
  frame.width = '1'
  frame.height = '1'
  frame.hidden = true
  frame.addEventListener('load', () => {
    frame.contentWindow?.postMessage({ type: 'kinotingla-analytics', token: token.trim() }, location.origin)
  }, { once: true })
  document.body.append(frame)
}
