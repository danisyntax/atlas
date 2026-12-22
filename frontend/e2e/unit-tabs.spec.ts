import { expect, test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Disposable backend per test — never touches real atlas/data/.
const test = base.extend<{ server: string }>({
  server: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'atlas-unit-tabs-e2e-'))
    const backend = resolve('../backend')
    const python = join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
    const child = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', '0', '--host', '127.0.0.1'], {
      cwd: backend,
      env: { ...process.env, ATLAS_DATA_DIR: data, ATLAS_FRONTEND_DIST: resolve('dist-test'), OPENCODE_API_KEY: '', ATLAS_PRELOAD_SEED: '0', ATLAS_WEB_ENABLED: '0' },
    })
    try {
      const address = await new Promise<string>((ready, fail) => {
        child.once('error', fail)
        let log = ''
        child.stderr.on('data', (chunk) => {
          log += chunk
          const match = log.match(/Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/)
          if (match) ready(match[1])
        })
        child.once('exit', () => fail(new Error(log)))
      })
      await use(address)
    } finally {
      if (child.exitCode == null && !child.signalCode && child.pid) {
        const closed = once(child, 'exit')
        child.kill()
        await closed
      }
      await rm(data, { recursive: true, force: true })
    }
  },
})

test('sidebar Unit 3 / Unit 4 tabs divide and declutter every workspace page', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text()
      if (!txt.includes('favicon')) errors.push(txt)
    }
  })
  await page.request.post(server + '/api/setup/finish', { data: { marks: { unit3: { part_a: 24, part_b: 18 }, unit4: { total: 42 } } } })

  await page.goto(server + '/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const isMobile = (page.viewportSize()?.width || 1280) <= 960
  const switchTo = async (unit: 'unit3' | 'unit4') => {
    if (isMobile) {
      await page.locator('.topbar-unit-switch').getByRole('button', { name: unit === 'unit3' ? 'U3' : 'U4' }).click()
    } else {
      await page.locator('.unit-switcher').getByRole('tab', { name: unit === 'unit3' ? 'Unit 3' : 'Unit 4' }).click()
    }
  }
  const openSidebarLink = async (name: string) => {
    if (isMobile) {
      await page.getByRole('button', { name: 'Open menu' }).click()
    }
    await page.locator('.sidebar').getByRole('link', { name, exact: true }).click()
  }

  if (!isMobile) {
    // Strictly two unit tabs in sidebar + Shared section containing Library and Tutor
    await expect(page.locator('.unit-switcher [role="tab"]')).toHaveCount(2)
    await expect(page.locator('.sidebar')).toContainText('Shared')
    await expect(page.locator('.sidebar').getByRole('link', { name: 'Library', exact: true })).toBeVisible()
    await expect(page.locator('.sidebar').getByRole('link', { name: 'Tutor', exact: true })).toBeVisible()
  }

  // Default Unit 4 dashboard shows ONLY Unit 4 unit score card
  await expect(page.locator('.unit-cards .unit-card')).toHaveCount(1)
  await expect(page.locator('.unit-cards')).toContainText('Unit 4')
  await expect(page.locator('.unit-cards')).not.toContainText('Unit 3 · 31770H')

  // Switch to Unit 3 — persists across reload and Dashboard switches cleanly
  await switchTo('unit3')
  await expect(page.locator('.unit-cards')).toContainText('Unit 3 · 31770H')
  await expect(page.locator('.unit-cards')).not.toContainText('Unit 4 · 31771H')
  await page.reload()
  await expect(page.locator('.unit-cards')).toContainText('Unit 3 · 31770H')

  // Unit 3 Practice hub shows ONLY the 4 Unit 3 workspaces + Traps + Cards (no Flowchart/Python/Test Plan)
  await openSidebarLink('Practice')
  await expect(page).toHaveURL(/\/practice\?unit=unit3/)
  await expect(page.getByRole('heading', { name: 'Unit 3 Practice' })).toBeVisible()
  const u3Grid = page.locator('.practice-hub-grid').first()
  await expect(u3Grid).toContainText('Project Initiation Document')
  await expect(u3Grid).toContainText('Gantt, resources & cost plan')
  await expect(u3Grid).toContainText('Project Checkpoint Report')
  await expect(u3Grid).toContainText('Sponsor email evaluation')
  await expect(page.locator('.practice-home')).not.toContainText('Flowchart builder')
  await expect(page.locator('.practice-home')).not.toContainText('Python lab')

  // Switch to Unit 4 on Practice — switches cleanly to Unit 4 labs with zero Unit 3 card
  await switchTo('unit4')
  await expect(page).toHaveURL(/\/practice\?unit=unit4/)
  await expect(page.getByRole('heading', { name: 'Unit 4 Practice' })).toBeVisible()
  const u4Grid = page.locator('.practice-hub-grid').first()
  await expect(u4Grid).toContainText('Flowchart builder')
  await expect(u4Grid).toContainText('Test Plan lab')
  await expect(u4Grid).toContainText('Python lab')
  await expect(page.locator('.practice-home')).not.toContainText('Project Initiation Document')

  // Learn scopes cleanly per unit tab
  await openSidebarLink('Learn')
  await expect(page).toHaveURL(/\/learn\?unit=unit4/)
  await expect(page.getByRole('heading', { name: 'Unit 4 · Learn' })).toBeVisible()
  await switchTo('unit3')
  await expect(page.getByRole('heading', { name: 'Unit 3 · Learn' })).toBeVisible()

  // Grades via sidebar scopes to Unit 3 only; direct /grades without ?unit= shows Both
  await openSidebarLink('Grades')
  await expect(page).toHaveURL(/\/grades\?unit=unit3/)
  await expect(page.getByRole('heading', { name: 'Unit 3 · Grades' })).toBeVisible()
  await expect(page.locator('.grade-hero')).toHaveCount(1)
  await expect(page.locator('.grade-hero')).toContainText('Unit 3 · 31770H')
  await page.goto(server + '/grades')
  await expect(page.locator('.grade-hero')).toHaveCount(2)

  // Check zero horizontal overflow on key views
  for (const route of ['/', '/practice?unit=unit3', '/practice?unit=unit4', '/grades?unit=unit3', '/grades?unit=unit4']) {
    await page.goto(server + route)
    await page.waitForTimeout(120)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `Overflow on ${route}: ${overflow}px`).toBeLessThanOrEqual(1)
  }

  expect(errors, `Errors: ${errors.join(' | ')}`).toEqual([])
})
