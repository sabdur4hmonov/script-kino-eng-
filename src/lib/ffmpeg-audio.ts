import { FFmpeg, FFFSType } from '@ffmpeg/ffmpeg'
import { reportError } from './diagnostics'
import { sampleRate } from './whisper-types'

const core = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.9/dist/esm/ffmpeg-core'
const hashes = {
  js: '67a48f11645f85439f3fde4f2119042c16b374b910206b7a7a24f342e28dcae3',
  wasm: '9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7',
}
async function verifiedCore(extension: keyof typeof hashes, signal: AbortSignal) {
  const response = await fetch(core + '.' + extension, { signal, credentials: 'omit' })
  if (!response.ok) throw new Error('FFmpeg core unavailable')
  const data = await response.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', data)
  const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('')
  if (hash !== hashes[extension]) throw new Error('FFmpeg core unavailable')
  return data
}
export const fallbackCodec = (codec: string) =>
  /^(?:ac-?3|e-?ac-?3|ec-3|dts|a_ac3|a_eac3|a_dts)$/i.test(codec)

export function fallbackAudio(file: File, lifetime: AbortSignal) {
  const ffmpeg = new FFmpeg()
  const stop = () => ffmpeg.terminate()
  lifetime.addEventListener('abort', stop, { once: true })
  let ready: Promise<void> | undefined
  let queue = Promise.resolve<unknown>(undefined)
  async function withDeadline<T>(work: (signal: AbortSignal) => Promise<T>, ms: number) {
    const controller = new AbortController()
    const signal = AbortSignal.any([lifetime, controller.signal])
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([work(signal), new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('FFmpeg worker failed'))
          controller.abort()
          stop()
          ready = undefined
        }, ms)
      })])
    } finally {
      clearTimeout(timer)
    }
  }
  async function mount(signal: AbortSignal) {
    signal.throwIfAborted()
    const [js, wasm] = await Promise.all([verifiedCore('js', signal), verifiedCore('wasm', signal)])
    signal.throwIfAborted()
    const module = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }))
    const binary = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
    try {
      await ffmpeg.load({ coreURL: module, wasmURL: binary }, { signal })
    } finally {
      URL.revokeObjectURL(module)
      URL.revokeObjectURL(binary)
    }
    await ffmpeg.createDir('/media')
    await ffmpeg.mount(FFFSType.WORKERFS, { blobs: [{ name: 'input', data: file }] }, '/media')
  }
  function run(start: number, end: number, format: 'f32le' | 'opus', signal: AbortSignal) {
    const job = queue.then(async () => {
      lifetime.throwIfAborted()
      signal.throwIfAborted()
      await (ready ??= withDeadline(mount, 120_000).catch(error => {
        stop()
        ready = undefined
        throw error
      }))
      signal.throwIfAborted()
      const output = format === 'opus' ? '/clip.ogg' : '/clip.pcm'
      const options =
        format === 'opus'
          ? ['-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg']
          : ['-ar', String(sampleRate), '-ac', '1', '-c:a', 'pcm_f32le', '-f', 'f32le']
      return withDeadline(async () => {
        try {
          const status = await ffmpeg.exec(
            [
              '-ss',
              String(start),
              '-i',
              '/media/input',
              '-t',
              String(end - start),
              '-map',
              '0:a:0',
              '-vn',
              ...options,
              output,
            ],
            110_000,
          )
          lifetime.throwIfAborted()
          signal.throwIfAborted()
          if (status !== 0) throw new Error('FFmpeg could not decode this clip')
          const bytes = await ffmpeg.readFile(output)
          if (typeof bytes === 'string') throw new Error('Expected binary audio')
          return Uint8Array.from(bytes)
        } finally {
          await ffmpeg.deleteFile(output).catch(() => {})
        }
      }, 120_000)
    })
    queue = job.catch(() => {})
    return job.catch(error => {
      if (!lifetime.aborted && !signal.aborted) {
        const failure = typeof error === 'string' ? new Error('FFmpeg worker failed') : error
        reportError('worker', failure)
      }
      throw error
    })
  }
  return {
    async decode(start: number, end: number, signal: AbortSignal) {
      const bytes = await run(start, end, 'f32le', signal)
      const samples = new Float32Array(bytes.buffer)
      if (samples.length === Math.ceil((end - start) * sampleRate)) return samples
      const padded = new Float32Array(Math.ceil((end - start) * sampleRate))
      padded.set(samples.subarray(0, padded.length))
      return padded
    },
    async clip(start: number, end: number, signal: AbortSignal) {
      return new Blob([await run(start, end, 'opus', signal)], { type: 'audio/ogg; codecs=opus' })
    },
    dispose() {
      lifetime.removeEventListener('abort', stop)
      stop()
    },
  }
}
