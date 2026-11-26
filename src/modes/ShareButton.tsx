import { useState } from 'react'
import { uzModes as t } from '../i18n/uz-modes'

export type ShareStat = { label: string; value: string }

// Older Safari has no CanvasRenderingContext2D.roundRect.
function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  if (typeof ctx.roundRect === 'function') return ctx.roundRect(x, y, w, h, r)
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const W = 1080
const H = 1920

/** Draws a 1080×1920 story card. Never includes the movie name, frames or subtitle text. */
export type ShareExtras = { title?: string; label?: string; bars?: number[]; label2?: string }

export async function makeShareCard(mode: string, stats: ShareStat[], site: string, extras: ShareExtras = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  try {
    await Promise.all([
      document.fonts.load('400 120px "Instrument Serif"'),
      document.fonts.load('700 60px "Inter Variable"'),
      document.fonts.load('600 40px "JetBrains Mono Variable"'),
    ])
  } catch {
    /* fall back to system fonts */
  }
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#17141c')
  bg.addColorStop(1, '#0a090c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.8, 0, 0, W * 0.8, 0, W)
  glow.addColorStop(0, 'rgba(255,181,71,0.35)')
  glow.addColorStop(1, 'rgba(255,181,71,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  // film perforations
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  for (let x = 60; x < W - 40; x += 70) {
    ctx.fillRect(x, 60, 34, 22)
    ctx.fillRect(x, H - 82, 34, 22)
  }
  ctx.fillStyle = '#ffb547'
  ctx.beginPath()
  roundedRect(ctx, 90, 170, 110, 110, 30)
  ctx.fill()
  ctx.fillStyle = '#1a1104'
  for (const [x, h] of [
    [118, 34],
    [138, 60],
    [158, 44],
    [178, 24],
  ])
    ctx.fillRect(x - 5, 225 - h / 2, 10, h)
  ctx.fillStyle = '#f4efe6'
  ctx.font = '700 64px "Inter Variable", system-ui, sans-serif'
  ctx.fillText('kino', 230, 250)
  const kinoWidth = ctx.measureText('kino').width
  ctx.fillStyle = '#ffb547'
  ctx.font = 'italic 400 76px "Instrument Serif", Georgia, serif'
  ctx.fillText('tingla', 230 + kinoWidth + 4, 250)

  ctx.fillStyle = '#a39dab'
  ctx.font = '600 36px "JetBrains Mono Variable", monospace'
  ctx.fillText(extras.label ?? `${t.shareMode.toUpperCase()} · ${mode.toUpperCase()}`, 90, 470)
  ctx.fillStyle = '#f4efe6'
  ctx.font = '400 128px "Instrument Serif", Georgia, serif'
  ctx.fillText(extras.title ?? t.shareTitle, 90, 610)

  const bars = extras.bars?.length ? extras.bars : undefined
  const rows = bars ? 3 : 4
  stats.slice(0, rows).forEach((stat, i) => {
    const y = 760 + i * 250
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    ctx.beginPath()
    roundedRect(ctx, 90, y, W - 180, 210, 36)
    ctx.fill()
    ctx.fillStyle = '#a39dab'
    ctx.font = '600 38px "Inter Variable", system-ui, sans-serif'
    ctx.fillText(stat.label, 140, y + 80)
    ctx.fillStyle = i === 0 ? '#ffb547' : '#f4efe6'
    ctx.font = '700 96px "JetBrains Mono Variable", monospace'
    ctx.fillText(stat.value, 140, y + 175)
  })

  if (bars) {
    // mini bar chart (e.g. words per day for the last two weeks)
    const top = 1520
    const height = 110
    const max = Math.max(...bars, 1)
    const gap = 12
    const width = (W - 180 - gap * (bars.length - 1)) / bars.length
    if (extras.label2) {
      ctx.fillStyle = '#a39dab'
      ctx.font = '600 32px "Inter Variable", system-ui, sans-serif'
      ctx.fillText(extras.label2, 90, top - 24)
    }
    bars.forEach((value, i) => {
      const h = Math.max(6, (value / max) * height)
      ctx.fillStyle = i === bars.length - 1 ? '#ffb547' : 'rgba(255,181,71,0.45)'
      ctx.beginPath()
      roundedRect(ctx, 90 + i * (width + gap), top + height - h, width, h, 6)
      ctx.fill()
    })
  }
  ctx.fillStyle = '#f4efe6'
  ctx.font = '600 44px "Inter Variable", system-ui, sans-serif'
  ctx.fillText(t.shareCta, 90, H - 260)
  ctx.fillStyle = '#ffb547'
  ctx.font = '700 52px "JetBrains Mono Variable", monospace'
  ctx.fillText(site, 90, H - 180)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG failed'))), 'image/png'),
  )
}

export function ShareButton({
  mode,
  stats,
  extras,
  label,
}: {
  mode: string
  stats: ShareStat[]
  extras?: ShareExtras
  label?: string
}) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="button ghost share-button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          const blob = await makeShareCard(mode, stats, location.host || 'kinotingla.pages.dev', extras)
          const file = new File([blob], 'kinotingla-natija.png', { type: 'image/png' })
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], title: t.shareTitle })
          } else {
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = file.name
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 10_000)
          }
          setDone(true)
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) setDone(false)
        } finally {
          setBusy(false)
        }
      }}
    >
      {label ?? t.share}
      {done && <span className="share-done"> · {t.shareDone}</span>}
    </button>
  )
}
