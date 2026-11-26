import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

/** A small persisted setting (localStorage may be unavailable — then it simply isn't remembered). */
export function useSetting<T extends string | number | boolean>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      /* ignore */
    }
    return initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* ignore */
    }
  }, [key, value])
  return [value, setValue] as const
}

/**
 * Active typing time: gaps longer than 2 s count as 150 ms, like the dictation clock.
 * Paste or bulk insertion makes the attempt ineligible for WPM.
 */
export function useTypingClock() {
  const clock = useRef({ ms: 0, last: 0, eligible: true })
  const onInput = useCallback((event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const now = performance.now()
    const native = event.nativeEvent as InputEvent
    const c = clock.current
    if (
      native.inputType === 'insertFromPaste' ||
      native.inputType === 'insertReplacementText' ||
      (native.data?.length ?? 0) > 5
    )
      c.eligible = false
    c.ms += c.last && now - c.last < 2000 ? now - c.last : 150
    c.last = now
  }, [])
  const reset = useCallback(() => {
    clock.current = { ms: 0, last: 0, eligible: true }
  }, [])
  const pause = useCallback(() => {
    clock.current.last = 0
  }, [])
  return { clock, onInput, reset, pause }
}

export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
