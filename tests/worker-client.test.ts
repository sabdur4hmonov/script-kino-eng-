import { afterEach, expect, test, vi } from 'vitest'
import { WhisperClient } from '../src/lib/whisper-client'

let worker: FakeWorker
class FakeWorker extends EventTarget {
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() { super(); worker = this }
  reply(data: unknown) { this.dispatchEvent(new MessageEvent('message', { data })) }
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

function request() {
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('window', { location: { origin: 'https://example.test' } })
  const client = new WhisperClient()
  return client.run(new Float32Array(16_000), 'tiny', false, new AbortController().signal, () => {})
}

test('rejects a malformed Whisper reply and terminates its worker', async () => {
  const result = request()
  await Promise.resolve()
  worker.reply({ id: 1, type: 'result', wordTimestamps: true, chunks: [{ text: 'hi', start: 0, end: NaN }] })
  await expect(result).rejects.toThrow('Whisper worker failed')
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('Whisper inference deadline rejects and terminates its worker', async () => {
  vi.useFakeTimers()
  const result = request()
  const rejected = expect(result).rejects.toThrow('Whisper worker failed')
  await Promise.resolve()
  worker.reply({ id: 1, type: 'phase', phase: 'inference' })
  await vi.advanceTimersByTimeAsync(120_000)
  await rejected
  expect(worker.terminate).toHaveBeenCalledOnce()
})
