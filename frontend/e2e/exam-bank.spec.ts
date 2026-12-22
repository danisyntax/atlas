import { expect, test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Disposable backend per test — no live profile, keys or data.
const test = base.extend<{ server: string }>({
  server: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'atlas-exam-bank-e2e-'))
    const backend = resolve('../backend')
    const python = join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
    const child = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', '0', '--host', '127.0.0.1'], {
      cwd: backend, env: { ...process.env, ATLAS_DATA_DIR: data, ATLAS_FRONTEND_DIST: resolve('dist-test'), OPENCODE_API_KEY: '', ATLAS_PRELOAD_SEED: '0', ATLAS_WEB_ENABLED: '0' },
    })
    try {
      const address = await new Promise<string>((ready, fail) => {
        child.once('error', fail)
        let log = ''
        child.stderr.on('data', chunk => {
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

test('exam papers rotate through the Unit 4 past-paper bank instead of always solar', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })

  await page.goto(server + '/practice?tab=exam')
  const bank = page.locator('.past-paper-bank')
  await expect(bank).toBeVisible()
  await expect(bank).toContainText('Unit 4 past-paper scenarios ready')
  await expect(bank).toContainText('Solar is just 1 of')
  // All 15 built-in scenarios are listed, including the non-solar past-paper topics.
  await bank.locator('summary').click()
  for (const topic of ['Currency Exchange', 'Pizza Calculator', 'Lawn Work Calculator', 'Parcel Calculator', 'Mobile Phone Price Calculator', 'Supercar Hire Calculator']) {
    await expect(bank).toContainText(topic)
  }
  await expect(bank).toContainText('Solar Quotation')
  // Bank and generated cards stay inside the viewport at every project width.
  const fits = async (locator: ReturnType<typeof page.locator>) => {
    const box = await locator.boundingBox()
    expect(box).toBeTruthy()
    expect(box!.x).toBeGreaterThanOrEqual(-0.5)
    expect(box!.x + box!.width).toBeLessThanOrEqual((await page.evaluate(() => window.innerWidth)) + 0.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  }
  await fits(bank)

  const generatedTopics: string[] = []
  for (let i = 0; i < 4; i++) {
    const before = await page.locator('.generated-paper').count()
    const response = page.waitForResponse(r => r.url().endsWith('/api/practice/generate') && r.request().method() === 'POST' && r.status() === 200)
    await page.locator('.exam-hero .btn-primary').click()
    const res = await response
    const payload = await res.json()
    generatedTopics.push(payload.scenario.topic)
    await expect(page.locator('.generated-paper')).toHaveCount(before + 1)
  }
  expect(new Set(generatedTopics).size).toBe(4)
  expect(generatedTopics.every(t => t === 'Solar Quotation')).toBe(false)
  const firstCard = page.locator('.generated-paper', { has: page.locator('.badge', { hasText: 'Past paper' }) }).first()
  await expect(firstCard.locator('.badge').first()).toContainText('Past paper')
  await fits(firstCard)
  // Generated scenario links open the matching lab and show its scenario brief.
  const flowLink = firstCard.getByRole('button', { name: /Open Flowchart builder/ })
  await expect(flowLink).toBeVisible()
  await flowLink.click()
  await expect(page).toHaveURL(/tab=flowchart&scenario=gen-/)
  await expect(page.locator('.flow-scenario-btn')).toBeVisible()
  await expect(page.locator('.flow-scenario-btn')).not.toContainText('Solar')
  expect(errors).toEqual([])
})
