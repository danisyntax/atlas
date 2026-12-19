import React from 'react'
import { BookOpenCheck, ChevronDown, ListChecks, Sparkles, Target } from 'lucide-react'
import { InlineText } from './ui'
import { gbp } from '../utils'

interface Band { label: string; panels: number; power: number; install: number; total: number; example?: string }
interface Task { label: string; marks?: number; prompt: string }
export interface ExamBrief {
  title?: string
  context?: string
  key_facts?: string[]
  bands?: Band[]
  tasks?: Task[]
  mark_scheme?: string[]
}

function fmtPower(p: number): string {
  return Number.isInteger(p) ? String(p) : String(p)
}

export default function ScenarioBrief({ exam, compact = false, hideMarkScheme = false }: { exam?: ExamBrief | null; compact?: boolean; hideMarkScheme?: boolean }) {
  if (!exam) return null
  const facts = exam.key_facts || []
  const bands = exam.bands || []
  const tasks = exam.tasks || []
  const ms = exam.mark_scheme || []
  return (
    <div className={`scenario-brief ${compact ? 'compact' : ''}`}>
      {exam.context && <p className="sb-context"><InlineText text={exam.context} /></p>}
      {facts.length > 0 && (
        <div className="sb-facts" role="list" aria-label="Key information">
          {facts.map((f, i) => (
            <div className="sb-fact" role="listitem" key={i}>
              <span className="sb-fact-mark" aria-hidden />
              <span><InlineText text={f} /></span>
            </div>
          ))}
        </div>
      )}
      {bands.length > 0 && (
        <div className="sb-bands" aria-label="Data table">
          {bands.map((b) => (
            <div className="sb-band" key={b.label}>
              <div className="sb-band-top"><Target size={13} /><strong>{b.label}</strong></div>
              <div className="sb-band-grid">
                <span><b>{b.panels}</b> panels</span>
                <span><b>{fmtPower(b.power)} kW</b></span>
                <span>Install <b>{gbp(b.install)}</b></span>
                <span className="sb-band-total">Total <b>{gbp(b.total)}</b></span>
              </div>
              {b.example && <div className="sb-band-example">{b.example}</div>}
            </div>
          ))}
        </div>
      )}
      {tasks.length > 0 && (
        <div className="sb-tasks">
          <div className="sb-section-label"><ListChecks size={13} /> What the examiner asks</div>
          {tasks.map((t, i) => (
            <div className="sb-task" key={i}>
              <div className="sb-task-head">
                <span className="sb-task-num">{i + 1}</span>
                <strong>{t.label}</strong>
                {t.marks !== undefined && <span className="badge unit4 sb-marks">{t.marks} marks</span>}
              </div>
              <p><InlineText text={t.prompt} /></p>
            </div>
          ))}
        </div>
      )}
      {!hideMarkScheme && ms.length > 0 && (
        <details className="sb-ms">
          <summary><span><BookOpenCheck size={14} /> Mark scheme &amp; examiner notes</span><ChevronDown size={15} className="sb-ms-chev" /></summary>
          <ul>
            {ms.map((line, i) => <li key={i}><InlineText text={line} /></li>)}
          </ul>
        </details>
      )}
    </div>
  )
}
