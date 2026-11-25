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
  if (!media) return <Landing onSelect={selectMedia} />
  return (
    <Suspense fallback={<p role="status">{t.loading}</p>}>
      <Studio initialMedia={media} />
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
