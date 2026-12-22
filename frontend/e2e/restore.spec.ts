import { expect, test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Disposable backend per test — no live profile, keys or data.
const test = base.extend<{ server: string }>({
  server: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'atlas-restore-e2e-'))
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

test('accidental clears can be restored in Unit 3, Test plan and Python labs', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })
  const expectFits = async (locator: ReturnType<typeof page.locator>) => {
    const box = await locator.boundingBox()
    const width = page.viewportSize()?.width || 0
    expect(box).toBeTruthy()
    expect(box!.x).toBeGreaterThanOrEqual(-0.5)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 0.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  }

  // Unit 3 workspace: Clear keeps a backup, survives a reload and restores the draft.
  await page.goto(server + '/practice?tab=unit3&task=u3-pid')
  const u3Field = page.locator('.u3-field textarea').first()
  await u3Field.waitFor()
  await page.waitForTimeout(300)
  await u3Field.fill('My Unit 3 draft answer')
  await page.locator('.tp-toolbar-actions').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(u3Field).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toBeVisible()
  await expectFits(page.getByRole('button', { name: 'Restore cleared work' }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore cleared work' }).click()
  await expect(u3Field).toHaveValue('My Unit 3 draft answer')
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toHaveCount(0)
  // Dismissing a backup removes the restore option.
  await page.locator('.tp-toolbar-actions').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss restore' }).click()
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.u3-field textarea').first()).toHaveValue('')

  // Test plan: cleared rows come back after Clear (including across a reload).
  await page.goto(server + '/practice?tab=testplan&scenario=solar-quote-testplan')
  const tpCell = page.locator('.tp-cell').first()
  await tpCell.waitFor()
  await page.waitForTimeout(300)
  await tpCell.fill('Valid band 2 quote')
  await page.locator('.tp-toolbar-actions').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(tpCell).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Restore cleared work' })).toBeVisible()
  await expectFits(page.getByRole('button', { name: 'Restore cleared work' }))
  await page.reload()
  await page.getByRole('button', { name: 'Restore cleared work' }).click()
  await expect(page.locator('.tp-cell').first()).toHaveValue('Valid band 2 quote')

  // Python lab: Reset starter can restore the code that was replaced.
  await page.goto(server + '/practice?tab=python&scenario=py-bands')
  const editor = page.locator('.cm-content').first()
  await editor.waitFor()
  await page.waitForTimeout(500)
  await editor.click()
  await page.keyboard.type('zzz')
  const savedCode = () => page.evaluate(() => localStorage.getItem('atlas:python:py-bands') || '')
  await expect.poll(savedCode).toContain('zzz')
  await page.locator('.ide-actions').getByRole('button', { name: 'Reset starter' }).click()
  await expect.poll(savedCode).not.toContain('zzz')
  await expect(page.getByRole('button', { name: 'Restore previous code' })).toBeVisible()
  await expectFits(page.getByRole('button', { name: 'Restore previous code' }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Restore previous code' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore previous code' }).click()
  await expect.poll(savedCode).toContain('zzz')
  await expect(page.getByRole('button', { name: 'Restore previous code' })).toHaveCount(0)
  expect(errors).toEqual([])
})
