import { expect } from '@playwright/test'
import { test } from './atlas'

test('HoldMyHand walks through Unit 4 and Unit 3 with advance controls', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })

  await page.goto(server + '/holdmyhand')
  await page.waitForSelector('.hm-stage')
  await expect(page.getByRole('heading', { name: 'HoldMyHand', exact: true })).toBeVisible()
  await expect(page.locator('.hm-unit-switch button.active')).toContainText('Unit 4')
  await expect(page.locator('.hm-stage h2')).toHaveText('The exam at a glance')
  await expect(page.locator('.hm-next-btn')).toBeVisible()

  const jump = async (index: number) => {
    if (await page.locator('.hm-sidebar').isVisible()) await page.locator('.hm-step-link').nth(index).click()
    else await page.locator('.hm-mobile-select').selectOption(String(index))
    await page.waitForTimeout(250)
  }
  const next = async () => { await page.locator('.hm-next-btn').click(); await page.waitForTimeout(250) }
  const back = async () => { await page.locator('.hm-back-btn').click(); await page.waitForTimeout(250) }

  // Advance and go back through steps; the flowchart animation is present.
  await next()
  await expect(page.locator('.hm-stage h2')).toHaveText('Read the brief like a detective')
  await back()
  await expect(page.locator('.hm-stage h2')).toHaveText('The exam at a glance')
  await jump(2)
  await expect(page.locator('.hm-stage h2')).toHaveText('Build the flowchart in six moves')
  await expect(page.locator('.hm-flow-svg')).toBeVisible()
  await expect(page.locator('.hm-flow-svg')).toContainText('INPUT roof length')
  await expect(page.locator('.hm-flow-svg')).toContainText('OUTPUT itemised quote')
  await expect(page.locator('.hm-flow-svg')).toContainText('END')
  await expect(page.locator('.hm-replay-btn')).toBeVisible()

  // Code step shows the Python pattern card and next/back buttons.
  await jump(6)
  await expect(page.locator('.hm-stage h2')).toContainText('Code 1: inputs and validation')
  await expect(page.locator('.hm-code-card')).toContainText('while True:')
  await expect(page.locator('.hm-code-card')).toContainText('except ValueError:')
  await expect(page.locator('.hm-next-btn')).toBeVisible()
  await expect(page.locator('.hm-back-btn')).toBeVisible()

  // Finish the Unit 4 walkthrough → completion screen with start again / practice.
  await jump(11)
  await expect(page.locator('.hm-next-btn')).toContainText('Finish walkthrough')
  await next()
  await expect(page.locator('.hm-complete')).toContainText('Walkthrough complete')
  await expect(page.locator('.hm-complete')).toContainText('Unit 4')
  await expect(page.locator('.hm-complete .btn-primary')).toContainText('Open Unit 4 practice')
  await page.locator('.hm-complete .btn-secondary').first().click()
  await page.waitForTimeout(250)
  await expect(page.locator('.hm-stage h2')).toHaveText('Submission checklist')

  // Unit 3 tutorial: PID guidance, SMART objectives, Gantt and sponsor email.
  await page.locator('.hm-unit-switch button', { hasText: 'Unit 3' }).click()
  await page.waitForTimeout(300)
  await expect(page.locator('.hm-unit-switch button.active')).toContainText('Unit 3')
  await expect(page.locator('.hm-stage h2')).toHaveText('The exam at a glance')
  await expect(page.locator('.hm-stage')).toContainText('Part A')
  await expect(page.locator('.hm-stage')).toContainText('Part B')
  await jump(3)
  await expect(page.locator('.hm-stage h2')).toHaveText('Write the business case and SMART objectives')
  await expect(page.locator('.hm-stage')).toContainText('What to write')
  await expect(page.locator('.hm-stage')).toContainText('SMART check')
  await expect(page.locator('.hm-smart-tiles')).toContainText('Measurable')
  await jump(6)
  await expect(page.locator('.hm-stage h2')).toHaveText('Build the Gantt chart')
  await expect(page.locator('.hm-gantt-body')).toContainText('Go-live')
  await jump(9)
  await expect(page.locator('.hm-stage h2')).toHaveText('Write the sponsor email')
  await expect(page.locator('.hm-email-card')).toContainText('Final cost')
  await expect(page.locator('.hm-email-card')).toContainText('Success criteria')
  await expect(page.locator('.hm-email-card')).toContainText('Lessons + recommendations')
  await jump(10)
  await expect(page.locator('.hm-next-btn')).toContainText('Finish walkthrough')
  await next()
  await expect(page.locator('.hm-complete')).toContainText('Unit 3')
  await expect(page.locator('.hm-complete .btn-primary')).toContainText('Open Unit 3 practice')

  // No page overflows at this project's width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  expect(errors).toEqual([])
})

test('Flowchart brief is focused on the flowchart and Hint gives a small nudge', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })

  await page.goto(server + '/practice?tab=flowchart&scenario=solar-quote')
  await page.waitForSelector('.flow-studio')
  await page.locator('.flow-action[title="Flowchart brief & key data"]').click()
  const panel = page.locator('.flow-panel-brief')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Flowchart brief')
  await expect(panel).toContainText('Activity 1 · Flowchart')
  await expect(panel).toContainText('Roof limits')
  await expect(panel).toContainText('5–15 m')
  await expect(panel).toContainText('Area bands')
  await expect(panel).toContainText('15–21 m²')
  await expect(panel).toContainText('£5,060')
  await expect(panel).toContainText('Flowchart plan')
  // Focused: no pseudocode, test plan or evaluation tasks from the full paper.
  await expect(panel).not.toContainText('Test plan')
  await expect(panel).not.toContainText('Activity 2')
  await expect(panel).not.toContainText('Pseudocode')

  // Hint from inside the brief opens the small hint popover.
  await panel.getByRole('button', { name: /Give me a small hint/ }).click()
  const hint = page.locator('.flow-hint-pop')
  await expect(hint).toBeVisible()
  await expect(hint).toContainText('Hint')
  await expect(hint).toContainText('A small nudge')
  const first = (await hint.locator('.flow-hint-body').innerText()).trim()
  await hint.getByRole('button', { name: /Another hint/ }).click()
  await expect.poll(async () => (await hint.locator('.flow-hint-body').innerText()).trim()).not.toBe(first)
  await page.keyboard.press('Escape')
  await expect(hint).toBeHidden()

  // Top Hint button opens the same popover; close it with its close button.
  const hintBtn = page.locator('.flow-actions .flow-action[aria-label="Hint"]')
  await hintBtn.click()
  await expect(hint).toBeVisible()
  await hint.getByRole('button', { name: 'Close hint' }).click()
  await expect(hint).toBeHidden()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  expect(errors).toEqual([])
})
