import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './smoke',
  outputDir: './test-results/production',
  use: { baseURL: 'http://127.0.0.1:5185', channel: 'msedge' },
  webServer: {
    command: 'node scripts/serve-dist.mjs',
    url: 'http://127.0.0.1:5185',
    reuseExistingServer: false,
  },
})
