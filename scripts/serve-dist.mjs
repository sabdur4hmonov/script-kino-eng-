import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'

const root = resolve('dist')
const rules = []
for (const line of (await readFile(resolve(root, '_headers'), 'utf8')).split(/\r?\n/)) {
  if (!line.trim() || line.trimStart().startsWith('#')) continue
  if (/^\s/.test(line)) rules.at(-1).lines.push(line.trim())
  else rules.push({ path: line.trim(), lines: [] })
}
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
  '.mp4': 'video/mp4', '.srt': 'text/plain',
}
createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1')
    const path = decodeURIComponent(url.pathname)
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path === '/analytics' ? '/analytics.html' : path))
    if (!file.startsWith(root + sep) || path === '/_headers') return response.writeHead(404).end()
    const bytes = await readFile(file)
    const headers = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }
    for (const rule of rules.filter(rule => rule.path === '/*' || rule.path === path)) {
      for (const line of rule.lines) {
        if (line.startsWith('! ')) delete headers[line.slice(2)]
        else {
          const colon = line.indexOf(':')
          headers[line.slice(0, colon)] = line.slice(colon + 1).trim()
        }
      }
    }
    response.writeHead(200, headers).end(bytes)
  } catch { response.writeHead(404).end() }
}).listen(5185, '127.0.0.1')
