import { useRef } from 'react'
import { ChevronDown, ChevronUp, Check, FileText } from 'lucide-react'
import type { Grade, Imports, Marks, SuggestedMarks } from './types'

function fields(unit: Grade) { return unit.parts || unit.components || [] }

function initial(unit: Grade) {
  if (unit.total_override != null || !fields(unit).some(f => f.mark != null)) return { total: unit.total_override }
  return Object.fromEntries(fields(unit).map(f => [f.key, f.mark]))
}

function fromReport(candidate: SuggestedMarks) {
  return Object.keys(candidate.breakdown).length ? candidate.breakdown : { total: candidate.total }
}

function savedBreakdown(unit: Grade) {
  return Object.fromEntries(fields(unit).map(f => [f.key, f.mark]))
}

function suggestionFor(unit: Grade, imports: Imports) {
  const options = imports.candidates.filter(c => c.unit_id === unit.id)
  if (unit.total == null && options.length === 1 && options[0].confidence >= .9) return fromReport(options[0])
  return undefined
}

// Only send what the learner chose or what a single strong report proposes.
// Never replace a saved mark or a manual edit when more files are imported, and
// never clear a recorded total just because its breakdown was opened and left untouched.
export function proposedMarks(units: Grade[], imports: Imports, edits: Marks): Marks {
  const result: Marks = {}
  for (const unit of units) {
    const edit = edits[unit.id]
    if (edit) {
      const untouched = !('total' in edit) && unit.total_override != null &&
        fields(unit).every(p => (edit[p.key] ?? null) === (p.mark ?? null))
      result[unit.id] = untouched ? { total: unit.total_override } : edit
    } else {
      const suggestion = suggestionFor(unit, imports)
      if (suggestion) result[unit.id] = suggestion
    }
  }
  return result
}

export default function MarksStep({ units, imports, edits, onChange }: {
  units: Grade[]; imports: Imports; edits: Marks; onChange: (marks: Marks) => void
}) {
  // Remember an unsaved breakdown when the learner flips to the total field and back.
  const breakdownDrafts = useRef<Marks>({})
  return (
    <div className="setup-marks">
      {units.map(unit => {
        // Display the learner's own choice first; recorded-total protection happens only when saving.
        const values = (edits[unit.id] || suggestionFor(unit, imports) || initial(unit)) as Record<string, number | null>
        const detail = !('total' in values)
        const options = imports.candidates.filter(c => c.unit_id === unit.id)
        const parts = fields(unit)
        const complete = detail && parts.every(p => values[p.key] != null)
        const sum = parts.reduce((n, p) => n + (values[p.key] || 0), 0)
        const update = (marks: Record<string, number | null>) => onChange({ ...edits, [unit.id]: marks })
        const toggleMode = () => {
          if (detail) {
            const kept = Object.fromEntries(parts.map(p => [p.key, values[p.key] ?? null]))
            breakdownDrafts.current[unit.id] = kept
            update({ total: complete ? Number(sum.toFixed(1)) : unit.total_override })
          } else {
            const remembered = breakdownDrafts.current[unit.id]
            update(remembered && !('total' in remembered) ? remembered : savedBreakdown(unit))
          }
        }
        const markInput = (key: string, name: string, max: number) => (
          <span className="setup-score">
            <input type="number" inputMode="decimal" min={0} max={max} step="0.1" placeholder="–"
              aria-label={name} value={values[key] ?? ''}
              onChange={e => update({ ...values, [key]: e.target.value === '' ? null : Number(e.target.value) })} />
            <span>/ {max}</span>
          </span>
        )
        return (
          <section className={'setup-unit ' + unit.id} key={unit.id}>
            <div className="setup-unit-head">
              <div>
                <h2>{unit.short}</h2>
                <button type="button" className="setup-subtle" aria-expanded={detail} onClick={toggleMode}
                  aria-label={(detail ? 'Use total for ' : 'Enter breakdown for ') + unit.short}>
                  {detail ? <>Use total <ChevronUp size={14} /></> : <>Enter breakdown <ChevronDown size={14} /></>}
                </button>
              </div>
              {detail ? <strong>{complete ? Number(sum.toFixed(1)) : '–'} / {unit.max_marks}</strong> :
                <span className="setup-score">
                  <input type="number" inputMode="decimal" min={0} max={unit.max_marks} step="0.1" placeholder="–"
                    aria-label={unit.short + ' total'} value={values.total ?? ''}
                    onChange={e => update({ total: e.target.value === '' ? null : Number(e.target.value) })} />
                  <span>/ {unit.max_marks}</span>
                </span>}
            </div>
            {detail && <div className="setup-breakdown">
              {parts.map(p => <label key={p.key}>{p.name.split(' · ')[unit.id === 'unit3' ? 0 : 1]}
                {markInput(p.key, unit.short + ' ' + p.name, p.max)}
              </label>)}
            </div>}
            {options.map((candidate, index) => {
              const chosen = JSON.stringify(values) === JSON.stringify(fromReport(candidate))
              return (
                <div className="setup-candidate" key={index}>
                  <FileText size={16} />
                  <span><strong>{candidate.source}</strong>
                    {Math.round(candidate.confidence * 100)}% confidence · {candidate.total == null ? 'Partial breakdown' : candidate.total + '/' + unit.max_marks}
                  </span>
                  <button type="button" className="setup-subtle" onClick={() => update(fromReport(candidate))} disabled={chosen}>
                    {chosen ? <><Check size={14} /> Applied</> : 'Use marks'}
                  </button>
                </div>
              )
            })}
          </section>
        )
      })}
      {imports.files.some(f => f.sort_status === 'confirmed' && f.ext !== 'zip') && !imports.candidates.length &&
        <p className="setup-hint">No clear marks found. Enter them above or upload a text-based report with scores like 42/66.</p>}
    </div>
  )
}
