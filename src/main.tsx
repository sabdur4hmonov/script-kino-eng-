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
import { CF_ANALYTICS_TOKEN } from './config'
import { installErrorReporting } from './lib/diagnostics'

const Studio = lazy(() => import('./App'))

function Kinotingla() {
  const [media, selectMedia] = useState<File | URL>()
  const [demoSubtitles, setDemoSubtitles] = useState<string>()
  const [demoLoading, setDemoLoading] = useState(false)
  async function openDemo() {
    setDemoLoading(true)
    try {
      const { loadDemo } = await import('./lib/demo')
      const demo = await loadDemo()
      setDemoSubtitles(demo.subtitles)
      selectMedia(demo.file)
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
if (import.meta.env.PROD && CF_ANALYTICS_TOKEN) {
  void import('./lib/analytics').then(({ loadAnalytics }) => loadAnalytics())
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PracticeBoundary shell>
      <Kinotingla />
    </PracticeBoundary>
  </StrictMode>,
)
