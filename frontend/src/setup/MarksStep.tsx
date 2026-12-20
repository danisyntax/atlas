import { ChevronDown, ChevronUp, Check, FileText } from 'lucide-react'
import { marksFor } from './marks'
import type { Grade, Imports, MarkDraft, MarkDrafts, Scores } from './types'

export default function MarksStep({ units, imports, edits, onChange }: {
  units: Grade[]; imports: Imports; edits: MarkDrafts; onChange: (marks: MarkDrafts) => void
}) {
  return (
    <div className="setup-marks">
      {units.map(unit => {
        const draft = edits[unit.id]
        const { parts, options, breakdown, expanded, total, useParts, sum } = marksFor(unit, imports, draft)
        const shortName = (name: string) => name.split(' · ')[unit.id === 'unit3' ? 0 : 1]
        const update = (patch: MarkDraft) => onChange({ ...edits, [unit.id]: { ...draft, ...patch } })
        const setTotal = (value: number | null) => update({ expanded: false, edited: 'total', total: value, breakdown })
        // A partial report updates only the indicated fields. Show every retained mark before Finish.
        const setParts = (changes: Scores) => update({
          expanded: true, edited: 'breakdown', breakdown: { ...breakdown, ...changes },
        })
        const markInput = (name: string, max: number, value: number | null, change: (n: number | null) => void) => (
          <span className="setup-score">
            <input type="number" inputMode="decimal" min={0} max={max} step="0.1" placeholder="–"
              aria-label={name} value={value ?? ''}
              onChange={e => change(e.target.value === '' ? null : Number(e.target.value))} />
            <span>/ {max}</span>
          </span>
        )
        return (
          <section className={'setup-unit ' + unit.id} key={unit.id}>
            <div className="setup-unit-head">
              <div>
                <h2>{unit.short}</h2>
                <button type="button" className="setup-subtle" aria-expanded={expanded}
                  onClick={event => {
                    const invalid = event.currentTarget.closest('section')?.querySelector<HTMLInputElement>('input:invalid')
                    if (invalid) invalid.reportValidity()
                    else update({ expanded: !expanded })
                  }}
                  aria-label={(expanded ? 'Use total for ' : 'Enter breakdown for ') + unit.short}>
                  {expanded ? <>Use total <ChevronUp size={14} /></> : <>Enter breakdown <ChevronDown size={14} /></>}
                </button>
              </div>
              {expanded ? <strong>{total ?? '–'} / {unit.max_marks}</strong> :
                markInput(unit.short + ' total', unit.max_marks, total, setTotal)}
            </div>
            {expanded && !useParts && total != null &&
              <p className="setup-hint">Your total stays at {total}/{unit.max_marks} until you edit the breakdown.</p>}
            {!expanded && useParts && total == null && <p className="setup-hint">
              {sum == null ? 'Your partial breakdown will be kept unless you enter a total.'
                : `Leaving this blank uses the breakdown of ${sum}/${unit.max_marks}.`}
            </p>}
            {!expanded && !useParts && draft?.edited === 'breakdown' &&
              <p className="setup-hint">Only the total will be saved. Open the breakdown to save your individual marks.</p>}
            {expanded && <div className="setup-breakdown">
              {parts.map(p => <label key={p.key}>{shortName(p.name)}
                {markInput(unit.short + ' ' + p.name, p.max, breakdown[p.key], value => setParts({ [p.key]: value }))}
              </label>)}
            </div>}
            {options.map((candidate, index) => {
              const reported = parts.filter(p => candidate.breakdown[p.key] != null)
              const chosen = reported.length
                ? useParts && reported.every(p => breakdown[p.key] === candidate.breakdown[p.key])
                : !useParts && total === candidate.total
              return (
                <div className="setup-candidate" key={index}>
                  <FileText size={16} />
                  <span><strong>{candidate.source}</strong>
                    {Math.round(candidate.confidence * 100)}% confidence · {candidate.total == null
                      ? reported.map(p => shortName(p.name) + ' ' + candidate.breakdown[p.key] + '/' + p.max).join(', ')
                      : candidate.total + '/' + unit.max_marks}
                  </span>
                  <button type="button" className="setup-subtle" disabled={chosen}
                    onClick={() => reported.length ? setParts(candidate.breakdown) : setTotal(candidate.total)}>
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
