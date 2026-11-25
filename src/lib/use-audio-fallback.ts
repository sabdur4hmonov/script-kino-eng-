import { useEffect, useState } from 'react'
import type { MediaScan } from '../types'
import type { fallbackAudio } from './ffmpeg-audio'

export function useAudioFallback(scan?: MediaScan) {
  const [current, setCurrent] = useState<{ scan: MediaScan; converter: ReturnType<typeof fallbackAudio> }>()
  useEffect(() => {
    const file = scan?.localFile
    if (!scan?.audio || !file || !/^(?:ac-?3|e-?ac-?3|ec-3|dts|a_ac3|a_eac3|a_dts)$/i.test(scan.audioCodec)) return
    const controller = new AbortController()
    let converter: ReturnType<typeof fallbackAudio> | undefined
    void (async () => {
      if (!scan.audioWarning && await scan.audio!.canDecode().catch(() => false)) return
      const { fallbackAudio } = await import('./ffmpeg-audio')
      if (controller.signal.aborted) return
      converter = fallbackAudio(file, controller.signal)
      setCurrent({ scan, converter })
    })()
    return () => {
      controller.abort()
      converter?.dispose()
    }
  }, [scan])
  return current?.scan === scan ? current?.converter : undefined
}
