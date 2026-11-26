import { uzModes as t } from '../i18n/uz-modes'
import { useSetting } from './hooks'
import type { ModeHost } from './types'
import GapMode from './GapMode'
import MemoryMode from './MemoryMode'
import RaceMode from './RaceMode'
import RainMode from './RainMode'
import ShadowMode from './ShadowMode'
import './modes.css'

export default function ModesPanel({ host }: { host: ModeHost }) {
  const [guide, setGuide] = useSetting<boolean>('kt-keyboard-guide', false)
  const typingMode = host.mode !== 'shadow'
  const showGuide = guide && typingMode && host.device === 'desktop'
  return (
    <div className="modes-panel" data-mode={host.mode}>
      <div className="mode-intro">
        <p>{t.modeHints[host.mode]}</p>
        {typingMode && host.device === 'desktop' && (
          <label className="mode-check" title={t.keyboardGuideHint}>
            <input
              type="checkbox"
              checked={guide}
              onChange={(event) => setGuide(event.target.checked)}
            />
            {t.keyboardGuide}
          </label>
        )}
      </div>
      {host.mode === 'gap' && <GapMode host={host} guide={showGuide} />}
      {host.mode === 'memory' && <MemoryMode host={host} guide={showGuide} />}
      {host.mode === 'race' && <RaceMode host={host} guide={showGuide} />}
      {host.mode === 'rain' && <RainMode host={host} guide={showGuide} />}
      {host.mode === 'shadow' && <ShadowMode host={host} />}
    </div>
  )
}
