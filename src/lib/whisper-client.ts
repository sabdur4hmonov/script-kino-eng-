import { reportError } from './diagnostics'
import type { WhisperModel, WhisperReply, WhisperRequest } from './whisper-types'

export class WhisperClient {
  private worker?: Worker
  private requestId = 0
  private persistenceRequested = false

  private queue: Promise<unknown> = Promise.resolve()

  run(...args: Parameters<WhisperClient['request']>) {
    const job = this.queue.then(() => this.request(...args))
    this.queue = job.catch(() => {})
    return job
  }

  private async request(
    pcm: Float32Array,
    model: WhisperModel,
    webgpu: boolean,
    signal: AbortSignal,
    progress: (bytes: number) => void,
  ) {
    signal.throwIfAborted()
    if (!this.persistenceRequested) {
      this.persistenceRequested = true
      try {
        void navigator.storage?.persist?.().catch(() => false)
      } catch {
        /* Browser policy may deny storage. */
      }
    }
    let worker: Worker
    try {
      worker = (this.worker ??= new Worker(new URL('../whisper.worker.ts', import.meta.url), {
        type: 'module',
      }))
    } catch (error) {
      reportError('worker', error)
      throw error
    }
    const id = ++this.requestId
    const pcmLength = pcm.length / 16_000
    return new Promise<Extract<WhisperReply, { type: 'result' }>>((resolve, reject) => {
      let deadline: ReturnType<typeof setTimeout>
      const cleanup = () => {
        clearTimeout(deadline)
        signal.removeEventListener('abort', cancel)
        worker.removeEventListener('message', receive)
        worker.removeEventListener('error', fail)
        worker.removeEventListener('messageerror', fail)
      }
      const cancel = () => {
        cleanup()
        this.dispose()
        reject(signal.reason)
      }
      const fail = (event?: Event) => {
        event?.preventDefault()
        cleanup()
        this.dispose()
        const error = new Error('Whisper worker failed')
        reportError('worker', error)
        reject(error)
      }
      const armDeadline = (ms: number) => {
        clearTimeout(deadline)
        deadline = setTimeout(() => fail(), ms)
      }
      armDeadline(180_000)
      const receive = (event: MessageEvent<WhisperReply>) => {
        const message = event.data
        if (!message || !Number.isSafeInteger(message.id) || !['progress', 'phase', 'result', 'error'].includes(message.type)) {
          fail()
          return
        }
        if (message.id !== id) return
        if (message.type === 'phase') {
          if (message.phase !== 'load' && message.phase !== 'inference') return fail()
          armDeadline(message.phase === 'load' ? 180_000 : 120_000)
          return
        }
        if (message.type === 'progress') {
          if (!Number.isFinite(message.bytes) || message.bytes < 0 ||
            !Number.isFinite(message.percent) || message.percent < 0 || message.percent > 100) return fail()
          progress(message.bytes)
          return
        }
        cleanup()
        if (message.type === 'result') {
          if (typeof message.wordTimestamps !== 'boolean' || !Array.isArray(message.chunks) ||
            message.chunks.length > 5000 || message.chunks.some(chunk =>
              !chunk || typeof chunk.text !== 'string' || !Number.isFinite(chunk.start) ||
              !Number.isFinite(chunk.end) || chunk.start < 0 || chunk.end < chunk.start ||
              chunk.end > pcmLength + 0.1)) return fail()
          resolve(message)
        }
        else {
          this.dispose()
          const error = new Error('Whisper inference failed')
          reportError('worker', error)
          reject(error)
        }
      }
      worker.addEventListener('message', receive)
      worker.addEventListener('error', fail, { once: true })
      worker.addEventListener('messageerror', fail, { once: true })
      signal.addEventListener('abort', cancel, { once: true })
      const request: WhisperRequest = { id, pcm, model, webgpu }
      try {
        worker.postMessage(request, [pcm.buffer])
      } catch {
        fail()
      }
    })
  }

  dispose() {
    this.worker?.terminate()
    this.worker = undefined
  }
}
