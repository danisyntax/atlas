import React, { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ScrollText } from 'lucide-react'
import { InlineText } from '../components/ui'
import { cls } from '../utils'
import './exam-paper.css'

export type PaperBlock =
  | { kind: 'p'; text: string }
  | { kind: 'boldp'; text: string }
  | { kind: 'italicp'; text: string }
  | { kind: 'subheading'; text: string }
  | { kind: 'bullets'; items: { text: string; depth?: number }[] }
  | { kind: 'table'; headers: string[]; rows: string[][]; note?: string }
  | { kind: 'box'; blocks: PaperBlock[] }

export interface PaperSaveLine {
  text: string
  files: string[]
}

export interface PaperActivity {
  number: number
  title?: string
  marks: number
  advised: string
  blocks: PaperBlock[]
  save?: PaperSaveLine[]
}

export interface PaperOutcomes {
  intro: PaperBlock[]
  items: { label: string; text: string }[]
  outro: PaperBlock[]
}

export interface PaperBooklet {
  unit?: string
  part: string
  paper_ref: string
  paper_code?: string
  qualification: string
  subject: string
  title: string
  series?: string
  window: string
  hours: string
  required: string[]
  total_marks: number
  instructions: string[]
  information_line: string
  learner_instructions: string[]
  set_task_intro?: PaperBlock[]
  outcomes: PaperOutcomes
  brief: PaperBlock[]
  information: PaperBlock[]
  activities: PaperActivity[]
  total_label: string
  variant_note?: string
  copyright_year?: string
}

export interface Unit3Paper {
  unit: 'unit3'
  paper_ref: string
  qualification: string
  subject: string
  title: string
  series?: string
  parts: PaperBooklet[]
}

type PageKind = 'cover' | 'instructions' | 'outcomes' | 'brief' | 'information' | 'settask'

interface PaperPage {
  key: string
  label: string
  kind: PageKind
  booklet: PaperBooklet
  partPrefix?: string
  pageNo: number
  displayNo: number
  isLast: boolean
  activities?: PaperActivity[]
  showTotal?: boolean
  continued?: boolean
  mergedInfo?: boolean
}

function Block({ block }: { block: PaperBlock }) {
  if (block.kind === 'p') return <p className="ep-p"><InlineText text={block.text} /></p>
  if (block.kind === 'boldp') return <p className="ep-p ep-bold"><InlineText text={block.text} /></p>
  if (block.kind === 'italicp') return <p className="ep-p ep-italic"><InlineText text={block.text} /></p>
  if (block.kind === 'subheading') return <h3 className="ep-subhead"><InlineText text={block.text} /></h3>
  if (block.kind === 'box') {
    return <div className="ep-brief-box"><Blocks blocks={block.blocks} /></div>
  }
  if (block.kind === 'bullets') {
    return (
      <ul className="ep-list">
        {block.items.map((item, i) => (
          <li key={i} className={cls(item.depth ? 'ep-nested' : '')}><InlineText text={item.text} /></li>
        ))}
      </ul>
    )
  }
  return (
    <div className="ep-table-wrap">
      <table className="ep-table">
        <thead>
          <tr>{block.headers.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((row, ri) => (
            <tr key={ri}>{row.map((cell, ci) => <td key={ci}><InlineText text={cell} /></td>)}</tr>
          ))}
        </tbody>
      </table>
      {block.note && <p className="ep-table-note">{block.note}</p>}
    </div>
  )
}

function Blocks({ blocks }: { blocks?: PaperBlock[] }) {
  return <>{ (blocks || []).map((b, i) => <Block key={i} block={b} />) }</>
}

function Barcode({ code }: { code: string }) {
  const chars = code.replace(/[^A-Za-z0-9]/g, '').split('')
  return (
    <div className="ep-barcode" aria-hidden="true">
      <div className="ep-barcode-bars" />
      <div className="ep-barcode-code">{chars.join(' ')}</div>
    </div>
  )
}

