if (window.parent !== window) {
  function start(event) {
    if (event.source !== window.parent || event.origin !== window.location.origin ||
      event.data?.type !== 'kinotingla-analytics' || typeof event.data.token !== 'string') return
    window.removeEventListener('message', start)
    const script = document.createElement('script')
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js'
    script.type = 'module'
    script.referrerPolicy = 'origin'
    script.dataset.cfBeacon = JSON.stringify({ token: event.data.token, spa: false })
    document.head.append(script)
  }
  window.addEventListener('message', start)
}
