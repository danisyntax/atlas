import { expect } from '@playwright/test'
import { test } from './atlas'
import fs from 'node:fs'
import path from 'node:path'

test('past exam papers live in their own Library section and look like real booklets', async ({ page, server }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text()) })
  await page.request.post(server + '/api/setup/finish', { data: { marks: {} } })

  // Upload the bundled Unit 3 mock paper pack: the inner PDF is a genuine past paper,
  // so it must be filed under Exam papers rather than Unit 3 materials.
  const zipName = 'Unit3_Mock_Paper_Jan2023.zip'
  const zip = fs.readFileSync(path.resolve('../seed_assets', zipName))
  const created = await page.request.post(server + '/api/library/packs', { data: { name: zipName, kind: 'upload' } })
  const packId = (await created.json()).pack.id
  const uploaded = await page.request.post(`${server}/api/library/packs/${packId}/files`, {
    multipart: { file: { name: zipName, mimeType: 'application/zip', buffer: zip }, rel_path: zipName },
  })
  expect(uploaded.ok()).toBeTruthy()
  expect((await page.request.post(`${server}/api/library/packs/${packId}/finalize`)).ok()).toBeTruthy()

  const exams = (await (await page.request.get(server + '/api/library/files?unit=exams')).json()).files
  expect(exams.length).toBe(1)
  expect(exams[0].name).toContain('31770H')
  expect(exams[0].doc_type).toBe('Past exam paper')
  const unit3 = (await (await page.request.get(server + '/api/library/files?unit=unit3')).json()).files
  expect(unit3.some((f: any) => f.name.includes('31770H') && f.doc_type === 'Past exam paper')).toBe(false)

  await page.goto(server + '/library?filter=exams')
  await page.waitForSelector('.file-row')
  const sidebar = page.locator('.finder-sidebar')
  if (await sidebar.isVisible()) {
    await expect(sidebar.getByRole('button', { name: /Exam papers/ })).toBeVisible()
    await expect(sidebar.getByRole('button', { name: /Exam papers/ })).toContainText('1')
  } else {
    await expect(page.locator('.finder-mobile-rails').getByRole('button', { name: /Exam papers/ })).toBeVisible()
  }
  await expect(page.locator('.finder-banner.exam')).toContainText('Past exam papers')
  await expect(page.locator('.finder-folder-head')).toContainText('Unit 3 past papers')
  const row = page.locator('.file-row').first()
  await expect(row).toContainText('Unit 3 past papers')
  await expect(row).toContainText('Exam papers')
  // Open the preview: it should carry the Exam papers location and topic.
  await row.locator('.file-row-name').click()
  await expect(page.getByRole('dialog')).toContainText('Past exam paper')
  await expect(page.getByRole('dialog')).toContainText('Exam papers')
  await expect(page.getByRole('dialog').locator('.preview-fields input').nth(1)).toHaveValue('January 2023')
  await page.keyboard.press('Escape')
  const libOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(libOverflow).toBeLessThanOrEqual(1)

  // Generated exam papers open as realistic Pearson-style booklets.
  await page.goto(server + '/practice?tab=exam')
  await page.waitForSelector('.exam-hero .btn-primary')
  await page.locator('.exam-hero .btn-primary').click()
  await page.waitForSelector('.generated-paper')
  const card = page.locator('.generated-paper').first()
  await expect(card.locator('.ep-sheet')).toContainText('Pearson BTEC Level 3 Nationals Extended Diploma')
  await expect(card.locator('.ep-sheet')).toContainText('Window for supervised period:')
  await expect(card.locator('.ep-sheet')).toContainText('31771H')
  await expect(card.locator('.ep-sheet')).toContainText('UNIT 4: Software Design and Development Project')
  await expect(card.locator('.ep-sheet')).toContainText('Testplan.rtf')
  await expect(card.locator('.ep-sheet')).toContainText('The total mark for this paper is 68.')
  const select = card.locator('.exam-paper-page-select')
  await expect(select.locator('option')).toHaveCount(7)
  await select.selectOption({ label: '5. Information' })
  await expect(card.locator('.ep-sheet')).toContainText('Information')
  await select.selectOption({ label: '6. Set Task · Activities 1–3' })
  await expect(card.locator('.ep-sheet')).toContainText('Activity 1')
  await expect(card.locator('.ep-sheet')).toContainText('Total for Activity 1 = 10 marks')
  await select.selectOption({ label: '7. Set Task · Activities 4–5' })
  await expect(card.locator('.ep-sheet')).toContainText('Activity 4')
  await expect(card.locator('.ep-sheet')).toContainText('TOTAL FOR TASK = 68 MARKS')
  await expect(card.getByRole('button', { name: /Open Flowchart builder/ })).toBeVisible()

  // Switch to the Unit 3 booklet: Part A and Part B covers, 31770H and 66 marks total.
  await card.getByRole('tab', { name: /Unit 3/ }).click()
  await expect(card.locator('.ep-sheet')).toContainText('UNIT 3: Planning and Management of Computing Projects')
  await expect(card.locator('.ep-sheet')).toContainText('Part A')
  await expect(card.locator('.ep-sheet')).toContainText('31770H')
  await expect(card.locator('.ep-sheet')).toContainText('Project_Initiation_Document.rtf')
  await expect(card.locator('.ep-sheet')).toContainText('The total mark for this paper is 36.')
  const u3Select = card.locator('.exam-paper-page-select')
  await expect(u3Select.locator('option')).toHaveCount(6)
  await u3Select.selectOption({ label: '4. Part B cover' })
  await expect(card.locator('.ep-sheet')).toContainText('Part B')
  await expect(card.locator('.ep-sheet')).toContainText('Project_Checkpoint_Report.rtf')
  await expect(card.locator('.ep-sheet')).toContainText('Email.rtf')
  await expect(card.locator('.ep-sheet')).toContainText('The total mark for this paper is 30.')

  // Nothing overflows the viewport or the paper viewer at any project width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  const fits = await page.evaluate(() => {
    const sheet = document.querySelector('.generated-paper .ep-sheet')!.getBoundingClientRect()
    const viewer = document.querySelector('.generated-paper .exam-paper-viewer')!.getBoundingClientRect()
    return sheet.left >= viewer.left - 0.5 && sheet.right <= viewer.right + 0.5
  })
  expect(fits).toBeTruthy()
  expect(errors).toEqual([])
})
