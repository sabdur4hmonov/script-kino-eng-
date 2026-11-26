import { defineConfig } from '@playwright/test'
import { requireTestFixtures } from './scripts/test-fixtures.mjs'

requireTestFixtures()

export default defineConfig({
  testDir: './smoke',
  workers: 1,
  expect: { timeout: 15_000 },
  outputDir: './test-results/production',
  use: { baseURL: 'http://127.0.0.1:5185', channel: 'msedge' },
  webServer: {
    command: 'node scripts/serve-dist.mjs',
    url: 'http://127.0.0.1:5185',
    reuseExistingServer: false,
  },
})
