import { useEffect, useState } from 'react'

const preference = 'kinotingla-online-voice'
const voices = () => window.speechSynthesis?.getVoices() ?? []

export function usePronunciation() {
  const [available, setAvailable] = useState(voices)
  const [online, setPreference] = useState(() => {
    try { return localStorage.getItem(preference) === 'true' } catch { return false }
  })
  useEffect(() => {
    const refresh = () => setAvailable(voices())
    window.speechSynthesis?.addEventListener('voiceschanged', refresh)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', refresh)
  }, [])
  const english = available.filter(voice => /^en[-_](US|GB)$/i.test(voice.lang))
  const voice = english.find(voice => voice.localService === true) ?? (online ? english[0] : undefined)
  return {
    voice,
    online,
    setOnline(value: boolean) {
      setPreference(value)
      try { localStorage.setItem(preference, String(value)) } catch { /* Applies to this visit. */ }
    },
    speak(word: string) {
      if (!voice || (!online && voice.localService !== true)) return
      const utterance = new SpeechSynthesisUtterance(word.replace(/[^a-zA-Z’'-]/g, ''))
      utterance.lang = voice.lang
      utterance.voice = voice
      utterance.rate = 0.85
      speechSynthesis.cancel()
      speechSynthesis.speak(utterance)
    },
  }
}
