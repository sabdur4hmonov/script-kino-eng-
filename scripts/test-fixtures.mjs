import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const fixtureDirectory = fileURLToPath(new URL('../test-media/', import.meta.url))
const fixtureFiles = [
  'sample.mp4', 'sample.srt', 'sample.vtt',
  'sample-srt.mkv', 'sample-ass.mkv', 'sample-vtt.mkv', 'sample-ac3.mkv',
]

export function requireTestFixtures(files = fixtureFiles) {
  const missing = files.filter(file => !existsSync(join(fixtureDirectory, file)))
  if (missing.length) {
    throw new Error('Missing test-media fixtures (' + missing.join(', ') + '). Run npm run test:fixtures with ffmpeg on your PATH.')
  }
}
