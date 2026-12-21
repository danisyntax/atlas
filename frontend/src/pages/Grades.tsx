import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowRight, Award, Calendar, Check, ChevronRight, Clock, Info, Loader2, MapPin, RotateCcw, Save,
  SlidersHorizontal, Sparkles, Target, TrendingUp,
} from 'lucide-react'
import { get, put } from '../api'
import type { Grade } from '../setup/types'
import { useToast } from '../components/toast'
import { ErrorState, Progress, Spinner } from '../components/ui'
import { cls, formatDateWithDay, formatTime, unitLabel } from '../utils'

const BOUNDARIES: Record<string, { D: number; M: number; P: number; N: number }> = {
  unit4: { D: 55, M: 41, P: 27, N: 13 },
  unit3: { D: 41, M: 30, P: 20, N: 10 },
}
const MAX_MARKS = { unit3: 66, unit4: 68 } as const
const U4_SCALE: ScaleMark[] = [
  { mark: 0, label: '0' },
  { mark: BOUNDARIES.unit4.P, label: `Pass ${BOUNDARIES.unit4.P}` },
  { mark: BOUNDARIES.unit4.M, label: `Merit ${BOUNDARIES.unit4.M}` },
  { mark: BOUNDARIES.unit4.D, label: `D ${BOUNDARIES.unit4.D}` },
  { mark: MAX_MARKS.unit4, label: String(MAX_MARKS.unit4) },
]
const U3_SCALE: ScaleMark[] = [
  { mark: 0, label: '0' },
  { mark: BOUNDARIES.unit3.P, label: `Pass ${BOUNDARIES.unit3.P}` },
  { mark: BOUNDARIES.unit3.M, label: `Merit ${BOUNDARIES.unit3.M}` },
  { mark: BOUNDARIES.unit3.D, label: `D ${BOUNDARIES.unit3.D}` },
  { mark: 46, label: 'Target 46' },
  { mark: MAX_MARKS.unit3, label: String(MAX_MARKS.unit3) },
]
const SCALE_ROW_HEIGHT = 15
const SCALE_GAP = 8

type ScaleMark = { mark: number; label: string }

/**
 * Grade boundaries drawn at their true place on the 0–max scale.
 * When two labels would touch (narrow screens), the later one drops to the next lane.
 */