function CoverPage({ b }: { b: PaperBooklet }) {
  const code = b.paper_code || b.paper_ref
  const year = b.copyright_year || '2026'
  const isUnit3 = /^Part\s+[AB]\b/.test(b.part || '')
  return (
    <div className={cls('ep-cover-page', isUnit3 && 'ep-cover-u3')}>
      <div className="ep-cover-box">
        <div className="ep-qualification">{b.qualification}</div>
        <div className="ep-window-box">
          <strong>Window for supervised period:</strong>
          <strong>{b.window}</strong>
        </div>
        <div className="ep-cover-row">
          <div className="ep-hours">
            <strong>Supervised hours</strong>
            <span>{b.hours}</span>
          </div>
          <div className="ep-ref-wrap">
            <div className="ep-ref-label">Paper<br />reference</div>
            <div className="ep-ref-code">{b.paper_ref}</div>
          </div>
        </div>
        <div className="ep-title-box">
          <div className="ep-subject">{b.subject}</div>
          <div className="ep-unit-title">{b.title}</div>
          <div className="ep-part">{b.part}</div>
        </div>
        <div className="ep-have-box">
          <strong>You must have:</strong>
          {b.required.map((req, i) => <span key={i}>{req}</span>)}
        </div>
      </div>
      <div className="ep-cover-notes">
        <h2 className="ep-cover-heading">Instructions</h2>
        <ul className="ep-cover-list">
          {b.instructions.map((line, i) => <li key={i}><InlineText text={line} /></li>)}
        </ul>
        <h2 className="ep-cover-heading ep-cover-info-heading">Information</h2>
        <ul className="ep-cover-list">
          <li>{b.information_line}</li>
        </ul>
      </div>
      <div className="ep-cover-turn">Turn over <i className="ep-turn-arrow" /></div>
      <footer className="ep-cover-footer">
        <div className="ep-cover-copy">
          <strong>{code}</strong>
          <span>©{year} Pearson Education Ltd.</span>
          <span>1/1/1/1</span>
        </div>
        <Barcode code={code} />
        <div className="ep-pearson">
          <span className="ep-pearson-mark">P</span>
          <span className="ep-pearson-word">Pearson</span>
        </div>
      </footer>
    </div>
  )
}

function PageBody({ page }: { page: PaperPage }) {
  const b = page.booklet
  const isUnit3 = !!page.partPrefix
  if (page.kind === 'cover') return <CoverPage b={b} />

  if (page.kind === 'instructions') {
    return (
      <>
        <h2 className="ep-heading">Instructions for Learners</h2>
        <ul className="ep-list">
          {b.learner_instructions.map((line, i) => <li key={i}><InlineText text={line} /></li>)}
        </ul>
      </>
    )
  }

  if (page.kind === 'outcomes') {
    const o = b.outcomes
    return (
      <>
        <h2 className="ep-heading">Outcomes for Submission</h2>
        <Blocks blocks={o.intro} />
        <div className="ep-outcomes-list">
          {o.items.map((it, i) => (
            <div className="ep-outcome-item" key={i}>
              <strong>{it.label}:</strong>
              <span>{it.text}</span>
            </div>
          ))}
        </div>
        <Blocks blocks={o.outro} />
      </>
    )
  }

  if (page.kind === 'brief') {
    return (
      <>
        <h2 className="ep-heading ep-heading-center">Set Task Brief</h2>
        <Blocks blocks={b.brief} />
        {page.mergedInfo && (
          <>
            <h2 className="ep-heading ep-info-heading">Information</h2>
            <Blocks blocks={b.information} />
          </>
        )}
      </>
    )
  }

  if (page.kind === 'information') {
    return (
      <>
        <h2 className="ep-heading">Information</h2>
        <Blocks blocks={b.information} />
      </>
    )
  }

  const activities = page.activities || []
  const setTaskHeading = isUnit3 ? `${b.part} Set Task` : 'Set Task'
  return (
    <>
      {!page.continued && (
        <>
          <h2 className="ep-heading ep-heading-center">{setTaskHeading}</h2>
          {b.set_task_intro?.length ? <Blocks blocks={b.set_task_intro} /> : (
            <>
              <p className="ep-p ep-bold">You must complete ALL activities within the set task.</p>
              <p className="ep-p ep-bold">Produce your documents using a computer.</p>
              <p className="ep-p ep-bold">Save your documents in your folder ready for submission using the formats and naming conventions indicated.</p>
            </>
          )}
        </>
      )}
      {activities.map((act) => (
        <section className="ep-activity" key={act.number}>
          {act.title && <h3 className="ep-activity-lead">{act.title}</h3>}
          <h3 className="ep-activity-title">Activity {act.number}</h3>
          <Blocks blocks={act.blocks} />
          {(act.save || []).map((save, si) => (
            <div className="ep-save" key={si}>
              <p className="ep-p ep-save-text">{save.text}</p>
              {save.files.map((file, fi) => <p className="ep-filename" key={fi}>{file}</p>)}
            </div>
          ))}
          <p className="ep-p ep-advised">You are advised to spend {act.advised} on this activity.</p>
          <p className="ep-activity-marks">(Total for Activity {act.number} = {act.marks} marks)</p>
        </section>
      ))}
      {page.showTotal && <p className="ep-total">{b.total_label}</p>}
    </>
  )
}

