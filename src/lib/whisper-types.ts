export type WhisperModel = 'tiny' | 'base' | 'small'
export const whisperModels = ['tiny', 'base', 'small'] as const
export const modelRevisions: Record<WhisperModel, string> = {
  tiny: 'aeaa13760958b03fac5062f457d317d3319c3168',
  base: 'fa239a41836c3305f6beec180e5940f3823ff5b8',
  small: '8085393831131554ad978a4e438295a734d3d2c0',
}
export const transcriptPipelineVersion = 2
export const sampleRate = 16000
export type WhisperChunk = {
  text: string
  start: number
  end: number
  confidence?: number
  noSpeech?: number
}
export type WhisperRequest = { id: number; pcm: Float32Array; model: WhisperModel; webgpu: boolean }
export type WhisperReply =
  | { id: number; type: 'progress'; bytes: number; percent: number }
  | { id: number; type: 'phase'; phase: 'load' | 'inference' }
  | { id: number; type: 'result'; chunks: WhisperChunk[]; wordTimestamps: boolean; model?: WhisperModel; fallback?: boolean }
  | { id: number; type: 'error' }

export function defaultModel(webgpu: boolean): WhisperModel {
  return webgpu ? 'base' : 'tiny'
}

export function tokenProbability(logits: ArrayLike<number>, token: number) {
  if (!Number.isFinite(logits[token])) return undefined
  let max = -Infinity
  for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i])
  let total = 0
  for (let i = 0; i < logits.length; i++) total += Math.exp(logits[i] - max)
  return Math.exp(logits[token] - max) / total
}
