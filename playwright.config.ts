import { defineConfig } from '@playwright/test'

// The layer tests are plain logic tests: they need no browser.
export default defineConfig({ testDir: './tests', workers: 1, timeout: 20_000 })
