import { defineConfig, devices } from '@playwright/test'
import { requireTestFixtures } from './scripts/test-fixtures.mjs'

requireTestFixtures()

// Fake microphone for the shadowing test (no prompt, synthetic audio).
const fakeMedia = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/e2e',
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5184', channel: 'msedge', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5184 --strictPort',
    url: 'http://127.0.0.1:5184',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: fakeMedia } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { args: fakeMedia } } },
  ],
})
