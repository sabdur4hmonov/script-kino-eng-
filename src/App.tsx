import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { uzStudio as t } from './i18n/uz-studio'
import { uzModes } from './i18n/uz-modes'
import { lazy, Suspense } from 'react'
import type { HelpTopic } from './HelpDialog'
import { useAudioFallback } from './lib/use-audio-fallback'
import { usePronunciation } from './lib/use-pronunciation'
import { WordActions } from './WordActions'
import SavedMovies from './SavedMovies'
import { ThemeToggle } from './ThemeToggle'
import { ProgressMenu } from './progress/Launchers'
import { recordRound } from './lib/progress'
import { PracticeArea } from './ErrorReporting'
import { updateDiagnostics } from './lib/diagnostics'
import { feedbackUrl } from './config'
import type { PracticeMode, Device, MediaScan, Session } from './types'
import type { ModeHost } from './modes/types'
import { parseSubtitles, timeLabel, durationLabel, cleanText } from './lib/subtitles'
import { checkAnswer, loadSpellingVocabulary, normalize } from './lib/checking'
import { attemptResult, readyAlternative } from './lib/assessment'
import { doubtfulThreshold, sentences } from './lib/transcript'
import { fingerprint, loadSession, saveDraft, saveSession } from './lib/storage'
import { scanMedia } from './lib/media'
import { applyTranscript, useTranscription } from './lib/use-transcription'
import { defaultModel, whisperModels } from './lib/whisper-types'
import type { WhisperModel } from './lib/whisper-types'
import { MEDIA_EXTENSIONS, mediaLink, probeMedia } from './lib/media-input'
import { useVisualViewport } from './hooks'
import { Icon } from './Icon'

const freshSession = (key: string, mediaName?: string, mediaSize?: number): Session => ({
  fingerprint: key,
  mediaName,
  mediaSize,
  cues: [],
  source: '',
  offset: 0,
  index: 0,
  edits: {},
  attempts: [],
  mistakes: {},
  completed: false,
})
const initialDevice = (): Device =>
  navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop'

const HelpDialog = lazy(() => import('./HelpDialog'))
const ModesPanel = lazy(() => import('./modes/ModesPanel'))
const demoKey = 'demo:tears-of-steel:1'

