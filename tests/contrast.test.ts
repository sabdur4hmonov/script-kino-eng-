import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

function luminance(hex: string) {
  const rgb = hex.match(/../g)!.map(channel => parseInt(channel, 16) / 255)
  return rgb.reduce((sum, value, index) =>
    sum + [0.2126, 0.7152, 0.0722][index] *
      (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4), 0)
}

test('light foreground tokens reach 4.5:1 on main and secondary surfaces', () => {
  const tokens = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').split('color-scheme: dark')[0]
  function value(name: string) {
    const token = new RegExp('--' + name + ': #([0-9a-f]{6});').exec(tokens)
    return luminance(token![1])
  }
  for (const foreground of ['text','muted','accent-text']) {
    for (const background of ['bg','surface','surface-2']) {
      expect((value(background) + 0.05) / (value(foreground) + 0.05), foreground + ' on ' + background)
        .toBeGreaterThanOrEqual(4.5)
    }
  }
})
