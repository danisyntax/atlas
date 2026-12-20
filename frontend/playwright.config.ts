import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  workers: 3,
  reporter: 'list',
  use: { screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1366, height: 820 } } },
    { name: 'phone', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' } },
    { name: 'compact', use: { browserName: 'firefox', viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' } },
  ],
})
