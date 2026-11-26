// Small, eagerly loaded entry points; the dialogs themselves are lazy chunks.
import { lazy, Suspense, useEffect, useState } from 'react'
import { uz as t } from '../i18n/uz'
import { PROGRESS_EVENT } from '../lib/progress'

const ProgressDialog = lazy(() => import('./ProgressDialog'))
const SpeedTest = lazy(() => import('./SpeedTest'))

type Open = '' | 'progress' | 'speed'

export function ProgressMenu({ movieWords }: { movieWords?: () => string[] }) {
  const [open, setOpen] = useState<Open>('')
  const [toast, setToast] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const onProgress = (event: Event) => {
      const unlocked = (event as CustomEvent<{ unlocked?: string[] }>).detail?.unlocked ?? []
      if (!unlocked.length) return
      void import('../i18n/uz-progress').then(({ uzProgress }) => {
        const names = unlocked.map(
          (id) => uzProgress.achievements[id as keyof typeof uzProgress.achievements]?.[0] ?? id,
        )
        setToast(`${uzProgress.achievementNew}: ${names.join(', ')}`)
        clearTimeout(timer)
        timer = setTimeout(() => setToast(''), 4500)
      })
    }
    window.addEventListener(PROGRESS_EVENT, onProgress)
    return () => {
      window.removeEventListener(PROGRESS_EVENT, onProgress)
      clearTimeout(timer)
    }
  }, [])
  return (
    <>
      <button
        type="button"
        className="button help-button progress-button"
        aria-haspopup="dialog"
        onClick={() => setOpen('progress')}
      >
        {t.myProgress}
      </button>
      {toast && (
        <p
          className="achievement-toast"
          role="status"
          // top layer: visible above open dialogs and outside the blurred header's containing block
          popover="manual"
          ref={(element) => {
            try {
              if (element && !element.matches(':popover-open')) element.showPopover()
            } catch {
              /* older browsers: shown as a normal fixed element */
            }
          }}
        >
          ★ {toast}
        </p>
      )}
      <Suspense fallback={null}>
        {open === 'progress' && (
          <ProgressDialog onClose={() => setOpen('')} onSpeedTest={() => setOpen('speed')} />
        )}
        {open === 'speed' && <SpeedTest movieWords={movieWords?.()} onClose={() => setOpen('')} />}
      </Suspense>
    </>
  )
}

export function SpeedTestButton({ movieWords }: { movieWords?: () => string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="button speed-test-button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {t.speedTest}
      </button>
      <Suspense fallback={null}>
        {open && <SpeedTest movieWords={movieWords?.()} onClose={() => setOpen(false)} />}
      </Suspense>
    </>
  )
}