function GradeScale({ marks, max }: { marks: ScaleMark[]; max: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [lanes, setLanes] = useState<number[]>(() => marks.map(() => 0))
  const signature = marks.map(m => `${m.mark}:${m.label}`).join('|')

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const measure = () => {
      const width = root.clientWidth
      if (!width) return
      const rows: { left: number; right: number }[][] = []
      const next = Array.from(root.querySelectorAll<HTMLElement>('[data-scale-mark]')).map(el => {
        const pct = Math.max(0, Math.min(100, (Number(el.dataset.scaleMark) / max) * 100))
        const anchor = pct === 0 ? 0 : pct === 100 ? 1 : 0.5
        const left = (pct / 100) * width - el.offsetWidth * anchor
        const right = left + el.offsetWidth
        let lane = 0
        while ((rows[lane] || []).some(r => left < r.right + SCALE_GAP && right > r.left - SCALE_GAP)) lane += 1
        ;(rows[lane] ||= []).push({ left, right })
        return lane
      })
      setLanes(prev => (prev.length === next.length && prev.every((lane, i) => lane === next[i]) ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [max, signature])

  const rowCount = Math.max(1, ...lanes.map(lane => lane + 1))
  return (
    <div ref={ref} className="grade-scale-labels" style={{ height: rowCount * SCALE_ROW_HEIGHT }}>
      {marks.map((m, i) => {
        const pct = Math.max(0, Math.min(100, (m.mark / max) * 100))
        const edge = pct === 0 ? 'start' : pct === 100 ? 'end' : ''
        return (
          <span
            key={m.label}
            data-scale-mark={m.mark}
            className={cls('grade-scale-label', edge)}
            style={{ left: `${pct}%`, top: (lanes[i] || 0) * SCALE_ROW_HEIGHT }}
          >
            {m.label}
          </span>
        )
      })}
    </div>
  )
}
const U3_COMPONENTS: Record<string, { name: string; max: number }[]> = {
  part_a: [
    { name: 'Activity 1 · Project Initiation Document', max: 22 },
    { name: 'Activity 2 · Gantt, resources & cost plan', max: 14 },
  ],
  part_b: [
    { name: 'Activity 3 · Project Checkpoint Report', max: 8 },
    { name: 'Activity 4 · Sponsor email', max: 22 },
  ],
}

function gradeFor(unitId: string, total: number | null): string | null {
  if (total === null || total === undefined) return null
  const b = BOUNDARIES[unitId]
  if (total >= b.D) return 'D'
  if (total >= b.M) return 'M'
  if (total >= b.P) return 'P'
  if (total >= b.N) return 'Near Pass'
  return 'U'
}

function gradeBadge(grade: string | null): string {
  if (!grade) return 'outline'
  if (grade === 'D') return 'green'
  if (grade === 'M') return 'unit4'
  if (grade === 'P') return 'outline'
  if (grade === 'Near Pass') return 'orange'
  return 'red'
}

const RECOMMENDATIONS: Record<string, { action: string; to: string; note: string }> = {
  program: { action: 'Python lab', to: '/practice?tab=python&scenario=py-full', note: 'Validation, one band, quote and save — 24 marks at stake.' },
  evaluation: { action: 'Evaluation module', to: '/learn/u4-evaluation', note: 'Stop narrating; make supported judgements.' },
  pseudocode: { action: 'Pseudocode module', to: '/learn/u4-pseudocode', note: 'Language-agnostic, full calculations, consistent naming.' },
  test_plan: { action: 'Test Plan lab', to: '/practice?tab=testplan&scenario=solar-quote-testplan', note: 'Every band, boundaries and bad data types.' },
  testing: { action: 'Testing evidence module', to: '/learn/u4-testing', note: 'Before → change → after, with real output.' },
  flowchart: { action: 'Flowchart builder', to: '/practice?tab=flowchart&scenario=solar-quote', note: 'Retry loops, labelled exits and all four bands.' },
}

type Scores = Record<string, number | null>

function project(fields: { key: string; mark: number | null }[], draft: Scores, override: number | null) {
  const changed = fields.some(f => draft[f.key] !== f.mark)
  const values = fields.flatMap(f => draft[f.key] == null ? [] : [draft[f.key] as number])
  const sum = values.length ? Number(values.reduce((n, x) => n + x, 0).toFixed(1)) : null
  const useTotal = override != null && !changed
  return { changed, total: useTotal ? override : sum, complete: useTotal || values.length === fields.length }
}

function TotalEntry({ unit, disabled, onSaved }: { unit: Grade; disabled: boolean; onSaved: (grades: any) => void }) {
  const [editing, setEditing] = useState(false)
  const [score, setScore] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      onSaved(await put('/grades/' + unit.id, { total: score === '' ? null : Number(score) }))
      setEditing(false)
      toast(unit.short + ' marks updated')
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'error') }
    finally { setSaving(false) }
  }
  if (!editing) return (
    <div className="grade-hero-foot">
      <span>{unit.total_override == null ? 'Know only your total?' : 'Your reported total takes priority over the breakdown.'}</span>
      <button type="button" disabled={disabled} className="btn btn-secondary btn-sm"
        title={disabled ? 'Save or reset your breakdown preview before changing the total.' : undefined}
        onClick={() => { setScore(String(unit.total_override ?? '')); setEditing(true) }}>
        {unit.total_override == null ? 'Enter' : 'Edit'} {unit.short} total
      </button>
    </div>
  )
  return <form className="grade-hero-foot" onSubmit={save}>
    <input className="input u3-num" type="number" aria-label={unit.short + ' reported total'} autoFocus
      min={0} max={unit.max_marks} step={.1} value={score} onChange={e => setScore(e.target.value)} />
    <span>/ {unit.max_marks}</span>
    <button className="btn btn-secondary btn-sm" type="button" onClick={() => setEditing(false)}>Cancel</button>
    <button className="btn btn-primary btn-sm" disabled={saving || disabled || (!score && unit.total_override == null)}>
      {score ? 'Save total' : 'Use breakdown'}
    </button>
  </form>
}

