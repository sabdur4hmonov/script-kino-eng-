import { useEffect, useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'
import { fingerFor, KEYBOARD_ROWS } from './logic'

/**
 * On-screen QWERTY with finger colours. `next` highlights the key to press (omit it when that
 * would reveal a hidden answer); pressed keys flash, red when they don't match `next`.
 */
export function KeyboardGuide({ next }: { next?: string }) {
  const [pressed, setPressed] = useState<{ key: string; wrong: boolean }>()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
      const key = event.key.toLowerCase()
      setPressed({ key, wrong: next !== undefined && key !== next.toLowerCase() })
      clearTimeout(timer)
      timer = setTimeout(() => setPressed(undefined), 220)
    }
    window.addEventListener('keydown', down)
    return () => {
      window.removeEventListener('keydown', down)
      clearTimeout(timer)
    }
  }, [next])
  const target = next?.toLowerCase()
  const finger = target !== undefined ? fingerFor(target) : -1
  const keyClass = (key: string) =>
    [
      'kg-key',
      `kg-f${fingerFor(key)}`,
      target === key ? 'kg-next' : '',
      pressed?.key === key ? (pressed.wrong ? 'kg-wrong' : 'kg-hit') : '',
      key === 'f' || key === 'j' ? 'kg-home' : '',
    ]
      .filter(Boolean)
      .join(' ')
  return (
    <div className="keyboard-guide" aria-hidden="true">
      {KEYBOARD_ROWS.map((row, i) => (
        <div className="kg-row" style={{ paddingLeft: `${i * 4}%` }} key={row}>
          {[...row].map((key) => (
            <span className={keyClass(key)} key={key}>
              {key}
            </span>
          ))}
        </div>
      ))}
      <div className="kg-row">
        <span className={keyClass(' ') + ' kg-space'}>space</span>
      </div>
      {finger >= 0 && <p className="kg-finger">{t.fingerNames[finger]}</p>}
    </div>
  )
}
