import type { Grade, Imports, MarkDraft, MarkDrafts, MarkField, Scores, SuggestedMarks, Unit } from './types'

function automaticReport(options: SuggestedMarks[], parts: MarkField[]) {
  if (options.length !== 1 || options[0].confidence < .9) return
  const candidate = options[0]
  if (candidate.total != null || parts.every(p => candidate.breakdown[p.key] != null)) return candidate
}

// Opening a view is independent of editing it. Only an edit or a single strong
// suggestion on an empty unit should cause Finish to write anything.
export function marksFor(unit: Grade, imports: Imports, draft: MarkDraft = {}) {
  const parts = unit.parts ?? unit.components ?? []
  const saved = Object.fromEntries(parts.map(p => [p.key, p.mark]))
  const options = imports.candidates.filter(c => c.unit_id === unit.id &&
    (c.total != null || parts.some(p => c.breakdown[p.key] != null)))
  const auto = !draft.edited && unit.total == null ? automaticReport(options, parts) : undefined

  const breakdown: Scores = draft.breakdown ?? { ...saved, ...auto?.breakdown }
  const complete = parts.every(p => breakdown[p.key] != null)
  const sum = complete ? Number(parts.reduce((n, p) => n + (breakdown[p.key] ?? 0), 0).toFixed(1)) : null
  const reported = draft.total !== undefined ? draft.total : auto?.total ?? unit.total_override
  const hasParts = parts.some(p => breakdown[p.key] != null)
  const preferParts = auto ? complete : reported == null && hasParts
  const fromParts = draft.edited === 'breakdown' || (!draft.edited && preferParts)
  const expanded = draft.expanded ?? fromParts

  // A blank total falls back to the individual scores, as on the Grades page.
  // "Use total" can convert an edited breakdown only when a total is available.
  const restoring = draft.edited === 'total' && reported == null && hasParts
  const convert = draft.edited === 'breakdown' && !expanded && (complete || reported != null)
  const useParts = restoring || (fromParts && !convert)
  const total = expanded && useParts ? sum : fromParts ? sum ?? reported : reported
  const values = useParts ? breakdown : { total }
  const change = draft.edited || auto ? values : undefined
  return { parts, options, breakdown, expanded, total, useParts, sum, change }
}

export function proposedMarks(units: Grade[], imports: Imports, drafts: MarkDrafts) {
  const marks: Partial<Record<Unit, Scores>> = {}
  for (const unit of units) {
    const { change } = marksFor(unit, imports, drafts[unit.id])
    if (change) marks[unit.id] = change
  }
  return marks
}
