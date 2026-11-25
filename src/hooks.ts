import { useEffect } from 'react'

export function useVisualViewport() {
  useEffect(() => {
    const viewport = window.visualViewport
    let frame = 0
    let lastInteraction = -Infinity
    const rememberScroll = () => { lastInteraction = performance.now() }
    const update = () => {
      const height = viewport?.height ?? window.innerHeight
      const keyboard = viewport ? Math.max(0, window.innerHeight - height - viewport.offsetTop) : 0
      document.documentElement.style.setProperty('--viewport-height', height + 'px')
      document.documentElement.style.setProperty('--keyboard-inset', keyboard + 'px')
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const input = document.activeElement
        if (!viewport || keyboard < 120 || !(input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) ||
          performance.now() - lastInteraction < 250) return
        const box = input.getBoundingClientRect()
        if (box.bottom > viewport.offsetTop + viewport.height || box.top < viewport.offsetTop) {
          const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
          input.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' })
        }
      })
    }
    update()
    viewport?.addEventListener('resize', update)
    window.addEventListener('resize', update)
    window.addEventListener('touchmove', rememberScroll, { passive: true })
    window.addEventListener('wheel', rememberScroll, { passive: true })
    window.addEventListener('scroll', rememberScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      viewport?.removeEventListener('resize', update)
      window.removeEventListener('resize', update)
      window.removeEventListener('touchmove', rememberScroll)
      window.removeEventListener('wheel', rememberScroll)
      window.removeEventListener('scroll', rememberScroll)
    }
  }, [])
}
