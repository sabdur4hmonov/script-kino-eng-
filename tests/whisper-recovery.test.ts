import { expect, test, vi } from 'vitest'
import { modelRevisions } from '../src/lib/whisper-types'

const pipeline = vi.hoisted(() => vi.fn())
vi.mock('@huggingface/transformers', () => ({
  env: { backends: { onnx: { wasm: {} } } },
  pipeline,
  TextStreamer: class {},
}))

test('WebGPU inference failure loads the pinned Tiny WASM model with fresh phase deadlines', async () => {
  const failedInference = vi.fn(async () => { throw new Error('GPU was lost') })
  const wasmInference = vi.fn(async () => ({ text: 'Hello there.', chunks: [{ text: 'Hello there.', timestamp: [0, 0.8] }] }))
  function recognizer(infer: ReturnType<typeof vi.fn>) {
    return Object.assign(infer, {
      model: { forward: () => {} },
      tokenizer: { convert_tokens_to_ids: () => 0, decode: () => '' },
      dispose: vi.fn(),
    })
  }
  pipeline.mockResolvedValueOnce(recognizer(failedInference)).mockResolvedValueOnce(recognizer(wasmInference))
  const { transcribePcm } = await import('../src/lib/whisper-engine')
  const phases: string[] = []
  const result = await transcribePcm(new Float32Array(16_000), 'base', 'webgpu', () => {}, phase => phases.push(phase))
  expect(result).toMatchObject({ model: 'tiny', fallback: true, chunks: [{ text: 'Hello there.' }] })
  expect(phases).toEqual(['load', 'inference', 'load', 'inference'])
  expect(pipeline).toHaveBeenNthCalledWith(1, 'automatic-speech-recognition', 'onnx-community/whisper-base.en_timestamped',
    expect.objectContaining({ device: 'webgpu', revision: modelRevisions.base }))
  expect(pipeline).toHaveBeenNthCalledWith(2, 'automatic-speech-recognition', 'onnx-community/whisper-tiny.en_timestamped',
    expect.objectContaining({ device: 'wasm', revision: modelRevisions.tiny }))
})
