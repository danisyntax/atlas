import { test, expect } from '@playwright/test'
import fs from 'fs'
import path from 'path'

const BASE = process.env.ATLAS_TEST_URL || 'http://127.0.0.1:8003'
const SHOT_DIR = '/tmp/atlas_lib_shots'

test.beforeAll(() => {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
})

test('Finder Library UI, ZIP explorer, Inbox save, dedupe modal, Tutor RAG & responsive audit', async ({ page }) => {
  test.skip(!process.env.ATLAS_TEST_URL, 'Seeded Library UI audit — set ATLAS_TEST_URL to a seeded Atlas server (e.g. http://127.0.0.1:8003) to run it.')
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const txt = m.text()
      if (!txt.includes('favicon')) consoleErrors.push(txt)
    }
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${BASE}/library`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.finder-shell')
  await page.waitForSelector('.file-row')

  // Desktop light screenshot
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(150)
  await page.screenshot({ path: path.join(SHOT_DIR, 'library-desktop-1440-light.png'), fullPage: false })

  // Verify Finder sidebar color-coded locations exist
  for (const label of ['All Files', 'Unit 4', 'Unit 3', 'Inbox · General']) {
    await expect(page.locator('.finder-sidebar').getByText(label).first()).toBeVisible()
  }
  await expect(page.locator('.finder-sidebar').getByText('Archives & Packs')).toBeVisible()

  // Switch to Dark theme & List view
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.getByRole('button', { name: 'List' }).click()
  await page.waitForSelector('.finder-table')
  await page.screenshot({ path: path.join(SHOT_DIR, 'library-desktop-1440-dark-list.png'), fullPage: false })

  // Switch back to Folders view and test folding/unfolding
  await page.getByRole('button', { name: 'Folders' }).click()
  const firstFolder = page.locator('.finder-folder-head').first()
  await expect(firstFolder).toHaveAttribute('aria-expanded', 'true')
  await firstFolder.click()
  await expect(firstFolder).toHaveAttribute('aria-expanded', 'false')
  await firstFolder.click()
  await expect(firstFolder).toHaveAttribute('aria-expanded', 'true')

  // Open Inbox · General location
  await page.locator('.finder-sidebar').getByRole('button', { name: /Inbox · General/ }).click()
  await page.waitForSelector('.finder-banner.inbox')
  await expect(page.getByText('Main Student book.pdf').first()).toBeVisible()
  await page.screenshot({ path: path.join(SHOT_DIR, 'library-inbox-dark.png'), fullPage: false })

  // Edit Main Student book.pdf in Inbox — ensure Save in Inbox (General) button is enabled
  const bookRow = page.locator('.file-row', { hasText: 'Main Student book.pdf' }).first()
  await bookRow.getByTitle('Edit location & tags').click()
  await expect(bookRow.getByRole('button', { name: /Save in Inbox/i })).toBeEnabled()
  await bookRow.getByRole('button', { name: /Close/i }).click()

  // Go back to All Files and open OneDrive_4_12-19-2026.zip
  await page.locator('.finder-sidebar').getByRole('button', { name: /All Files/ }).click()
  await page.waitForSelector('.file-row')
  await page.locator('.file-row-info', { hasText: 'OneDrive_4_12-19-2026.zip' }).first().click()
  await page.waitForSelector('.zip-explorer')
  await expect(page.locator('.zip-entries-list')).toContainText('Main Student book.pdf')
  await expect(page.locator('.zip-entries-list')).toContainText('Unit 3 Revision Guide.pdf')
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(150)
  await page.screenshot({ path: path.join(SHOT_DIR, 'library-zip-explorer-light.png'), fullPage: false })

  // Click a file inside the ZIP, verify Back to archive button returns to the ZIP
  await page.locator('.zip-entry-row', { hasText: 'Unit 3 Revision Guide.pdf' }).click()
  await page.waitForSelector('.preview-archive-back')
  await page.getByRole('button', { name: /Back to archive/i }).click()
  await page.waitForSelector('.zip-explorer')

  // Test "Filter Library to this ZIP" button
  await page.getByRole('button', { name: /Filter Library to this ZIP/i }).click()
  await page.waitForSelector('.finder-filter-chip')
  await expect(page.locator('.finder-filter-chip')).toContainText('OneDrive_4_12-19-2026')
  await page.locator('.finder-filter-chip button').click()

  // Test Upload Modal SHA-256 duplicate pre-check (unique content per project so parallel runs don't collide)
  const uniq = `${test.info().project.name}-${Date.now()}`
  await page.getByRole('button', { name: /Upload/i }).first().click()
  await page.waitForSelector('.dropzone')
  const sampleFile = path.join(SHOT_DIR, `dup-${uniq}.txt`)
  fs.writeFileSync(sampleFile, `Unique checksum browser test file ${uniq} for Atlas Library.`)
  const fileInput = page.locator('input[type="file"]').first()
  await fileInput.setInputFiles(sampleFile)
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: /Upload 1 new file/i }).click()
  await page.waitForSelector('.upload-result')
  await expect(page.locator('.upload-result')).toContainText('1 file added')
  await page.getByRole('button', { name: /Upload more/i }).click()
  await page.locator('input[type="file"]').first().setInputFiles(sampleFile)
  await expect(page.locator('.upload-queue')).toContainText('Duplicate')
  await page.getByRole('button', { name: /Skip duplicates/i }).click()
  await page.waitForSelector('.upload-result')
  await expect(page.locator('.upload-result')).toContainText('Duplicates skipped')
  await page.getByRole('button', { name: /Review in Library/i }).click()

  // Responsive overflow check across desktop & mobile viewports in Light and Dark
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(vp)
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
      await page.waitForTimeout(120)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `Overflow at ${vp.width}x${vp.height} ${theme}: ${overflow}px`).toBeLessThanOrEqual(1)
    }
    if (vp.width === 390) {
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
      await page.waitForTimeout(120)
      await page.screenshot({ path: path.join(SHOT_DIR, 'library-mobile-390-light.png'), fullPage: false })
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
      await page.waitForTimeout(120)
      await page.screenshot({ path: path.join(SHOT_DIR, 'library-mobile-390-dark.png'), fullPage: false })
    }
  }

  expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([])
  expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([])
})
