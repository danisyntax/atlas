import { expect, test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Disposable backend per test — no live profile, keys or data.
const test = base.extend<{ server: string }>({
  server: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'atlas-flow-scroll-'))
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

test('wheel over the flowchart checklist scrolls the panel, not the sheet behind it', async ({ page, server, browserName, isMobile }) => {
  // Playwright's mobile WebKit build cannot emit mouse wheel events; desktop WebKit is checked separately.
  test.skip(browserName === 'webkit' && Boolean(isMobile), 'Mouse wheel is not supported in mobile WebKit')
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })
  await page.goto(server + '/practice?tab=flowchart&scenario=solar-quote')
  await page.waitForTimeout(600)
  await page.locator('.flow-action.primary').click()
  const body = page.locator('.flow-panel-body')
  await body.waitFor({ timeout: 15000 })
  await expect.poll(() => body.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)

  const sheet = () => page.evaluate(() => ({
    transform: document.querySelector('.flow-world')?.getAttribute('style')?.match(/transform:[^;]+/)?.[0] || '',
    background: (document.querySelector('.flow-viewport') as HTMLElement | null)?.style.backgroundPosition || '',
    scrollTop: (document.querySelector('.flow-panel-body') as HTMLElement | null)?.scrollTop || 0,
  }))
  const before = await sheet()
  const box = await body.boundingBox()
  expect(box).toBeTruthy()
  const x = box!.x + box!.width / 2
  const y = box!.y + Math.min(box!.height / 2, 140)
  // Hover over the checklist and scroll: only the panel moves.
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, 260)
  await expect.poll(async () => (await sheet()).scrollTop).toBeGreaterThan(before.scrollTop)
  const afterHover = await sheet()
  expect(afterHover.transform).toBe(before.transform)
  expect(afterHover.background).toBe(before.background)
  // Press inside the checklist, then scroll again: still the panel, never the sheet.
  await page.mouse.click(x, y)
  await page.mouse.wheel(0, 220)
  await expect.poll(async () => (await sheet()).scrollTop).toBeGreaterThan(afterHover.scrollTop)
  const afterClick = await sheet()
  expect(afterClick.transform).toBe(before.transform)
  expect(afterClick.background).toBe(before.background)

  if ((page.viewportSize()?.width || 0) > 800) {
    // Reaching the end of the panel must not hand the wheel to the canvas behind it.
    await page.mouse.wheel(0, 3000)
    await page.waitForTimeout(250)
    const atEnd = await sheet()
    expect(atEnd.transform).toBe(before.transform)
    expect(atEnd.background).toBe(before.background)
    // A wheel over the open sheet still pans the canvas.
    const viewport = await page.locator('.flow-viewport').boundingBox()
    expect(viewport).toBeTruthy()
    await page.mouse.move(viewport!.x + viewport!.width * 0.35, viewport!.y + viewport!.height * 0.55)
    await page.mouse.wheel(0, 160)
    await expect.poll(async () => {
      const now = await sheet()
      return now.transform !== before.transform || now.background !== before.background
    }).toBe(true)
  }
  expect(errors).toEqual([])
})
