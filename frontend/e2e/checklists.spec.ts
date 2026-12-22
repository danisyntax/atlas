import { expect, test as base, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Disposable backend per test — no live profile, keys or data.
const test = base.extend<{ server: string }>({
  server: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'atlas-checklists-e2e-'))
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

type Issue = { report: (label: string) => void }
async function inspectChecklist(page: Page, cardSelector: string): Promise<Issue['report']> {
  const errors: string[] = await page.evaluate((cardSel) => {
    const found: string[] = []
    const cards = Array.from(document.querySelectorAll(cardSel))
    if (!cards.length) return ['no card: ' + cardSel]
    for (const card of cards) {
      const cr = card.getBoundingClientRect()
      if (card.scrollHeight - card.clientHeight > 1) found.push('card overflows vertically by ' + (card.scrollHeight - card.clientHeight))
      if (card.scrollWidth - card.clientWidth > 1) found.push('card overflows horizontally by ' + (card.scrollWidth - card.clientWidth))
      const items = Array.from(card.querySelectorAll('.check-item'))
      if (!items.length) found.push('no checklist rows')
      for (const el of items) {
        const r = el.getBoundingClientRect()
        if (r.left < cr.left - 0.5 || r.right > cr.right + 0.5) found.push('row outside card horizontally')
        if (el.scrollWidth > el.clientWidth + 1) found.push('row scrolls horizontally')
        for (const sub of Array.from(el.querySelectorAll('.check-label, .check-detail, .check-hint, span'))) {
          const sr = sub.getBoundingClientRect()
          if (sr.left < cr.left - 0.5 || sr.right > cr.right + 0.5) found.push('text outside card: ' + sub.className)
          if (getComputedStyle(sub).display !== 'inline' && sub.scrollWidth > sub.clientWidth + 1) found.push('text clips horizontally: ' + sub.className)
        }
      }
    }
    const parent = cards[0].parentElement
    const siblings = parent ? Array.from(parent.children).filter(el => el.classList.contains('card')) : []
    for (let i = 0; i < siblings.length; i++) for (let j = i + 1; j < siblings.length; j++) {
      const a = siblings[i].getBoundingClientRect(), b = siblings[j].getBoundingClientRect()
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) found.push('result cards overlap')
    }
    if (document.documentElement.scrollWidth - window.innerWidth > 1) found.push('page overflows horizontally')
    return found
  }, cardSelector)
  return (label: string) => expect(errors, label).toEqual([])
}

test('every lab checklist fits its card and viewport without overflowing', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })

  await page.goto(server + '/practice?tab=unit3&task=u3-pid')
  await page.waitForTimeout(400)
  await page.locator('.tp-toolbar .btn-primary').click()
  await page.locator('.u3-side .feedback-card .check-item').first().waitFor()
  await page.waitForTimeout(400)
  const inspectUnit3 = await inspectChecklist(page, '.u3-side .feedback-card')
  inspectUnit3('Unit 3 checklist')
  // On wide screens the sticky results rail scrolls internally instead of squeezing cards together.
  const side = await page.evaluate(() => {
    const el = document.querySelector('.u3-side') as HTMLElement
    const style = getComputedStyle(el)
    return { capped: style.overflowY === 'auto' && style.maxHeight !== 'none', scrollable: el.scrollHeight > el.clientHeight }
  })
  if (side.capped) expect(side.scrollable).toBe(true)

  await page.goto(server + '/practice?tab=testplan&scenario=solar-quote-testplan')
  await page.waitForTimeout(500)
  await page.locator('.tp-toolbar .btn-primary').click()
  await page.locator('.lab-result-grid .feedback-card .check-item').first().waitFor()
  await page.waitForTimeout(400)
  await (await inspectChecklist(page, '.lab-result-grid .feedback-card'))('Test plan checklist')

  await page.goto(server + '/practice?tab=python&scenario=py-bands')
  await page.waitForTimeout(600)
  await page.locator('.ide-actions .btn-primary').click()
  await page.locator('.python-side .feedback-card .check-item').first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(400)
  await (await inspectChecklist(page, '.python-side .feedback-card'))('Python checklist')

  await page.goto(server + '/practice?tab=flowchart&scenario=solar-quote')
  await page.waitForTimeout(700)
  await page.locator('.flow-action.primary').click()
  await page.locator('.flow-panel-body .check-item').first().waitFor({ timeout: 15000 })
  const flowIssues = await page.evaluate(() => {
    const body = document.querySelector('.flow-panel .flow-panel-body') as HTMLElement
    const br = body.getBoundingClientRect()
    const found: string[] = []
    if (body.scrollWidth > body.clientWidth + 1) found.push('panel body scrolls horizontally')
    for (const el of Array.from(body.querySelectorAll('.check-item'))) {
      const r = el.getBoundingClientRect()
      if (r.left < br.left - 0.5 || r.right > br.right + 0.5) found.push('flow row outside panel')
      if (el.scrollWidth > el.clientWidth + 1) found.push('flow row scrolls horizontally')
      for (const sub of Array.from(el.querySelectorAll('.check-label, .check-detail, .check-hint, span'))) {
        if (getComputedStyle(sub).display !== 'inline' && sub.scrollWidth > sub.clientWidth + 1) found.push('flow text clips: ' + sub.className)
      }
    }
    return found
  })
  expect(flowIssues, 'Flowchart result checklist').toEqual([])
  await page.locator('.flow-panel-head .icon-btn').click()
  await page.locator('.flow-action', { hasText: 'Checks' }).click()
  await page.locator('.flow-panel .live-check').first().waitFor()
  const liveIssues = await page.evaluate(() => {
    const body = document.querySelector('.flow-panel .flow-panel-body') as HTMLElement
    const found: string[] = []
    if (body.scrollWidth > body.clientWidth + 1) found.push('checks panel scrolls horizontally')
    for (const el of Array.from(body.querySelectorAll('.live-check'))) {
      if (el.scrollWidth > el.clientWidth + 1) found.push('live check scrolls horizontally')
    }
    return found
  })
  expect(liveIssues, 'Flowchart checks checklist').toEqual([])
  expect(errors).toEqual([])
})
