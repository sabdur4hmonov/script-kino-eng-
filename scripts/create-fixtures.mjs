import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixtureDirectory } from './test-fixtures.mjs'

mkdirSync(fixtureDirectory, { recursive: true })

const cues = [
  [1, 3, "Don't forget your twenty tickets."],
  [5, 7, 'We are going home tonight.'],
  [9, 11, 'Practice makes progress.'],
]
const time = seconds => String(seconds).padStart(2, '0')
const srt = cues.map(([start, end, text], index) =>
  [index + 1, '00:00:' + time(start) + ',000 --> 00:00:' + time(end) + ',000', text].join('\n'))
const vtt = cues.map(([start, end, text], index) =>
  [['first', 'second', 'third'][index], '00:' + time(start) + '.000 --> 00:' + time(end) + '.000',
    index === 0 ? "Don't\nforget your\ntwenty tickets." : text].join('\n'))
writeFileSync(join(fixtureDirectory, 'sample.srt'), srt.join('\n\n') + '\n')
writeFileSync(join(fixtureDirectory, 'sample.vtt'), 'WEBVTT\n\n' + vtt.join('\n\n') + '\n')

function encode(output, args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args, output], {
    cwd: fixtureDirectory, stdio: 'inherit',
  })
  if (result.error?.code === 'ENOENT') throw new Error('Install ffmpeg and add it to your PATH, then run npm run test:fixtures again.')
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('ffmpeg failed to create ' + output + ' (' + (result.status ?? result.signal) + ').')
}

const english = ['-metadata:s:s:0', 'language=eng']
encode('sample.mp4', [
  '-f', 'lavfi', '-i', 'color=c=0x25202f:s=640x360:r=24:d=12',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=12',
  '-i', 'sample.srt', '-map', '0:v', '-map', '1:a', '-map', '2:s',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-c:s', 'mov_text', ...english,
])

const media = ['-i', 'sample.mp4']
const tracks = ['-map', '0:v', '-map', '0:a', '-map', '1:s']
const srtInput = [...media, '-i', 'sample.srt', ...tracks]
encode('sample-srt.mkv', [...srtInput, '-map', '1:s', '-c', 'copy', '-c:s', 'srt',
  '-metadata:s:s:0', 'language=rus', '-metadata:s:s:1', 'language=eng'])
encode('sample-ass.mkv', [...srtInput, '-c', 'copy', '-c:s', 'ass', ...english])
encode('sample-vtt.mkv', [...media, '-i', 'sample.vtt', ...tracks, '-c', 'copy', '-c:s', 'webvtt', ...english])
encode('sample-ac3.mkv', [...srtInput, '-c:v', 'copy', '-c:a', 'ac3', '-c:s', 'srt', ...english])

console.log('Created seven synthetic fixtures in ' + fixtureDirectory)
