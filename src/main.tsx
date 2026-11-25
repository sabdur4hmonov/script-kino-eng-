import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/jetbrains-mono'
import { lazy, StrictMode, Suspense, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Landing } from './Landing'
import { uz as t } from './i18n/uz'
import './App.css'
import { PracticeBoundary } from './ErrorReporting'
import { loadAnalytics } from './lib/analytics'
import { installErrorReporting } from './lib/diagnostics'

const Studio = lazy(() => import('./App'))

function Kinotingla() {
  const [media, selectMedia] = useState<File | URL>()
  const [demoSubtitles, setDemoSubtitles] = useState<string>()
  const [demoLoading, setDemoLoading] = useState(false)
  async function openDemo() {
    setDemoLoading(true)
    try {
      const [video, captions] = await Promise.all([
        fetch('/demo/tears-of-steel.mp4'),
        fetch('/demo/tears-of-steel.en.srt'),
      ])
      if (!video.ok || !captions.ok) throw new Error('Demo unavailable')
      const [blob, subtitles] = await Promise.all([video.blob(), captions.text()])
      setDemoSubtitles(subtitles)
      selectMedia(new File([blob], 'Tears of Steel.mp4', { type: 'video/mp4' }))
    } finally { setDemoLoading(false) }
  }
  if (!media) return <Landing onSelect={selectMedia} onDemo={openDemo} demoLoading={demoLoading} />
  return (
    <Suspense fallback={<p role="status">{t.loading}</p>}>
      <Studio initialMedia={media} demoSubtitles={demoSubtitles} />
    </Suspense>
  )
}

installErrorReporting()
loadAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PracticeBoundary shell>
      <Kinotingla />
    </PracticeBoundary>
  </StrictMode>,
)