export default function Grades() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [u4Marks, setU4Marks] = useState<Scores>({})
  const [u3Draft, setU3Draft] = useState<Scores>({})
  const [savingU4, setSavingU4] = useState(false)
  const [savingU3, setSavingU3] = useState(false)

  // When navigated from the sidebar (?unit=unit3|unit4), scope to that unit cleanly.
  // Direct /grades without ?unit= keeps both units visible (preserving existing flows & tests).
  const urlUnit = searchParams.get('unit')
  const scope: 'unit3' | 'unit4' | 'both' = urlUnit === 'unit3' || urlUnit === 'unit4' ? urlUnit : 'both'
  const showU4 = scope === 'both' || scope === 'unit4'
  const showU3 = scope === 'both' || scope === 'unit3'
  const setScope = (nextScope: 'unit3' | 'unit4' | 'both') => {
    const next = new URLSearchParams(searchParams)
    if (nextScope === 'both') next.delete('unit')
    else next.set('unit', nextScope)
    setSearchParams(next, { replace: true })
  }

  const load = useCallback(() => {
    setError('')
    get('/grades').then(d => {
      setData(d)
      for (const unit of d.units as Grade[]) {
        const scores = Object.fromEntries((unit.components || unit.parts || []).map(f => [f.key, f.mark]))
        if (unit.id === 'unit4') setU4Marks(scores)
        else setU3Draft(scores)
      }
    }).catch(e => setError(e.message))
  }, [])

  useEffect(() => { load() }, [load])

  const unit4 = data?.units.find((u: any) => u.id === 'unit4')
  const unit3 = data?.units.find((u: any) => u.id === 'unit3')
  const sessions = data?.sessions || []
  const [nowMs, setNowMs] = useState(Date.now())
  useEffect(() => { const t = window.setInterval(() => setNowMs(Date.now()), 60000); return () => window.clearInterval(t) }, [])

  const { changed: u4Dirty, total: u4Projected, complete: u4Complete } = project(unit4?.components || [], u4Marks, unit4?.total_override)
  const { changed: u3Dirty, total: u3Total, complete: u3Complete } = project(unit3?.parts || [], u3Draft, unit3?.total_override)
  const u4Grade = gradeFor('unit4', u4Complete ? u4Projected : null)
  const u3Grade = gradeFor('unit3', u3Complete ? u3Total : null)

  const setMark = (unit: Grade, key: string, raw: string) => {
    const field = (unit.components || unit.parts || []).find(c => c.key === key)
    if (!field) return
    const value = raw === '' ? null : Math.max(0, Math.min(field.max, Number(raw)))
    const update = unit.id === 'unit4' ? setU4Marks : setU3Draft
    update(prev => ({ ...prev, [key]: value }))
  }

  const saveBreakdown = async (unit: Grade) => {
    const isU4 = unit.id === 'unit4'
    const setSaving = isU4 ? setSavingU4 : setSavingU3
    setSaving(true)
    try {
      setData(await put('/grades/' + unit.id, isU4 ? { components: u4Marks } : u3Draft))
      toast(unit.short + ' breakdown saved')
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save marks', 'error') }
    finally { setSaving(false) }
  }

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data || !unit4 || !unit3) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading grades…</p></div></div></div>

  const lostSorted = unit4.total_override != null ? [] : unit4.components.filter((c: any) => c.mark != null).sort((a: any, b: any) => b.lost - a.lost)
  const visibleSessions = sessions.filter((s: any) => scope === 'both' || s.unit_id === scope)
  const boundaryUnits = scope === 'unit3' ? [unit3] : scope === 'unit4' ? [unit4] : [unit4, unit3]

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">{scope === 'both' ? 'Grades' : `${unitLabel(scope)} · Grades`}</h1>
          <p className="page-sub">
            {scope === 'unit3'
              ? 'Unit 3 (31770H) mock marks, Part A & B breakdown and Distinction target (46/66).'
              : scope === 'unit4'
                ? 'Unit 4 (31771H) marks, activity what-if sliders and Distinction target (55/68).'
                : 'Just Units 3 and 4. Track your real marks, test what-if scenarios, and see exactly where the Distinction marks are hiding.'}
          </p>
        </div>
        <div className="page-actions grades-scope-row">
          <div className="seg seg-sm" role="group" aria-label="Grades unit view">
            <button className={cls(scope === 'unit3' && 'active')} onClick={() => setScope('unit3')}><span className="dot unit3" /> Unit 3</button>
            <button className={cls(scope === 'unit4' && 'active')} onClick={() => setScope('unit4')}><span className="dot unit4" /> Unit 4</button>
            <button className={cls(scope === 'both' && 'active')} onClick={() => setScope('both')}>Both</button>
          </div>
          <span className="chip">
            <Target /> {scope === 'unit3' ? 'Target D: 46/66' : scope === 'unit4' ? 'Target D: 55/68' : 'Targets: 55/68 · 46/66'}
          </span>
        </div>
      </div>

      {visibleSessions.length > 0 && <div className="exam-strip card">
        {visibleSessions.map((s: any) => {
          const past = new Date(s.end_iso).getTime() < nowMs
          const next = new Date(s.start_iso).getTime() > nowMs
          return (
            <div key={s.id} className={cls('exam-strip-item', s.unit_id, past && 'past')}>
              <div className="exam-strip-top">
                <span className={cls('dot', s.unit_id === 'unit3' ? 'unit3' : 'unit4')} />
                <strong>{s.label}</strong>
                <span className="badge outline">{s.code}</span>
              </div>
              <div className="exam-strip-meta"><Calendar size={13} /> {formatDateWithDay(s.date)} {s.date.slice(0, 4)}</div>
              <div className="exam-strip-meta"><Clock size={13} /> {formatTime(s.start_time)} – {formatTime(s.end_time)}{s.room && ' · Room ' + s.room}</div>
            </div>
          )
        })}
      </div>}

      <div className={cls('grade-hero-grid', scope !== 'both' && 'single-unit')}>
        {showU4 && <motion.section className="card grade-hero unit4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div className="grade-hero-head">
            <div>
              <div className="eyebrow">Unit 4 · 31771H</div>
              <h2>Software Design and Development Project</h2>
            </div>
            <span className={cls('badge', gradeBadge(u4Grade))}>{u4Grade || 'Not set'}</span>
          </div>
          <div className="grade-hero-score-row">
            <div className="grade-big">{u4Projected ?? '—'} <small>/ 68</small></div>
            <div className="grade-hero-side">
              {u4Dirty && <span className="badge orange"><SlidersHorizontal size={12} /> What-if preview — not saved</span>}
              <span className="badge green"><Target size={12} /> Distinction target 55</span>
              <div className="grade-gap">{u4Projected === null ? 'Add a total or individual marks to see your grade.' : !u4Complete ? 'Partial score. Add the remaining marks to see your grade.' : u4Projected >= 55 ? `${u4Projected - 55} mark${u4Projected - 55 === 1 ? '' : 's'} above the Distinction boundary` : `${55 - u4Projected} marks to the Distinction boundary (Jun 2026: 55)`}</div>
            </div>
          </div>
          <Progress value={u4Projected ?? 0} max={MAX_MARKS.unit4} marker={BOUNDARIES.unit4.D} height={9} />
          <GradeScale marks={U4_SCALE} max={MAX_MARKS.unit4} />
          <TotalEntry unit={unit4} disabled={u4Dirty || savingU4} onSaved={setData} />
        </motion.section>}

        {showU3 && <motion.section className="card grade-hero unit3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.05 }}>
          <div className="grade-hero-head">
            <div>
              <div className="eyebrow">Unit 3 · 31770H</div>
              <h2>Planning &amp; Management of Computing Projects</h2>
            </div>
            <span className={cls('badge', gradeBadge(u3Grade))}>{u3Grade || 'Not set'}</span>
          </div>
          <div className="grade-hero-score-row">
            <div className="grade-big">{u3Total !== null ? u3Total : '—'} <small>/ 66</small></div>
            <div className="grade-hero-side">
              {u3Dirty && <span className="badge orange"><SlidersHorizontal size={12} /> Unsaved changes</span>}
              <span className="badge green"><Target size={12} /> Safety target 46</span>
              <div className="grade-gap">{u3Total === null ? 'Enter your mock marks or drag the sliders to see your projected grade.' : u3Total >= 46 ? `${u3Total - 46} mark${u3Total - 46 === 1 ? '' : 's'} above the 46 safety target` : `${46 - u3Total} marks to the 46 safety target (D boundary ≈ 40–41)`}</div>
            </div>
          </div>
          <Progress value={u3Total ?? 0} max={MAX_MARKS.unit3} variant="purple" marker={46} height={9} />
          <GradeScale marks={U3_SCALE} max={MAX_MARKS.unit3} />
          <TotalEntry unit={unit3} disabled={u3Dirty || savingU3} onSaved={setData} />
          <div className="u3-inputs">
            <div className="u3-input-row">
              <div className="u3-input-label"><strong>Part A</strong><span>PID + Gantt / resources / cost · 36 marks</span></div>
              <input type="range" min={0} max={36} step={1} value={u3Draft.part_a ?? 0} onChange={(e) => setMark(unit3, 'part_a', e.target.value)} aria-label="Unit 3 Part A mark" />
              <input className="input u3-num" type="number" min={0} max={36} value={u3Draft.part_a ?? ''} onChange={(e) => setMark(unit3, 'part_a', e.target.value)} aria-label="Unit 3 Part A number" />
              <span className="u3-max">/ 36</span>
            </div>
            <div className="u3-input-row">
              <div className="u3-input-label"><strong>Part B</strong><span>Checkpoint report + sponsor email · 30 marks</span></div>
              <input type="range" min={0} max={30} step={1} value={u3Draft.part_b ?? 0} onChange={(e) => setMark(unit3, 'part_b', e.target.value)} aria-label="Unit 3 Part B mark" />
              <input className="input u3-num" type="number" min={0} max={30} value={u3Draft.part_b ?? ''} onChange={(e) => setMark(unit3, 'part_b', e.target.value)} aria-label="Unit 3 Part B number" />
              <span className="u3-max">/ 30</span>
            </div>
          </div>
          <div className="grade-hero-foot">
            <span>{u3Grade ? `Projected grade ${u3Grade}` : 'Add both parts or a total to see your grade.'}</span>
            <button className="btn btn-primary btn-sm" onClick={() => saveBreakdown(unit3)} disabled={!u3Dirty || savingU3}>{savingU3 ? <Loader2 className="spin" /> : <Save />} Save Unit 3 marks</button>
          </div>
        </motion.section>}
      </div>

      <div className={cls('grades-main-grid', scope !== 'both' && 'single-unit')}>
        {showU4 && <div className="stack">
          <section className="card card-pad">
            <div className="card-header">
              <div>
                <h2 className="card-title"><SlidersHorizontal /> Unit 4 breakdown &amp; what-if</h2>
                <div className="card-sub">Try a score before saving. A saved breakdown replaces the reported total.</div>
              </div>
              <div className="grade-actions">
                <button className="btn btn-ghost btn-sm" disabled={!u4Dirty} onClick={() => setU4Marks(Object.fromEntries(unit4.components.map((c: any) => [c.key, c.mark])))}><RotateCcw /> Reset preview</button>
                <button className="btn btn-primary btn-sm" onClick={() => saveBreakdown(unit4)} disabled={!u4Dirty || savingU4}>{savingU4 ? <Loader2 className="spin" /> : <Save />} Save marks</button>
              </div>
            </div>
            <div className="u4-compare">
              <div><span className="eyebrow">Saved score</span><strong>{unit4.total ?? '—'} / 68</strong><small>{unit4.grade || 'Not set'}</small></div>
              <ChevronRight size={18} />
              <div><span className="eyebrow">Your projection</span><strong style={{ color: (u4Projected ?? 0) >= 55 ? 'var(--green)' : 'var(--text)' }}>{u4Projected ?? '—'} / 68</strong><small>{u4Grade || 'Incomplete'} · target 55</small></div>
              <div className="u4-compare-bar"><Progress value={u4Projected ?? 0} max={68} marker={55} height={8} /></div>
            </div>
            <div className="component-list">
              {unit4.components.map((comp: any) => {
                const val = u4Marks[comp.key] ?? 0
                const pct = comp.max ? (val / comp.max) * 100 : 0
                const lost = comp.max - val
                return (
                  <div className="component-row" key={comp.key}>
                    <div className="component-info">
                      <div className="component-name">{comp.name}</div>
                      <div className="component-sub">Saved {comp.mark ?? '—'}/{comp.max} · {u4Marks[comp.key] == null ? 'No mark entered' : lost > 0 ? `${lost} mark${lost === 1 ? '' : 's'} still on the table` : 'full marks'}</div>
                    </div>
                    <div className="component-bar">
                      <div className="progress"><span style={{ width: `${pct}%`, background: pct < 40 ? 'linear-gradient(90deg,#ffb340,#e08600)' : undefined }} /></div>
                    </div>
                    <input className="component-range" type="range" min={0} max={comp.max} step={1} value={val} onChange={(e) => setMark(unit4, comp.key, e.target.value)} aria-label={`${comp.name} mark`} />
                    <div className="component-number"><input className="input input-sm" type="number" min={0} max={comp.max} step={1} value={u4Marks[comp.key] ?? ''} onChange={(e) => setMark(unit4, comp.key, e.target.value)} aria-label={`${comp.name} numeric mark`} /><span>/ {comp.max}</span></div>
                  </div>
                )
              })}
            </div>
            <div className="grade-note"><Info size={14} /> Grade labels use the latest June 2026 boundaries. “Secure Distinction” targets the highest recent boundary: 55/68 for Unit 4, 46/66 for Unit 3.</div>
          </section>

          <section className="card card-pad">
            <div className="card-header">
              <div>
                <h2 className="card-title"><Target /> Where your marks are hiding</h2>
                <div className="card-sub">Ordered by the marks currently lost in Unit 4. Each link opens the exact tool to win them back.</div>
              </div>
            </div>
            <div className="recommend-list">
              {!lostSorted.length && <p className="card-sub">Save marks for individual activities to get practice suggestions.</p>}
              {lostSorted.map((c: any) => {
                const rec = RECOMMENDATIONS[c.key]
                return (
                  <button key={c.key} className={cls('recommend-row', c.lost === 0 && 'done')} onClick={() => rec && navigate(rec.to)} disabled={!rec || c.lost === 0}>
                    <div className={cls('recommend-lost', c.lost >= 8 ? 'high' : c.lost >= 4 ? 'mid' : 'low')}>{c.lost > 0 ? `+${c.lost}` : <Check size={15} />}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{c.name.replace(/^Activity \d+ · /, '')}</strong>
                      <small>{rec?.note}</small>
                    </div>
                    {rec && c.lost > 0 && <span className="recommend-action">{rec.action} <ArrowRight size={14} /></span>}
                  </button>
                )
              })}
            </div>
          </section>
        </div>}

        <aside className="stack">
          {showU3 && <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><Award /> Unit 3 mark map</h2><span className="card-sub">66 marks</span></div>
            <div className="u3-mark-map">
              <div className="u3-part-card purple">
                <div className="u3-part-head"><strong>Part A</strong><span>36 marks · 3 hours</span></div>
                {U3_COMPONENTS.part_a.map((c) => <div key={c.name} className="u3-part-row"><span>{c.name}</span><b>{c.max}</b></div>)}
              </div>
              <div className="u3-part-card blue">
                <div className="u3-part-head"><strong>Part B</strong><span>30 marks · 2 hours</span></div>
                {U3_COMPONENTS.part_b.map((c) => <div key={c.name} className="u3-part-row"><span>{c.name}</span><b>{c.max}</b></div>)}
              </div>
            </div>
            <div className="u3-quick-links">
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/learn/u3-pid')}>Relearn PID</button>
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/learn/u3-plans')}>Gantt &amp; costs</button>
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/learn/u3-checkpoint')}>Checkpoint</button>
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/learn/u3-email')}>Sponsor email</button>
            </div>
          </section>}

          <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><Sparkles /> Recent boundary history</h2></div>
            {boundaryUnits.map((u: any) => (
              <div key={u.id} className="boundary-block">
                <div className="boundary-title"><span className={cls('dot', u.id === 'unit3' ? 'unit3' : 'unit4')} /> {u.short} · {u.max_marks} marks <span className="badge green" style={{ marginLeft: 'auto' }}>Target D {u.target_distinction}</span></div>
                <table className="boundary-table">
                  <thead><tr><th>Series</th><th>D</th><th>M</th><th>P</th><th>N</th></tr></thead>
                  <tbody>
                    {u.boundaries.map((b: any) => (
                      <tr key={b.series}><td>{b.series}</td><td><strong>{b.D}</strong></td><td>{b.M}</td><td>{b.P}</td><td>{b.N}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <div className="grade-note" style={{ marginTop: 12 }}><Info size={14} /> Boundaries change each series. The safe Distinction targets build in a buffer above recent thresholds.</div>
          </section>

          <section className="card card-pad next-exam-card">
            <div className="card-header"><h2 className="card-title"><Clock /> Next exam session</h2></div>
            {(() => {
              const next = visibleSessions.find((s: any) => new Date(s.end_iso).getTime() >= nowMs)
              if (!next) return <button className="btn btn-secondary btn-sm" onClick={() => navigate('/settings#sessions')}>{visibleSessions.length ? 'Update schedule' : 'Add exam dates'}</button>
              const days = Math.max(0, Math.ceil((new Date(next.start_iso).getTime() - nowMs) / 86400000))
              return (
                <>
                  <div className="next-exam-title">{next.label}</div>
                  <div className="next-exam-meta"><Calendar size={14} /> {formatDateWithDay(next.date)} {next.date.slice(0, 4)} · {formatTime(next.start_time)}–{formatTime(next.end_time)}</div>
                  <div className="next-exam-meta"><MapPin size={14} /> {next.room && 'Room ' + next.room + ' · '}{next.part}</div>
                  <div className="next-exam-days">{days} <small>day{days === 1 ? '' : 's'} to go</small></div>
                  <button className="btn btn-secondary btn-sm btn-block" onClick={() => navigate('/')}>Open today’s plan <ArrowRight /></button>
                </>
              )
            })()}
          </section>
        </aside>
      </div>
    </div>
  )
}
