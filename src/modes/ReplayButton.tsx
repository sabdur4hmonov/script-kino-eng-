import { uzModes as t } from '../i18n/uz-modes'
import type { ModeHost } from './types'

export function ReplayButton({ host, label }: { host: ModeHost; label?: string }) {
  return (
    <button
      type="button"
      className={`button replay mode-replay ${host.playing ? 'is-playing' : ''}`}
      onClick={() => void host.replay()}
    >
      {host.playing ? (
        <span className="equalizer" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9 5 11 7-11 7z" fill="currentColor" />
        </svg>
      )}
      <span>{host.playing ? t.clipping : (label ?? t.replay)}</span>
    </button>
  )
}
