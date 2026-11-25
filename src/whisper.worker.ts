import { transcribePcm } from './lib/whisper-engine'
import type { WhisperReply, WhisperRequest } from './lib/whisper-types'

let queue = Promise.resolve()
self.addEventListener('message', (event: MessageEvent<WhisperRequest>) => {
  const { id, pcm, model, webgpu } = event.data
  const send = (message: WhisperReply) => self.postMessage(message)
  queue = queue.then(async () => {
    try {
      send({ id, type: 'phase', phase: 'load' })
      const sizes = { tiny: 80e6, base: 150e6, small: 500e6 }
      const result = await transcribePcm(
        pcm, model, webgpu ? 'webgpu' : 'wasm',
        bytes => send({ id, type: 'progress', bytes, percent: Math.min(100, 100 * bytes / sizes[model]) }),
        () => send({ id, type: 'phase', phase: 'inference' }),
      )
      send({ id, type: 'result', ...result })
    } catch {
      send({ id, type: 'error' })
    }
  })
})
