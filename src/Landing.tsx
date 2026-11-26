import { lazy, Suspense, useRef, useState } from 'react'
import { PracticeArea } from './ErrorReporting'
import { Icon } from './Icon'
import { ThemeToggle } from './ThemeToggle'
import { ProgressMenu, SpeedTestButton } from './progress/Launchers'
import { feedbackUrl } from './config'
import { uz as t } from './i18n/uz'
import { MEDIA_EXTENSIONS, mediaLink } from './lib/media-input'

const HelpDialog = lazy(() => import('./HelpDialog'))
const SavedMovies = lazy(() => import('./SavedMovies'))

export function Landing({
  onSelect,
  onDemo,
  demoLoading,
}: {
  onSelect: (media: File | URL) => void
  onDemo: () => Promise<void>
  demoLoading: boolean
}) {
  const [help, setHelp] = useState(false)
  const [savedMoviesOpen, setSavedMoviesOpen] = useState(false)
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const helpTrigger = useRef<HTMLButtonElement>(null)
  function openHelp(button: HTMLButtonElement) {
    helpTrigger.current = button
    setHelp(true)
  }
  function selectFile(file?: File) {
    if (!file) return
    if (!MEDIA_EXTENSIONS.split(',').some((ext) => file.name.toLowerCase().endsWith(ext))) {
      setError(t.invalidVideo)
      return
    }
    onSelect(file)
  }
  const linkForm = (
    <form
      className="media-link"
      onSubmit={(event) => {
        event.preventDefault()
        const parsed = mediaLink(link)
        if (!parsed.url) {
          setError(parsed.error === 'page' ? t.platformLink : t.invalidLink)
          return
        }
        onSelect(parsed.url)
      }}
    >
      <label htmlFor="media-url">{t.mediaLink}</label>
      <div>
        <input
          id="media-url"
          type="text"
          inputMode="url"
          value={link}
          onChange={(event) => setLink(event.target.value)}
        />
        <button type="submit" className="button" disabled={!link.trim()}>
          {t.openLink}
        </button>
      </div>
    </form>
  )

  return (
    <div className="app-shell landing">
      <header className="site-header">
        <a className="brand" href="./" aria-label={t.brand + t.brandAccent}>
          <span className="brand-mark">
            <Icon name="film" size={23} />
          </span>
          <span>
            {t.brand}
            <strong>{t.brandAccent}</strong>
          </span>
          <span className="brand-subtitle">{t.tagline}</span>
        </a>
        <div className="header-actions">
          <ProgressMenu />
          <button
            className="button help-button"
            aria-haspopup="dialog"
            onClick={(event) => openHelp(event.currentTarget)}
          >
            {t.help}
          </button>
          <span className="privacy-pill">
            <Icon name="lock" size={14} />
            {t.private}
          </span>
          <ThemeToggle />
        </div>
      </header>
      <PracticeArea>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="workspace-grid">
          <section className="intro">
            <p className="eyebrow">
              <span />
              {t.eyebrow}
            </p>
            <h1>
              {t.title}
              <br />
              <em>{t.titleAccent}</em>
            </h1>
            <p className="intro-copy">{t.intro}</p>
            <button
              className="button primary hero-action"
              onClick={() => fileInput.current?.click()}
            >
              <Icon name="upload" size={18} />
              {t.chooseVideo}
              <Icon name="arrow" size={16} />
            </button>
            <button
              type="button"
              className="button"
              disabled={demoLoading}
              onClick={() => void onDemo().catch(() => setError(t.demoError))}
            >
              {demoLoading ? t.demoLoading : t.tryDemo}
            </button>
            <SpeedTestButton />
            <div className="hero-chips">
              {t.heroChips.map((chip) => (
                <span key={chip}>{chip}</span>
              ))}
            </div>
          </section>

          <div className="main-column">
            <section className="panel video-panel">
              <input
                ref={fileInput}
                hidden
                type="file"
                accept={MEDIA_EXTENSIONS}
                aria-label={t.chooseVideo}
                onChange={(event) => {
                  selectFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
              <div
                className={`video-drop ${dragging ? 'dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  selectFile(event.dataTransfer.files[0])
                }}
              >
                <span className="screen-label" aria-hidden="true">
                  {t.screenLabel}
                </span>
                <div className="empty-film" aria-hidden="true">
                  <span className="mini-play">
                    <Icon name="play" size={34} />
                  </span>
                </div>
                <h3>{t.dropVideo}</h3>
                <p>{t.videoHint}</p>
                <button className="button primary" onClick={() => fileInput.current?.click()}>
                  <Icon name="upload" size={17} />
                  {t.chooseVideo}
                </button>
                <small>{t.videoFormats}</small>
              </div>

              <div className="example-card" aria-hidden="true">
                <div className="answer-heading">
                  <span>{t.exampleResult}</span>
                  <b>67{t.percent}</b>
                </div>
                <div className="diff" lang="en">
                  <span className="diff-correct">{t.exampleWords[0]}</span>
                  <span className="diff-wrong">{t.exampleWords[1]}</span>
                  <span className="diff-missing">{t.exampleWords[2]}</span>
                </div>
              </div>

              {linkForm}
              <div className="video-foot">
                <span>
                  <Icon name="lock" size={13} />
                  {t.localNote}
                </span>
              </div>
            </section>
          </div>
          <section className="how-section" aria-labelledby="how-title">
            <p className="section-kicker">
              <span />
              {t.howKicker}
            </p>
            <h2 id="how-title">{t.howTitle}</h2>
            <div className="how-cards">
              {t.howSteps.map(([title, text], index) => (
                <article key={title}>
                  <span aria-hidden="true">0{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </section>

          <aside className="side-column">
            <section className="panel subtitle-panel">
              <div className="panel-heading">
                <h2>
                  <Icon name="caption" />
                  {t.subtitleTitle}
                </h2>
              </div>
              <p className="panel-copy">{t.readySubtitles}</p>
              <button
                className="help-link subtitle-help"
                aria-haspopup="dialog"
                onClick={(event) => openHelp(event.currentTarget)}
              >
                {t.subtitleHelp}
              </button>
            </section>
          </aside>
        </div>
        {savedMoviesOpen ? (
          <Suspense fallback={<p role="status">{t.loading}</p>}>
            <SavedMovies initiallyOpen />
          </Suspense>
        ) : (
          <button
            type="button"
            className="panel list-toggle"
            onClick={() => setSavedMoviesOpen(true)}
          >
            {t.savedMovies}
          </button>
        )}
      </PracticeArea>
      <footer>
        <span>{t.footer}</span>
        <span>{t.footerNote}</span>
        {feedbackUrl && (
          <a
            className="help-link feedback-link"
            href={feedbackUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.feedback}
          </a>
        )}
        <a className="help-link" href="/THIRD_PARTY_NOTICES.html">
          {t.licenses}
        </a>
      </footer>
      {help && (
        <Suspense fallback={null}>
          <HelpDialog
            topic="subtitles"
            onClose={() => {
              setHelp(false)
              helpTrigger.current?.focus()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