function buildPages(unit: 'unit4' | 'unit3', paper4?: PaperBooklet, paper3?: Unit3Paper): PaperPage[] {
  if (unit === 'unit3' && paper3?.parts?.length) {
    const pages: Omit<PaperPage, 'pageNo' | 'displayNo' | 'isLast' | 'key'>[] = []
    for (const part of paper3.parts) {
      const prefix = `${part.part} · `
      pages.push(
        { label: `${part.part} cover`, kind: 'cover', booklet: part, partPrefix: prefix },
        { label: `${part.part} Set Task Brief & Information`, kind: 'brief', booklet: part, partPrefix: prefix, mergedInfo: true },
        { label: `${part.part} Set Task`, kind: 'settask', booklet: part, partPrefix: prefix, activities: part.activities, showTotal: true },
      )
    }
    const displayNos = [1, 5, 10, 1, 5, 6]
    return pages.map((p, i) => ({
      ...p,
      key: `${p.partPrefix}-${p.kind}`,
      pageNo: i + 1,
      displayNo: displayNos[i] ?? i + 1,
      isLast: i === pages.length - 1,
    }))
  }
  if (!paper4) return []
  const u4Pages: Omit<PaperPage, 'pageNo' | 'displayNo' | 'isLast' | 'key'>[] = [
    { label: 'Cover', kind: 'cover', booklet: paper4 },
    { label: 'Instructions for Learners', kind: 'instructions', booklet: paper4 },
    { label: 'Outcomes for Submission', kind: 'outcomes', booklet: paper4 },
    { label: 'Set Task Brief', kind: 'brief', booklet: paper4 },
    { label: 'Information', kind: 'information', booklet: paper4 },
    { label: 'Set Task · Activities 1–3', kind: 'settask', booklet: paper4, activities: paper4.activities.slice(0, 3) },
    { label: 'Set Task · Activities 4–5', kind: 'settask', booklet: paper4, activities: paper4.activities.slice(3), continued: true, showTotal: true },
  ]
  const u4Nos = [1, 4, 5, 6, 7, 8, 9]
  return u4Pages.map((p, i) => ({
    ...p,
    key: `${p.kind}-${i}`,
    pageNo: i + 1,
    displayNo: u4Nos[i] ?? i + 1,
    isLast: i === u4Pages.length - 1,
  }))
}

export default function ExamPaperView({ unit, paper4, paper3 }: { unit: 'unit4' | 'unit3'; paper4?: PaperBooklet; paper3?: Unit3Paper }) {
  const pages = useMemo(() => buildPages(unit, paper4, paper3), [unit, paper4, paper3])
  const [index, setIndex] = useState(0)

  useEffect(() => { setIndex(0) }, [unit, paper4, paper3])

  if (!pages.length) return null
  const safeIndex = Math.min(index, pages.length - 1)
  const page = pages[safeIndex]
  const b = page.booklet
  const code = b.paper_code || b.paper_ref
  const isCover = page.kind === 'cover'
  const odd = page.displayNo % 2 === 1

  return (
    <div className="exam-paper-viewer">
      <div className="exam-paper-toolbar">
        <div className="exam-paper-toolbar-title">
          <ScrollText size={15} />
          <div>
            <strong>{unit === 'unit4' ? 'Unit 4 · 31771H' : `Unit 3 · 31770H · ${b.part}`}</strong>
            <span>{page.partPrefix ? page.label.replace(page.partPrefix, '') : page.label}</span>
          </div>
        </div>
        <div className="exam-paper-pager">
          <button
            type="button"
            className="exam-paper-pager-btn"
            onClick={() => setIndex(Math.max(0, safeIndex - 1))}
            disabled={safeIndex === 0}
            aria-label="Previous paper page"
          >
            <ChevronLeft size={17} />
          </button>
          <select
            className="exam-paper-page-select"
            value={safeIndex}
            onChange={(e) => setIndex(Number(e.target.value))}
            aria-label="Paper page"
          >
            {pages.map((p, i) => (
              <option key={p.key} value={i}>{i + 1}. {p.label}</option>
            ))}
          </select>
          <span className="exam-paper-page-count" aria-live="polite">{safeIndex + 1} / {pages.length}</span>
          <button
            type="button"
            className="exam-paper-pager-btn"
            onClick={() => setIndex(Math.min(pages.length - 1, safeIndex + 1))}
            disabled={safeIndex === pages.length - 1}
            aria-label="Next paper page"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <div className="exam-paper-stage">
        <article className={cls('ep-sheet', isCover ? 'ep-sheet-cover' : 'ep-sheet-content')} aria-label={`${b.subject} ${b.title} ${b.part} — ${page.label}`}>
          {isCover ? <CoverPage b={b} /> : (
            <>
              <div className="ep-frame">
                <div className="ep-content">
                  <PageBody page={page} />
                </div>
              </div>
              <footer className={cls('ep-footer', odd && 'ep-footer-odd')}>
                {odd ? (
                  <>
                    <span className="ep-code">{code}</span>
                    <span className="ep-page-num">{page.displayNo}</span>
                    <span className="ep-turn">Turn over <i className="ep-turn-arrow" /></span>
                  </>
                ) : (
                  <>
                    <span className="ep-page-num">{page.displayNo}</span>
                    <span className="ep-code">{code}</span>
                  </>
                )}
              </footer>
            </>
          )}
        </article>
      </div>
    </div>
  )
}