export default function App({ initialMedia, demoSubtitles }: { initialMedia: File | URL; demoSubtitles?: string }) {
  const [helpTopic, setHelpTopic] = useState<HelpTopic | null>(null)
  const helpTrigger = useRef<HTMLButtonElement>(null)
  function openHelp(trigger: HTMLButtonElement, topic: HelpTopic = 'subtitles') {
    helpTrigger.current = trigger
    setHelpTopic(topic)
  }
  const [file, setFile] = useState<{ name: string; size: number }>()
  const [mediaSource, setMediaSource] = useState<File | URL>()
  const [link, setLink] = useState('')
  const [changeMediaOpen, setChangeMediaOpen] = useState(false)
  const loadAbort = useRef<AbortController | undefined>(undefined)
  const [url, setUrl] = useState('')
  const [session, setSession] = useState<Session>()
  const [scan, setScan] = useState<MediaScan>()
  const [trackId, setTrackId] = useState('')
  const [webgpu, setWebgpu] = useState(false)
  const [model, setModel] = useState<WhisperModel>(() => defaultModel(false))
  const modelChanged = useRef(false)
  useEffect(() => {
    let active = true
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
    if (gpu) void gpu.requestAdapter().then(adapter => {
      if (active && adapter) {
        setWebgpu(true)
        if (!modelChanged.current) setModel(defaultModel(true))
      }
    }).catch(() => {})
    return () => { active = false }
  }, [])
  const [includeShort, setIncludeShort] = useState(false)
  const [aiRetry, setAiRetry] = useState(0)
  const [waiting, setWaiting] = useState(false)
  const [refining, setRefining] = useState(false)
  const [jump, setJump] = useState('')
  const pendingJump = useRef<number | undefined>(undefined)
  const [busy, setBusy] = useState<'scan' | 'extract' | ''>('')
  const [extractionProgress, setExtractionProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [saved, setSaved] = useState(false)
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<ReturnType<typeof checkAnswer>>()
  const [revealed, setRevealed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState('')
  const [speed, setSpeed] = useState(1)
  const [device, setDevice] = useState<Device>(initialDevice)
  const [statsDevice, setStatsDevice] = useState<Device>(initialDevice)
  const [dragging, setDragging] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [cuePage, setCuePage] = useState(0)
  const [listOpen, setListOpen] = useState(false)
  const video = useRef<HTMLMediaElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const subtitleInput = useRef<HTMLInputElement>(null)
  const currentScan = useRef<MediaScan | undefined>(undefined)
  const generation = useRef(0)
  const abort = useRef<AbortController | undefined>(undefined)
  const clipEnd = useRef<number | undefined>(undefined)
  const fallbackPlayer = useRef<HTMLAudioElement | null>(null)
  const fallbackStart = useRef(0)
  const fallbackEnd = useRef(0)
  const audioClipUrl = useRef<string | undefined>(undefined)
  const audioClipRun = useRef<AbortController | undefined>(undefined)
  const [converting, setConverting] = useState(false)
  const clipTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const typing = useRef({ ms: 0, last: 0, device: initialDevice(), wpmEligible: true })
  const draftTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useVisualViewport()
  const pronunciation = usePronunciation()

  const cue = session?.cues[session.index]
  const cueText = cue ? (session?.edits[cue.id] ?? cue.text) : ''
  const cueWords = cue && session?.edits[cue.id] === undefined ? cue.words : undefined
  const alternative =
    cue?.model && session?.ready?.length
      ? readyAlternative(cue, session.ready, normalize)
      : undefined
  const doubtful =
    !!alternative ||
    (cueWords?.filter((word) => (word.confidence ?? 1) < doubtfulThreshold).length ?? 0) >=
      Math.max(1, Math.ceil((cueWords?.length ?? 0) / 3))
  const auto = !session?.source || session.source === t.aiSource
  const converter = useAudioFallback(scan)
  const ai = useTranscription({
    scan,
    converter,
    key: session?.fingerprint,
    enabled: auto,
    position: cue?.start,
    needsNext: waiting,
    model,
    webgpu,
    includeShort,
    retry: aiRetry,
    onCues(cues, done) {
      setSession((current) => {
        if (!current) return current
        const updated = applyTranscript(current, cues, t.aiSource, done)
        if (pendingJump.current !== undefined) {
          const index = cues.findIndex((item) => item.end >= pendingJump.current!)
          if (index >= 0) return { ...updated, index, work: undefined, completed: false }
        }
        if (waiting && updated.index + 1 < cues.length)
          return { ...updated, index: updated.index + 1, work: undefined, completed: false }
        return updated
      })
    },
  })
  useEffect(() => {
    if (pendingJump.current !== undefined && (ai.done || (cue && cue.end >= pendingJump.current)))
      pendingJump.current = undefined
    setWaiting(false)
  }, [cue?.id, ai.done])
  const stopClip = useCallback(() => {
    clearTimeout(clipTimer.current)
    clipEnd.current = undefined
    video.current?.pause()
    audioClipRun.current?.abort()
    fallbackPlayer.current?.pause()
    if (audioClipUrl.current) URL.revokeObjectURL(audioClipUrl.current)
    audioClipUrl.current = undefined
    fallbackPlayer.current = null
    setConverting(false)
    setPlaying(false)
  }, [])

  useEffect(() => {
    updateDiagnostics({
      model,
      fileType: file?.name.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase(),
      size: file?.size,
      codec: scan?.audioCodec,
    })
    return () => updateDiagnostics({})
  }, [model, file, scan?.audioCodec])
  useEffect(() => {
    document.title = t.socialTitle
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.socialDescription)
  }, [])
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [url])
  useEffect(
    () => () => {
      generation.current++
      loadAbort.current?.abort()
      abort.current?.abort()
      currentScan.current?.dispose()
      audioClipRun.current?.abort()
      fallbackPlayer.current?.pause()
      if (audioClipUrl.current) URL.revokeObjectURL(audioClipUrl.current)
      clearTimeout(clipTimer.current)
      clearTimeout(draftTimer.current)
    },
    [],
  )
  const sessionSnapshot = useRef<Session | undefined>(undefined)
  useEffect(() => {
    if (!session) return
    let active = true
    setSaved(false)
    const previous = sessionSnapshot.current
    sessionSnapshot.current = session
    const draftOnly = previous && Object.keys({ ...previous, ...session }).every(name =>
      name === 'work' || previous[name as keyof Session] === session[name as keyof Session])
    void (draftOnly ? saveDraft(session.fingerprint, session.work) : saveSession(session))
      .then(() => {
        if (active) setSaved(true)
      })
      .catch(() => {
        if (active) setStorageError(true)
      })
    return () => {
      active = false
    }
  }, [session])
  useEffect(() => {
    stopClip()
    clearTimeout(draftTimer.current)
    const work = session?.work?.cueId === cue?.id ? session?.work : undefined
    setAnswer(work?.answer ?? '')
    setResult(work?.checked ? checkAnswer(cueText, work.answer, cueWords) : undefined)
    setRevealed(work?.revealed ?? false)
    setEditing(false)
    typing.current = { ms: work?.ms ?? 0, last: 0, device: work?.device ?? initialDevice(), wpmEligible: !work || work.wpmEligible === true }
  }, [cue?.id, cue?.text, session?.fingerprint, session?.source, stopClip])

  async function pickVideo(selected?: File | URL) {
    if (!selected) return
    const readyVocabulary = loadSpellingVocabulary()
    const remote = selected instanceof URL
    if (
      !remote &&
      !MEDIA_EXTENSIONS.split(',').some((ext) => selected.name.toLowerCase().endsWith(ext))
    ) {
      setError(t.invalidVideo)
      return
    }
    const run = ++generation.current
    setChangeMediaOpen(false)
    stopClip()
    clearTimeout(draftTimer.current)
    abort.current?.abort()
    loadAbort.current?.abort()
    const controller = new AbortController()
    loadAbort.current = controller
    currentScan.current?.dispose()
    currentScan.current = undefined
    setScan(undefined)
    setWaiting(false)
    pendingJump.current = undefined
    setSession(undefined)
    setAnswer('')
    setResult(undefined)
    setRevealed(false)
    setFile(remote ? undefined : selected)
    setMediaSource(selected)
    setUrl(remote ? '' : URL.createObjectURL(selected))
    setBusy('scan')
    setError('')
    setNotice('')
    setStorageError(false)
    try {
      const demo = selected === initialMedia && demoSubtitles
      const meta = remote
        ? await probeMedia(selected, controller.signal)
        : { name: selected.name, size: selected.size, key: demo ? demoKey : await fingerprint(selected) }
      await readyVocabulary
      if (run !== generation.current) return
      let restored: Session | undefined
      try {
        restored = await loadSession(meta.key)
      } catch {
        if (run === generation.current) setStorageError(true)
      }
      if (run !== generation.current) return
      if (!remote) {
        const next = restored ?? freshSession(meta.key)
        if (demo && !restored) {
          next.source = t.demoSource
          next.cues = parseSubtitles(demo)
        }
        setSession({ ...next, mediaName: meta.name, mediaSize: meta.size })
      }
      try {
        const info = await scanMedia(selected, meta.size, controller.signal)
        if (run !== generation.current) {
          info.dispose()
          return
        }
        currentScan.current = info
        setScan(info)
        if (remote) {
          setFile(meta)
          setUrl(selected.href)
          setSession({ ...(restored ?? freshSession(meta.key)), mediaName: meta.name, mediaSize: meta.size })
        }
        if (restored?.cues.length) setNotice(t.restored)
        const preferred =
          info.tracks.find((track) => track.supported && /^(eng|en)(-|$)/i.test(track.language)) ??
          info.tracks.find((track) => track.supported)
        setTrackId(preferred?.id ?? '')
      } catch {
        if (run === generation.current) setNotice(remote ? t.rangeBlocked : t.scanError)
      }
    } catch {
      if (run === generation.current) setError(remote ? t.rangeBlocked : t.fingerprintError)
    } finally {
      if (run === generation.current) setBusy('')
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void pickVideo(initialMedia), 0)
    return () => clearTimeout(timer)
    // Initial media is supplied once, when the studio mounts.
  }, [initialMedia])

  function replaceCues(cues: Session['cues'], source: string) {
    if (session?.source === t.aiSource && session.cues.length) {
      setSession((current) => current && { ...current, ready: cues })
      return
    }
    stopClip()
    clearTimeout(draftTimer.current)
    setAnswer('')
    setResult(undefined)
    setRevealed(false)
    setEditing(false)
    typing.current = { ms: 0, last: 0, device, wpmEligible: true }
    setSession((current) => {
      if (!current) return current
      return {
        ...freshSession(current.fingerprint, current.mediaName, current.mediaSize),
        cues,
        ready: cues,
        source,
        offset: current.offset,
      }
    })
    setNotice('')
    setError('')
  }
  async function uploadSubtitles(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected || !session) return
    abort.current?.abort()
    if (selected.size > 20 * 1024 * 1024) {
      setError(t.importLimit)
      return
    }
    const run = generation.current
    try {
      if (!/\.(srt|vtt)$/i.test(selected.name)) throw new Error()
      const cues = parseSubtitles(await selected.text())
      if (run !== generation.current) return
      if (!cues.length) throw new Error()
      replaceCues(cues, selected.name)
    } catch {
      if (run === generation.current) setError(t.subtitleError)
    }
  }
  async function extract() {
    if (!scan || !trackId) return
    const controller = new AbortController()
    abort.current?.abort()
    abort.current = controller
    const run = generation.current
    setBusy('extract')
    setExtractionProgress(0)
    setError('')
    try {
      const cues = await scan.extract(trackId, controller.signal, setExtractionProgress)
      if (controller.signal.aborted || run !== generation.current) return
      if (!cues.length) throw new Error()
      const track = scan.tracks.find((item) => item.id === trackId)
      replaceCues(cues, `${track?.name ?? t.defaultTrack} · ${track?.language ?? ''}`)
    } catch {
      if (!controller.signal.aborted && run === generation.current) setError(t.extractionError)
    } finally {
      if (run === generation.current) setBusy('')
    }
  }

  const preparingFallback = useRef(false)
  const prepareFallback = useCallback(async (start: number, end: number, rate: number) => {
      if (converter) {
        const controller = new AbortController()
        audioClipRun.current = controller
        setConverting(true)
        const blob = await converter.clip(start, end, controller.signal)
        if (controller.signal.aborted) return false
        audioClipUrl.current = URL.createObjectURL(blob)
        const audio = new Audio(audioClipUrl.current)
        fallbackPlayer.current = audio
        fallbackStart.current = start
        fallbackEnd.current = end
        audio.playbackRate = rate
        setConverting(false)
      }
    return true
  }, [converter])

  const syncFallback = useCallback((resume = false) => {
    const player = video.current
    const audio = fallbackPlayer.current
    if (!player || !audio || player.seeking) return
    audio.playbackRate = player.playbackRate
    const time = Math.max(0, player.currentTime - fallbackStart.current)
    if (Number.isFinite(audio.duration) && Math.abs(audio.currentTime - time) > 0.15)
      audio.currentTime = Math.min(audio.duration, time)
    if (resume && !player.paused && audio.paused)
      void audio.play().catch(() => { if (fallbackPlayer.current === audio && !player.paused) setError(t.playError) })
  }, [])

  const replay = useCallback(async () => {
    if (!cue || !video.current || session?.completed) return
    const player = video.current
    stopClip()
    typing.current.last = 0
    const padding = cue.model ? 0.25 : 0.2
    const start = Math.max(0, cue.start + session!.offset - padding)
    const end = Math.min(
      Number.isFinite(player.duration) ? player.duration : Infinity,
      cue.end + session!.offset + padding,
    )
    if (end <= start) {
      setError(t.playError)
      return
    }
    try {
      if (!(await prepareFallback(start, end, speed))) return
      clipEnd.current = end
      player.currentTime = start
      player.playbackRate = speed
      setPlaying(true)
      await player.play()
      if (video.current === player) syncFallback(true)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      stopClip()
      setError(t.playError)
    }
  }, [cue, session, speed, stopClip, prepareFallback, syncFallback])

  function scheduleClipEnd() {
    clearTimeout(clipTimer.current)
    const player = video.current
    if (!player || clipEnd.current === undefined || player.paused || player.seeking) return
    const remaining = clipEnd.current - player.currentTime
    syncFallback()
    if (remaining <= 0) {
      stopClip()
      return
    }
    clipTimer.current = setTimeout(
      scheduleClipEnd,
      Math.min(100, (remaining / player.playbackRate) * 1000),
    )
  }
  async function onVideoPlay() {
    typing.current.last = 0
    const player = video.current
    if (player && cue && session && !session.completed) {
      setPlaying(true)
      if (clipEnd.current === undefined) {
        const padding = cue.model ? 0.25 : 0.2
        const start = Math.max(0, cue.start + session.offset - padding)
        clipEnd.current = Math.min(
          Number.isFinite(player.duration) ? player.duration : Infinity,
          cue.end + session.offset + padding,
        )
        if (player.currentTime < start || player.currentTime >= clipEnd.current)
          player.currentTime = start
      }
    }
    if (player && converter && !fallbackPlayer.current && !preparingFallback.current) {
      const start = player.currentTime
      const end = Math.min(clipEnd.current ?? Infinity, player.duration, start + 30)
      if (end > start) {
        preparingFallback.current = true
        player.pause()
        try {
          if (await prepareFallback(start, end, player.playbackRate)) {
            clipEnd.current = end
            await player.play()
          }
        } catch {
          setError(t.playError)
          stopClip()
        } finally {
          preparingFallback.current = false
        }
      }
    }
    syncFallback(true)
    scheduleClipEnd()
  }
  function advance() {
    stopClip()
    if (auto && ai.corpus && !ai.done && session && session.index >= session.cues.length - 1) {
      setWaiting(true)
      return
    }
    clearTimeout(draftTimer.current)
    typing.current.last = 0
    setSession((current) =>
      current
        ? {
            ...current,
            work: undefined,
            index: Math.min(current.index + 1, current.cues.length - 1),
            completed: current.index >= current.cues.length - 1,
          }
        : current,
    )
  }
  function check() {
    if (!cue || !session || !answer.trim() || result || revealed) return
    stopClip()
    clearTimeout(draftTimer.current)
    typing.current.last = 0
    const checked = checkAnswer(cueText, answer, cueWords)
    const at = Date.now()
    setResult(checked)
    setRevealed(true)
    const measurement = { ...typing.current }
    setStatsDevice(measurement.device)
    if (checked.accuracy !== null)
      recordRound({
        mode: 'dictation',
        correct: checked.correct,
        total: checked.total,
        chars: checked.chars,
        ms: measurement.ms,
        wpmEligible: measurement.wpmEligible,
      })
    setSession((current) => {
      if (!current) return current
      const mistakes = { ...current.mistakes }
      const spelling = { ...current.spelling }
      for (const word of checked.spelling) spelling[word] = (spelling[word] ?? 0) + 1
      checked.mistakes.forEach((word) => {
        mistakes[word] = (mistakes[word] ?? 0) + 1
      })
      return {
        ...current,
        mistakes,
        spelling,
        work: {
          cueId: cue.id,
          answer,
          ms: measurement.ms,
          wpmEligible: measurement.wpmEligible,
          device: measurement.device,
          checked: true,
          revealed: true,
          attemptAt: at,
        },
        attempts: [
          ...current.attempts,
          {
            cueId: cue.id,
            correct: checked.correct,
            total: checked.total,
            chars: measurement.wpmEligible ? checked.chars : 0,
            ms: measurement.wpmEligible ? measurement.ms : 0,
            wpmEligible: measurement.wpmEligible,
            device: measurement.device,
            at,
            mistakes: checked.mistakes,
            spelling: checked.spelling,
          },
        ],
      }
    })
  }
  function submit() {
    if (result || revealed) advance()
    else check()
  }
  function identifyDevice(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.key === 'Unidentified') {
      typing.current.device = 'phone'
      setDevice('phone')
    } else if (event.key.length === 1 && event.keyCode > 0 && !event.ctrlKey && !event.metaKey) {
      typing.current.device = 'desktop'
      setDevice('desktop')
    }
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault()
      submit()
    }
  }
  function onTyping(event: ChangeEvent<HTMLTextAreaElement>) {
    const now = performance.now(),
      clock = typing.current
    const change = event.nativeEvent as InputEvent
    const value = event.target.value
    let start = 0
    while (start < answer.length && start < value.length && answer[start] === value[start]) start++
    let end = 0
    while (end < answer.length - start && end < value.length - start &&
      answer[answer.length - 1 - end] === value[value.length - 1 - end]) end++
    if (change.inputType === 'insertFromPaste' || change.inputType === 'insertReplacementText' ||
      Math.max(change.data?.length ?? 0, value.length - start - end) > 5) clock.wpmEligible = false
    if (clock.last) clock.ms += now - clock.last < 2000 ? now - clock.last : 150
    else clock.ms += 150
    clock.last = now
    setAnswer(event.target.value)
    queueDraft(event.target.value)
  }
  function queueDraft(value: string, shown = false, immediate = false) {
    clearTimeout(draftTimer.current)
    if (!cue) return
    setSaved(false)
    const work = {
      cueId: cue.id,
      answer: value,
      ms: typing.current.ms,
      wpmEligible: typing.current.wpmEligible,
      device: typing.current.device,
      checked: !!result,
      revealed: shown || revealed,
      attemptAt: session?.work?.attemptAt,
      correction: session?.work?.correction,
    }
    const persist = () =>
      setSession((current) =>
        current && !current.completed && current.cues[current.index]?.id === work.cueId
          ? { ...current, work }
          : current,
      )
    if (immediate) persist()
    else draftTimer.current = setTimeout(persist, 300)
  }
  useEffect(() => {
    const keydown = (event: globalThis.KeyboardEvent) => {
      if (!helpTopic && event.ctrlKey && event.code === 'Space') {
        event.preventDefault()
        void replay()
      }
    }
    const pauseClock = () => {
      typing.current.last = 0
      if (document.hidden) stopClip()
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('blur', pauseClock)
    document.addEventListener('visibilitychange', pauseClock)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('blur', pauseClock)
      document.removeEventListener('visibilitychange', pauseClock)
    }
  }, [helpTopic, replay, stopClip])
  function correctCue(text: string | undefined, undo = false) {
    if (!cue || !session) return
    if (text !== undefined && !cleanText(text)) return
    const nextText = text === undefined ? cue.text : cleanText(text)
    const work = session.work
    const checked =
      work?.checked &&
      checkAnswer(nextText, work.answer, text === undefined ? cue.words : undefined)
    if (checked) setResult(checked)
    setSession((current) => {
      if (!current || current.cues[current.index]?.id !== cue.id) return current
      const edits = { ...current.edits }
      if (text === undefined) delete edits[cue.id]
      else edits[cue.id] = nextText
      const updated =
        checked && work?.attemptAt !== undefined
          ? attemptResult(current, work.attemptAt, checked)
          : current
      return {
        ...updated,
        edits,
        work: work && {
          ...work,
          correction: undo ? undefined : { previous: current.edits[cue.id] },
        },
      }
    })
  }

  async function refineCue() {
    if (!cue || !ai.decode.current || !ai.contextRef.current || !ai.client.current || !cue.model || cue.model === 'small')
      return
    const { signal } = ai.contextRef.current
    const worker = ai.client.current
    const bigger: WhisperModel = cue.model === 'tiny' ? 'base' : 'small'
    const start = Math.max(0, cue.start - 0.25)
    const end = Math.min(cue.end + 0.25, start + 30)
    setRefining(true)
    try {
      const pcm = await ai.decode.current(start, end, signal)
      const output = await worker.run(pcm, bigger, webgpu, signal, () => {})
      const refinedModel = output.model ?? bigger
      const lines = sentences({ ...output, start, end, model: refinedModel }, true)
      if (!lines.length) throw new Error('No revised sentence')
      const replacement = {
        ...cue,
        model: refinedModel,
        text: lines.map((line) => line.text).join(' '),
        words: lines.flatMap((line) => line.words ?? []),
      }
      setSession((current) => {
        if (!current || signal.aborted) return current
        const refinements = { ...current.refinements, [cue.id]: replacement }
        const work = current.work
        if (
          current.cues[current.index]?.id === cue.id &&
          work?.checked &&
          work.attemptAt !== undefined &&
          current.edits[cue.id] === undefined
        ) {
          current = attemptResult(
            current,
            work.attemptAt,
            checkAnswer(replacement.text, work.answer, replacement.words),
          )
        }
        return {
          ...current,
          refinements,
          cues: current.cues.map((item) => (item.id === cue.id ? replacement : item)),
        }
      })
    } catch {
      if (!signal.aborted) setNotice(t.refineFailed)
    } finally {
      setRefining(false)
    }
  }

  function saveEdit() {
    if (!cue) return
    const value = cleanText(editText)
    if (!value) {
      setError(t.editEmpty)
      return
    }
    clearTimeout(draftTimer.current)
    setSession((current) =>
      current
        ? { ...current, work: undefined, edits: { ...current.edits, [cue.id]: value } }
        : current,
    )
    setEditing(false)
    setResult(undefined)
    setAnswer('')
    setRevealed(false)
    typing.current.wpmEligible = true
    typing.current.ms = 0
    typing.current.last = 0
  }
  const mode: PracticeMode = session?.mode ?? 'dictation'
  function setMode(next: PracticeMode) {
    stopClip()
    setSession((current) => (current ? { ...current, mode: next } : current))
  }
  const modeCues = useMemo(
    () =>
      (session?.cues ?? []).map((item) => ({
        id: item.id,
        text: session?.edits[item.id] ?? item.text,
        start: item.start + (session?.offset ?? 0),
        end: item.end + (session?.offset ?? 0),
        doubtful: new Set(
          (item.words ?? [])
            .filter((word) => word.confidence !== undefined && word.confidence < doubtfulThreshold)
            .flatMap((word) => normalize(word.text)),
        ),
      })),
    [session?.cues, session?.edits, session?.offset],
  )
  const modeHost: ModeHost | undefined =
    session && mode !== 'dictation'
      ? {
          mode,
          cues: modeCues,
          index: session.index,
          completed: session.completed,
          mistakes: session.mistakes,
          best: session.best ?? {},
          device,
          playing,
          replay,
          stopClip,
          advance,
          pronunciation,
          onResult: (outcome) => {
            recordRound({ ...outcome, mode })
            setSession((current) => {
              if (!current) return current
              const mistakes = { ...current.mistakes }
              const spelling = { ...current.spelling }
              for (const word of outcome.mistakes) mistakes[word] = (mistakes[word] ?? 0) + 1
              for (const word of outcome.spelling ?? []) spelling[word] = (spelling[word] ?? 0) + 1
              return {
                ...current,
                mistakes,
                spelling,
                attempts: [
                  ...current.attempts,
                  {
                    cueId: outcome.cueId,
                    correct: outcome.correct,
                    total: outcome.total,
                    chars: outcome.wpmEligible ? outcome.chars : 0,
                    ms: outcome.wpmEligible ? outcome.ms : 0,
                    wpmEligible: outcome.wpmEligible,
                    device,
                    at: Date.now(),
                    mistakes: outcome.mistakes,
                    spelling: outcome.spelling,
                    mode,
                  },
                ],
              }
            })
          },
          onBest: (key, value) =>
            setSession((current) =>
              current ? { ...current, best: { ...current.best, [key]: value } } : current,
            ),
        }
      : undefined
  // Dictation statistics stay comparable: game rounds are kept but not mixed into them.
  const attempts =
    session?.attempts.filter(
      (item) => item.device === statsDevice && (!item.mode || item.mode === 'dictation'),
    ) ?? []
  const totals = attempts.reduce(
    (sum, item) => ({
      correct: sum.correct + item.correct,
      total: sum.total + item.total,
      chars: sum.chars + item.chars,
      ms: sum.ms + item.ms,
    }),
    { correct: 0, total: 0, chars: 0, ms: 0 },
  )
  const accuracy = totals.total ? Math.round((totals.correct / totals.total) * 100) : 0
  const wpm = totals.ms > 0 ? Math.round(totals.chars / 5 / (totals.ms / 60000)) : 0
  const progress = session?.cues.length
    ? Math.round(
        ((session.completed ? session.cues.length : session.index) / session.cues.length) * 100,
      )
    : 0
  const mistakes = Object.entries(session?.mistakes ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
  const answerVisible = revealed && !playing

  const Playback =
    (scan?.audioOnly ?? !!file?.name.match(/\.(mp3|m4a|wav|ogg)$/i)) ? 'audio' : 'video'
  const needsSubtitles = !session?.cues.length && (!auto || !scan?.audio || ai.failed || ai.done)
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
        void pickVideo(parsed.url)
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
        <button type="submit" className="button" disabled={!link.trim() || busy === 'scan'}>
          {t.openLink}
        </button>
      </div>
    </form>
  )
  return (
    <div className={`app-shell ${file ? 'studio' : 'landing'}${cue ? ' has-cues' : ''}`}>
      <header className="site-header">
        <a className="brand" href="./" aria-label={`${t.brand}${t.brandAccent}`}>
          <span className="brand-mark">
            <Icon name="film" size={23} />
          </span>
          <span>
            {t.brand}
            <strong>{t.brandAccent}</strong>
          </span>
          <span className="brand-subtitle">{t.tagline}</span>
        </a>
        {file && (
          <div className="file-chip">
            <Icon name="film" size={14} />
            <span title={file.name}>{file.name}</span>
            <small>
              {(file.size / (file.size >= 1e9 ? 1e9 : 1e6)).toFixed(1)}{' '}
              {file.size >= 1e9 ? t.sizeGb : t.sizeMb}
            </small>
            <button
              type="button"
              className="text-button"
              aria-expanded={changeMediaOpen}
              aria-controls={changeMediaOpen ? 'change-media' : undefined}
              onClick={() => setChangeMediaOpen(open => !open)}
            >
              {t.changeVideo}
            </button>
          </div>
        )}
        <div className="header-actions">
          <ProgressMenu
            movieWords={() =>
              (session?.cues ?? []).flatMap((item) =>
                (session?.edits[item.id] ?? item.text).toLowerCase().match(/[a-z][a-z']+/g) ?? [],
              )
            }
          />
          <button
            type="button"
            className="button help-button"
            aria-haspopup="dialog"
            onClick={(event) => openHelp(event.currentTarget)}
          >
            {t.help}
          </button>
          {!file && (
            <span className="privacy-pill">
              <Icon name="lock" size={14} />
              {t.private}
            </span>
          )}
          <ThemeToggle />
        </div>
      </header>
      <PracticeArea>
        {session?.fingerprint === demoKey && (
          <p className="notice">
            <a className="help-link" href="https://mango.blender.org/download/" target="_blank" rel="noopener noreferrer">{t.demoCredit}</a>
            {' · '}<a className="help-link" href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">{t.demoLicense}</a>
          </p>
        )}
        <nav className="steps" aria-label={t.progress}>
          {[t.stepVideo, t.stepSubtitles, t.stepPractice].map((label, i) => (
            <span
              className={(i === 0 ? !!file : i === 1 ? !!cue : !!result) ? 'step done' : 'step'}
              key={label}
            >
              <b>
                {(i === 0 && file) || (i === 1 && cue) ? (
                  <Icon name="check" size={14} />
                ) : (
                  `0${i + 1}`
                )}
              </b>
              {label}
              {i < 2 && <span className="step-line" />}
            </span>
          ))}
        </nav>
        {error && (
          <div className="notice error" role="alert">
            {error}
            {converter && error === t.playError && (
              <button type="button" className="text-button" onClick={() => {
                setError('')
                if (cue) void replay()
                else void video.current?.play().catch(() => setError(t.playError))
              }}>{t.aiRetry}</button>
            )}
            <button onClick={() => setError('')} aria-label={t.close}>
              ×
            </button>
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
            <button onClick={() => setNotice('')} aria-label={t.close}>
              ×
            </button>
          </div>
        )}
        {storageError && (
          <div className="notice error" role="alert">
            {t.storageError}
          </div>
        )}
        {scan?.audioWarning && (
          <div className="notice warning" role="alert">
            <Icon name="headphones" />
            {scan.audioCodec ? `${scan.audioCodec.toUpperCase()}: ` : ''}
            {scan.audioCodec ? (
              <div>
                {t.audioWarning}{' '}
                <button
                  type="button"
                  className="help-link"
                  aria-haspopup="dialog"
                  onClick={(event) => openHelp(event.currentTarget, 'audio')}
                >
                  {t.audioHelp}
                </button>
              </div>
            ) : (
              t.noAudio
            )}
          </div>
        )}
        <div className="workspace-grid">
          {!file && (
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
              <div className="hero-chips">
                {t.heroChips.map((chip) => (
                  <span key={chip}>{chip}</span>
                ))}
              </div>
            </section>
          )}
          <div className="main-column">
            <section className="panel video-panel">
              <div className="panel-heading">
                <h2>
                  <Icon name="film" />
                  {t.workspace}
                </h2>
              </div>
              <input
                ref={fileInput}
                hidden
                type="file"
                accept={MEDIA_EXTENSIONS}
                aria-label={t.chooseVideo}
                onChange={(event) => {
                  void pickVideo(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
              {file && changeMediaOpen && (
                <div className="change-media" id="change-media">
                  <button type="button" className="button" onClick={() => fileInput.current?.click()}>
                    {t.chooseVideo}
                  </button>
                  {linkForm}
                </div>
              )}
              {url ? (
                <div
                  className={`video-wrap ${Playback === 'audio' ? 'audio-wrap' : ''}${playing ? ' is-playing' : ''}`}
                >
                  <Playback
                    ref={(element) => {
                      video.current = element
                    }}
                    crossOrigin={mediaSource instanceof URL ? 'anonymous' : undefined}
                    muted={!!converter}
                    src={url}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={Playback === 'audio' ? t.audioLabel : t.videoLabel}
                    onError={() => setError(t.playbackError)}
                    onLoadedMetadata={() => {
                      if (video.current)
                        for (const track of video.current.textTracks) track.mode = 'disabled'
                    }}
                    onPlay={() => void onVideoPlay()}
                    onPlaying={scheduleClipEnd}
                    onSeeking={() => fallbackPlayer.current?.pause()}
                    onSeeked={() => {
                      const player = video.current
                      if (player && fallbackPlayer.current &&
                        (player.currentTime < fallbackStart.current - 0.05 || player.currentTime >= fallbackEnd.current)) {
                        const playingBeforeSeek = !player.paused
                        if (audioClipUrl.current) URL.revokeObjectURL(audioClipUrl.current)
                        audioClipUrl.current = undefined
                        fallbackPlayer.current = null
                        if (playingBeforeSeek) void onVideoPlay()
                      } else syncFallback(true)
                      scheduleClipEnd()
                    }}
                    onRateChange={() => { syncFallback(); scheduleClipEnd() }}
                    onPause={() => {
                      clearTimeout(clipTimer.current)
                      fallbackPlayer.current?.pause()
                      setPlaying(false)
                    }}
                    onTimeUpdate={scheduleClipEnd}
                    onEnded={stopClip}
                  />
                  {playing && <span className="playing-badge">{t.clipping}</span>}
                </div>
              ) : (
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
                    void pickVideo(event.dataTransfer.files[0])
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
              )}
              {!file && (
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
              )}
              {!file && linkForm}
              <div className="video-foot">
                <span>
                  <Icon name="lock" size={13} />
                  {file ? file.name : t.localNote}
                </span>
                {file && (
                  <small>
                    {(file.size / (file.size >= 1e9 ? 1e9 : 1e6)).toFixed(1)}{' '}
                    {file.size >= 1e9 ? t.sizeGb : t.sizeMb}
                  </small>
                )}
              </div>
            </section>
            <section className="panel practice-panel">
              {cue && (
                <div className="deck-progress" aria-hidden="true">
                  <span style={{ width: progress + '%' }} />
                </div>
              )}
              <div className="panel-heading">
                <h2>
                  <Icon name="headphones" />
                  {t.practiceTitle}
                </h2>
                {cue && mode !== 'rain' && (
                  <span className="line-count">
                    {t.line} {session!.index + 1} {t.of} {session!.cues.length}
                  </span>
                )}
              </div>
              {!!session?.cues.length && (
                <div className="mode-tabs" role="group" aria-label={uzModes.modesLabel}>
                  {(['dictation', 'gap', 'memory', 'race', 'rain', 'shadow'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={mode === value}
                      onClick={() => setMode(value)}
                    >
                      {uzModes.modeNames[value]}
                    </button>
                  ))}
                </div>
              )}
              {cue && modeHost && (!session!.completed || mode === 'rain') ? (
                <Suspense fallback={<p className="mode-loading">{uzModes.modeLoading}</p>}>
                  <ModesPanel host={modeHost} />
                </Suspense>
              ) : !cue ? (
                <div className="empty-practice">
                  <span className="empty-lines">
                    <i />
                    <i />
                    <i />
                  </span>
                  <h3>{t.emptyPractice}</h3>
                  <p>{t.emptyPracticeHint}</p>
                </div>
              ) : session!.completed ? (
                <div className="finished">
                  <span>✦</span>
                  <h3>{t.finished}</h3>
                  <p>{t.finishedHint}</p>
                  <button
                    className="button primary"
                    onClick={() => {
                      setSession((current) =>
                        current
                          ? { ...current, index: 0, work: undefined, completed: false }
                          : current,
                      )
                      typing.current = { ms: 0, last: 0, device, wpmEligible: true }
                      setResult(undefined)
                      setAnswer('')
                      setRevealed(false)
                    }}
                  >
                    {t.restart}
                    <Icon name="replay" size={17} />
                  </button>
                  {feedbackUrl && <a
                    className="help-link feedback-link"
                    href={feedbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.feedback}
                  </a>}
                </div>
              ) : (
                <>
                  <div className="clip-controls">
                    <button
                      className={`button replay ${playing ? 'is-playing' : ''}`}
                      aria-label={playing ? t.clipping : t.replay}
                      disabled={converting}
                      onClick={() => void replay()}
                    >
                      {playing ? (
                        <span className="equalizer" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        <Icon name="replay" size={22} />
                      )}
                    </button>
                    <span className="replay-info">
                      <strong aria-hidden="true">
                        {converting ? t.audioConverting : playing ? t.clipping : t.replay}
                      </strong>
                      <span className="clip-time">
                        {timeLabel(cue.start + session!.offset)} —{' '}
                        {timeLabel(cue.end + session!.offset)}
                      </span>
                    </span>
                    <div className="speed" aria-label={t.speed}>
                      {[0.75, 1].map((value) => (
                        <button
                          key={value}
                          aria-pressed={speed === value}
                          className={speed === value ? 'selected' : ''}
                          onClick={() => {
                            setSpeed(value)
                            if (video.current) video.current.playbackRate = value
                            if (fallbackPlayer.current) fallbackPlayer.current.playbackRate = value
                          }}
                        >
                          {value === 1 ? t.speedNormal : t.speedSlow}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="input-label" htmlFor="dictation">
                    {t.inputLabel}
                    <span>{device === 'phone' ? t.phone : t.desktop}</span>
                  </label>
                  <textarea
                    ref={input}
                    id="dictation"
                    lang="en"
                    className="dictation-input"
                    placeholder={t.inputPlaceholder}
                    value={answer}
                    readOnly={!!result || revealed}
                    onChange={onTyping}
                    onKeyDown={identifyDevice}
                    onCompositionStart={() => {
                      typing.current.device = 'phone'
                      setDevice('phone')
                    }}
                    onBlur={() => {
                      typing.current.last = 0
                      queueDraft(answer, revealed, true)
                    }}
                    onPaste={() => {
                      typing.current.wpmEligible = false
                      typing.current.last = 0
                    }}
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    autoComplete="off"
                    rows={3}
                    maxLength={2500}
                  />
                  <div className="practice-actions">
                    <button
                      className="button primary"
                      onClick={submit}
                      disabled={!answer.trim() && !revealed && !result}
                    >
                      {result || revealed ? t.next : t.check}
                      <Icon name={result || revealed ? 'arrow' : 'check'} size={17} />
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        stopClip()
                        setRevealed(true)
                        typing.current.last = 0
                        queueDraft(answer, true, true)
                        input.current?.focus()
                      }}
                    >
                      {t.showAnswer}
                    </button>
                    <button className="text-button skip" onClick={advance}>
                      {t.skip} ↗
                    </button>
                  </div>
                  <p className="hotkeys">
                    <span>
                      <kbd>{t.keyCtrl}</kbd> + <kbd>{t.keySpace}</kbd> {t.hotkeyReplay}
                    </span>
                    <span>
                      <kbd>{t.keyEnter}</kbd> {t.hotkeyCheck}
                    </span>
                  </p>
                  {doubtful && (
                    <div className="doubtful-controls">
                      <span className="doubtful-badge">{t.doubtfulSubtitle}</span>
                      {cue.model && cue.model !== 'small' && (
                        <button
                          className="text-button"
                          disabled={refining}
                          onClick={() => void refineCue()}
                        >
                          {refining ? t.refining : t.refineSubtitle}
                        </button>
                      )}
                    </div>
                  )}
                  <p className="sr-only" role="status">
                    {result?.accuracy != null ? t.accuracy + ' ' + result.accuracy + t.percent : ''}
                  </p>
                  {answerVisible && (
                    <div className="answer-panel">
                      <div className="answer-heading">
                        <span>{t.answer}</span>
                        {result?.accuracy != null && (
                          <b
                            aria-hidden="true"
                            data-score={
                              result.accuracy >= 90
                                ? 'good'
                                : result.accuracy >= 60
                                  ? 'fair'
                                  : 'bad'
                            }
                          >
                            {result.accuracy}
                            {t.percent}
                          </b>
                        )}
                      </div>
                      {result && result.accuracy === null && <p>{t.ungraded}</p>}
                      <p className="answer-words" lang="en">
                        {cueText.split(/\s+/).map((word, i) => (
                          <WordActions
                            key={i}
                            word={word}
                            pronunciation={pronunciation}
                            doubtful={(cueWords?.[i]?.confidence ?? 1) < doubtfulThreshold}
                          />
                        ))}
                      </p>
                      <small>{t.speakHint}</small>
                      {alternative && (
                        <div className="doubtful-controls">
                          <p>{t.compareSubtitles}</p>
                          <p lang="en">{cue.text}</p>
                          <p lang="en">{alternative}</p>
                          <button className="text-button" onClick={() => correctCue(alternative)}>
                            {t.useReadyLine}
                          </button>
                          <button
                            className="text-button"
                            onClick={() => correctCue(undefined, true)}
                          >
                            {t.useAiLine}
                          </button>
                        </div>
                      )}
                      {result && session?.work?.attemptAt !== undefined && (
                        <div className="doubtful-controls">
                          {session.work.correction ? (
                            <button
                              className="text-button"
                              onClick={() => correctCue(session.work?.correction?.previous, true)}
                            >
                              {t.undoCorrection}
                            </button>
                          ) : (
                            <button className="text-button" onClick={() => correctCue(answer)}>
                              {t.acceptAnswer}
                            </button>
                          )}
                        </div>
                      )}
                      {result && (
                        <>
                          <div className="diff" lang="en">
                            {result.diff.map((word, i) => (
                              <span className={`diff-${word.kind}`} key={i}>
                                <span className="sr-only">{t[word.kind]}{": "}</span>{word.text}
                              </span>
                            ))}
                          </div>
                          <div className="diff-legend">
                            <span className="correct-dot">{t.correct}</span>
                            <span className="wrong-dot">{t.wrong}</span>
                            <span className="missing-dot">{t.missing}</span>
                            {!!result.spelling.length && <span>{t.spelling}</span>}
                            {result.diff.some((word) => word.kind === 'disputed') && (
                              <span>{t.disputed}</span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <div className="practice-bottom">
                    <span>{t.numbered}</span>
                    <button
                      className="text-button"
                      onClick={() => {
                        stopClip()
                        setEditText(cueText)
                        setEditing(true)
                      }}
                    >
                      <Icon name="edit" size={13} />
                      {t.edit}
                    </button>
                  </div>
                  {editing && (
                    <div className="edit-box">
                      <label htmlFor="edit-cue">{t.editTitle}</label>
                      <textarea
                        id="edit-cue"
                        value={editText}
                        onChange={(event) => setEditText(event.target.value)}
                        rows={3}
                        maxLength={2500}
                      />
                      <div>
                        <button className="button primary small" onClick={saveEdit}>
                          {t.saveEdit}
                        </button>
                        <button className="text-button" onClick={() => setEditing(false)}>
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
          {!file && (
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
          )}
          <aside className="side-column">
            <section className="panel subtitle-panel">
              <div className="panel-heading">
                <h2>
                  <Icon name="caption" />
                  {t.subtitleTitle}
                </h2>
                <span className="section-number">02</span>
              </div>
              <p className="panel-copy">{t.readySubtitles}</p>
              <button
                type="button"
                className="help-link subtitle-help"
                aria-haspopup="dialog"
                onClick={(event) => openHelp(event.currentTarget)}
              >
                {t.subtitleHelp}
              </button>
              <input
                ref={subtitleInput}
                hidden
                type="file"
                accept=".srt,.vtt"
                aria-label={t.uploadSubtitles}
                onChange={(event) => void uploadSubtitles(event)}
              />
              <button
                className="button upload-subtitle"
                disabled={!session || busy === 'extract'}
                onClick={() => subtitleInput.current?.click()}
              >
                <Icon name="upload" size={17} />
                {t.uploadSubtitles}
              </button>
              {file && !auto && scan?.audio && (
                <button
                  className="text-button"
                  onClick={() =>
                    setSession(
                      (current) =>
                        current && {
                          ...current,
                          source: t.aiSource,
                          cues: [],
                          index: 0,
                          completed: false,
                          work: undefined,
                        },
                    )
                  }
                >
                  {t.useAuto}
                </button>
              )}
              {file && auto && scan?.audio && (
                <div className="ai-status">
                  <strong>{t.aiSource}</strong>
                  {ai.usedWasm && <span role="status">{t.aiWasmFallback}</span>}
                  {converter && <span>{t.audioFallback}</span>}
                  {ai.corpus && (
                    <span>
                      {durationLabel(ai.seconds)} / {durationLabel(ai.corpus.duration)}{' '}
                      {t.aiProgress}
                    </span>
                  )}
                  {ai.busy && (
                    <span>
                      {ai.bytes
                        ? t.aiLoading + ' ' + (ai.bytes / 1e6).toFixed(1) + ' ' + t.aiModelUnit
                        : t.aiPreparing}
                    </span>
                  )}
                  {waiting && <span>{t.aiWaiting}</span>}
                  {ai.done && !session?.cues.length && <span>{t.aiEmpty}</span>}
                  {ai.failed && (
                    <>
                      <span>
                        {scan.audioWarning && mediaSource instanceof URL
                          ? t.aiRemoteFallback
                          : t.aiFailed}
                      </span>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setAiRetry((value) => value + 1)}
                      >
                        {t.aiRetry}
                      </button>
                    </>
                  )}
                  {ai.storageFailed && <span>{t.storageError}</span>}
                  {!!session?.ready?.length && (
                    <button
                      className="text-button"
                      onClick={() => {
                        setSession((current) =>
                          current?.ready?.length
                            ? {
                                ...current,
                                source: t.readySubtitles,
                                cues: current.ready,
                                index: 0,
                                completed: false,
                                work: undefined,
                              }
                            : current,
                        )
                      }}
                    >
                      {t.useReadySource}
                    </button>
                  )}
                  <details>
                    <summary>{t.aiSettings}</summary>
                    <label>
                      {t.aiModel}
                      <select
                        value={model}
                        onChange={(event) => { modelChanged.current = true; setModel(event.target.value as WhisperModel) }}
                      >
                        {whisperModels.map((value) => (
                          <option key={value} value={value}>
                            {t.aiModelNames[value]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={includeShort}
                        onChange={(event) => setIncludeShort(event.target.checked)}
                      />{' '}
                      {t.aiShort}
                    </label>
                  </details>
                </div>
              )}
              {busy && (
                <div className="loading" role="status">
                  <i />
                  {busy === 'scan' ? t.scanning : `${t.extracting} ${extractionProgress}%`}
                  {busy === 'extract' && (
                    <button className="text-button" onClick={() => abort.current?.abort()}>
                      {t.cancel}
                    </button>
                  )}
                </div>
              )}
              {scan && (scan.tracks.length > 0 || needsSubtitles) && (
                <div className="embedded-tracks">
                  {scan.tracks.length ? (
                    <>
                      <label htmlFor="tracks">{t.trackLabel}</label>
                      <select
                        id="tracks"
                        value={trackId}
                        onChange={(event) => setTrackId(event.target.value)}
                        disabled={busy === 'extract'}
                      >
                        <option value="">{t.trackPlaceholder}</option>
                        {scan.tracks.map((track) => (
                          <option key={track.id} value={track.id} disabled={!track.supported}>
                            {track.name || t.defaultTrack} · {track.language || t.unknownLanguage} (
                            {track.codec}){!track.supported ? ` · ${t.unsupportedTrack}` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        className="button outline small"
                        onClick={() => void extract()}
                        disabled={!trackId || !!busy}
                      >
                        {t.extract}
                      </button>
                    </>
                  ) : (
                    <p>{t.noTracks}</p>
                  )}
                </div>
              )}
              {session?.cues.length ? (
                <div className="subtitle-status">
                  <span className="status-check">
                    <Icon name="check" size={13} />
                  </span>
                  <div>
                    <strong>{session.source}</strong>
                    <small>
                      {session.cues.length} {t.loadedLines}
                    </small>
                  </div>
                </div>
              ) : (
                <small className="muted-note">{file ? t.formatNote : t.chooseFirst}</small>
              )}
              {!!session?.cues.length && (
                <>
                  <div className="sync-heading">
                    <span>{t.sync}</span>
                    <b>
                      {session.offset > 0 ? '+' : ''}
                      {session.offset.toFixed(1)} {t.seconds}
                    </b>
                  </div>
                  <div className="sync-buttons">
                    {[-0.5, -0.1, 0.1, 0.5].map((shift) => (
                      <button
                        aria-label={`${shift < 0 ? t.shiftEarlier : t.shiftLater} ${Math.abs(shift)} ${t.seconds}`}
                        key={shift}
                        onClick={() => {
                          stopClip()
                          setSession((current) =>
                            current
                              ? {
                                  ...current,
                                  offset: Math.round((current.offset + shift) * 10) / 10,
                                }
                              : current,
                          )
                        }}
                      >
                        {shift > 0 ? '+' : '−'}
                        {Math.abs(shift).toFixed(1)}
                      </button>
                    ))}
                  </div>
                  <div className="sync-foot">
                    <small>{t.syncHint}</small>
                    <button
                      className="text-button"
                      onClick={() => {
                        stopClip()
                        setSession((current) => (current ? { ...current, offset: 0 } : current))
                      }}
                    >
                      {t.reset}
                    </button>
                  </div>
                </>
              )}
            </section>
            <section className="panel stats-panel">
              <div className="panel-heading">
                <h2>
                  <Icon name="spark" />
                  {t.stats}
                </h2>
              </div>
              <p className="panel-copy">{t.statsHint}</p>
              <div className="device-tabs" aria-label={t.device}>
                {(['desktop', 'phone'] as const).map((value) => (
                  <button
                    key={value}
                    aria-pressed={statsDevice === value}
                    className={statsDevice === value ? 'selected' : ''}
                    onClick={() => setStatsDevice(value)}
                  >
                    {value === 'phone' ? t.phone : t.desktop}
                  </button>
                ))}
              </div>
              <div className="stats-numbers">
                <div>
                  <div className="accuracy-ring">
                    <svg viewBox="0 0 64 64" aria-hidden="true">
                      <circle cx="32" cy="32" r="28" />
                      <circle
                        className="ring-value"
                        cx="32"
                        cy="32"
                        r="28"
                        pathLength="100"
                        strokeDasharray={accuracy + ' 100'}
                      />
                    </svg>
                    <strong>
                      {accuracy}
                      <small>{t.percent}</small>
                    </strong>
                  </div>
                  <span>{t.accuracy}</span>
                </div>
                <div>
                  <strong>{wpm}</strong>
                  <span>{t.wpm}</span>
                </div>
              </div>
              <div className="stats-meta">
                <span>
                  {t.checked}
                  <b>{attempts.length}</b>
                </span>
                <span>
                  {t.typingTime}
                  <b>{timeLabel(totals.ms / 1000)}</b>
                </span>
              </div>
              <div className="progress-heading">
                <span>{t.progress}</span>
                <b>
                  {progress}
                  {t.percent}
                </b>
              </div>
              <progress value={progress} max="100" aria-label={t.progress} />
              <div className="save-status">
                <span className={saved && !storageError ? 'status-dot' : 'status-dot inactive'} />
                {storageError ? t.private : !session ? t.ready : saved ? t.saved : t.saving}
              </div>
            </section>
            <section className="mistakes-panel">
              <h2>
                {t.mistakes}
                <span>{mistakes.length.toString().padStart(2, '0')}</span>
              </h2>
              {mistakes.length ? (
                <div className="mistake-words" lang="en">
                  {mistakes.map(([word, count]) => (
                    <WordActions key={word} word={word} count={count} pronunciation={pronunciation} />
                  ))}
                </div>
              ) : (
                <p>{t.mistakesEmpty}</p>
              )}
            </section>
            {!!Object.keys(session?.spelling ?? {}).length && (
              <section className="mistakes-panel spelling-panel">
                <h2>{t.spellingMistakes}</h2>
                <div className="mistake-words" lang="en">
                  {Object.entries(session!.spelling!)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 30)
                    .map(([word, count]) => (
                      <WordActions key={word} word={word} count={count} pronunciation={pronunciation} />
                    ))}
                </div>
              </section>
            )}
          </aside>
        </div>
        {session && (!!session.cues.length || !!(auto && ai.corpus)) && (
          <section className="panel cue-list">
            <button
              className="list-toggle"
              onClick={() => { if (!listOpen) setCuePage(Math.floor(session.index / 50)); setListOpen(!listOpen) }}
              aria-expanded={listOpen}
            >
              {t.subtitleList}
              <span>{listOpen ? '−' : '+'}</span>
            </button>
            {listOpen && (
              <div className="cue-list-scroll">
                {auto && ai.corpus && (
                  <form
                    className="ai-jump"
                    onSubmit={(event) => {
                      event.preventDefault()
                      const seconds = Math.max(0, Math.min(Number(jump), ai.corpus!.duration - 1))
                      const window = ai.corpus!.windows.find(
                        (part) => part.start <= seconds && part.end > seconds,
                      )
                      const index = window
                        ? (session?.cues ?? []).findIndex(
                            (cue) => cue.start < window.end && cue.end >= seconds,
                          )
                        : -1
                      if (index >= 0) {
                        setSession(
                          (current) =>
                            current && { ...current, index, completed: false, work: undefined },
                        )
                        return
                      }
                      pendingJump.current = seconds
                      setWaiting(true)
                      ai.prioritize(seconds)
                    }}
                  >
                    <label>
                      {t.aiJumpSeconds}{' '}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={jump}
                        onChange={(event) => setJump(event.target.value)}
                      />
                    </label>
                    <button className="button small">{t.aiJump}</button>
                  </form>
                )}
                {session.cues.length > 50 && (
                  <div className="cue-pagination">
                    <button className="button small" disabled={cuePage === 0} onClick={() => setCuePage(cuePage - 1)}>{t.previousPage}</button>
                    <button className="button small" disabled={(cuePage + 1) * 50 >= session.cues.length} onClick={() => setCuePage(cuePage + 1)}>{t.nextPage}</button>
                  </div>
                )}
                {session.cues.slice(cuePage * 50, (cuePage + 1) * 50).map((item, relativeIndex) => {
                  const index = cuePage * 50 + relativeIndex
                  return (
                  <div
                    className={`cue-row ${index === session.index ? 'active' : ''}`}
                    key={item.id}
                  >
                    <button
                      aria-label={`${t.jump} ${index + 1}`}
                      onClick={() => {
                        stopClip()
                        setSession((current) =>
                          current ? { ...current, index, completed: false } : current,
                        )
                        setListOpen(false)
                      }}
                    >
                      {String(index + 1).padStart(2, '0')}
                      <small>{timeLabel(item.start + session.offset)}</small>
                    </button>
                    <span lang="en">{session.edits[item.id] ?? item.text}</span>
                    <button
                      className="text-button"
                      aria-label={`${t.edit} ${index + 1}`}
                      onClick={() => {
                        stopClip()
                        setSession((current) =>
                          current ? { ...current, index, completed: false } : current,
                        )
                        setEditText(session.edits[item.id] ?? item.text)
                        setTimeout(() => setEditing(true), 0)
                        setListOpen(false)
                      }}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </div>
                  )
                })}
              </div>
            )}
          </section>
        )}
        <SavedMovies currentKey={session?.fingerprint} stopActive={() => {
          generation.current++
          clearTimeout(draftTimer.current)
          loadAbort.current?.abort()
          abort.current?.abort()
          ai.contextRef.current?.abort()
          stopClip()
        }} />
        <div className="privacy-note">
          <Icon name="lock" size={18} />
          <div>
            <strong>{t.privacyTitle}</strong>
            <p>{t.privacyBody}</p>
          </div>
        </div>
      </PracticeArea>
      <footer>
        <span>{t.footer}</span>
        <span>{t.footerNote}</span>
        {feedbackUrl && <a
          className="help-link feedback-link"
          href={feedbackUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.feedback}
        </a>}
      <a className="help-link" href="/THIRD_PARTY_NOTICES.html">{t.licenses}</a></footer>
      {helpTopic && (
        <Suspense fallback={null}>
          <HelpDialog topic={helpTopic} onClose={() => { setHelpTopic(null); helpTrigger.current?.focus() }} />
        </Suspense>
      )}
    </div>
  )
}
