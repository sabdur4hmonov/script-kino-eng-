import { useState } from 'react'
import { deleteSavedMovies, listSavedMovies } from './lib/storage'
import { uzStudio as t } from './i18n/uz-studio'

export default function SavedMovies({ currentKey, initiallyOpen, stopActive }: { currentKey?: string; initiallyOpen?: boolean; stopActive?: () => void }) {
  const [movies, setMovies] = useState<Awaited<ReturnType<typeof listSavedMovies>>>([])
  const [failed, setFailed] = useState(false)

  async function refresh() {
    try { setMovies(await listSavedMovies()); setFailed(false) }
    catch { setFailed(true) }
  }
  async function remove(key?: string) {
    if (!window.confirm(t.confirmDeleteMovies)) return
    const removeActive = currentKey && (key === undefined || key === currentKey)
    if (removeActive) stopActive?.()
    try {
      await deleteSavedMovies(key)
      if (removeActive) window.location.reload()
      else await refresh()
    } catch { setFailed(true) }
  }
  return (
    <details open={initiallyOpen} className="panel cue-list" onToggle={event => { if (event.currentTarget.open) void refresh() }}>
      <summary className="list-toggle">{t.savedMovies}</summary>
      <div className="cue-list-scroll">
        {failed && <p role="status">{t.storageError}</p>}
        {!failed && !movies.length && <p>{t.savedMoviesEmpty}</p>}
        {movies.length > 0 && (
          <ul>
            {movies.map(movie => (
              <li key={movie.key}>
                {movie.name ?? t.savedMovieUnknown} · {movie.size === undefined ? t.diagnosticUnknown : (movie.size / 1e6).toFixed(1) + ' ' + t.sizeMb}{' '}
                <button type="button" className="text-button" onClick={() => void remove(movie.key)}>{t.deleteMovie}</button>
              </li>
            ))}
          </ul>
        )}
        {movies.length > 0 && <button type="button" className="button small" onClick={() => void remove()}>{t.deleteAllMovies}</button>}
      </div>
    </details>
  )
}
