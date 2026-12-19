import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowRight, Award, Calendar, Check, ChevronRight, Clock, Info, Loader2, MapPin, RotateCcw, Save,
  SlidersHorizontal, Sparkles, Target, TrendingUp,
} from 'lucide-react'
import { get, put } from '../api'
import { useToast } from '../components/toast'
import { ErrorState, Progress, Spinner } from '../components/ui'
import { cls, formatDateWithDay, formatTime, unitLabel } from '../utils'

const BOUNDARIES: Record<string, { D: number; M: number; P: number; N: number }> = {
  unit4: { D: 55, M: 41, P: 27, N: 13 },
  unit3: { D: 41, M: 30, P: 20, N: 10 },
}
const U4_BASELINE: Record<string, number> = { flowchart: 7, pseudocode: 3, test_plan: 0, program: 8, testing: 2, evaluation: 4 }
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

export default function Grades() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [u4Marks, setU4Marks] = useState<Record<string, number>>({})
  const [u3Draft, setU3Draft] = useState<{ part_a: number; part_b: number; touched: boolean }>({ part_a: 0, part_b: 0, touched: false })
  const [savingU4, setSavingU4] = useState(false)
  const [savingU3, setSavingU3] = useState(false)

  const load = useCallback(() => {
    setError('')
    get('/grades').then((d) => {
      setData(d)
      const u4 = d.units.find((u: any) => u.id === 'unit4')
      const marks: Record<string, number> = {}
      u4.components.forEach((c: any) => { marks[c.key] = c.mark })
      setU4Marks(marks)
      const u3 = d.units.find((u: any) => u.id === 'unit3')
      const pa = u3.parts.find((p: any) => p.key === 'part_a')?.mark
      const pb = u3.parts.find((p: any) => p.key === 'part_b')?.mark
      setU3Draft({ part_a: pa ?? 0, part_b: pb ?? 0, touched: pa !== null || pb !== null })
    }).catch((e) => setError(e.message))
  }, [])

  useEffect(() => { load() }, [load])

  const unit4 = data?.units.find((u: any) => u.id === 'unit4')
  const unit3 = data?.units.find((u: any) => u.id === 'unit3')
  const sessions = data?.sessions || []
  const [nowMs, setNowMs] = useState(Date.now())
  useEffect(() => { const t = window.setInterval(() => setNowMs(Date.now()), 60000); return () => window.clearInterval(t) }, [])

  const savedU4: Record<string, number> = useMemo(() => {
    const m: Record<string, number> = {}
    unit4?.components.forEach((c: any) => { m[c.key] = c.mark })
    return m
  }, [unit4])

  const u4Projected = useMemo(() => unit4 ? unit4.components.reduce((sum: number, c: any) => sum + (u4Marks[c.key] ?? 0), 0) : 0, [unit4, u4Marks])
  const u4Dirty = useMemo(() => unit4 ? unit4.components.some((c: any) => (u4Marks[c.key] ?? 0) !== savedU4[c.key]) : false, [unit4, u4Marks, savedU4])
  const u4Grade = gradeFor('unit4', u4Projected)

  const savedU3 = useMemo(() => {
    const pa = unit3?.parts.find((p: any) => p.key === 'part_a')?.mark
    const pb = unit3?.parts.find((p: any) => p.key === 'part_b')?.mark
    return { part_a: pa ?? null, part_b: pb ?? null }
  }, [unit3])
  const u3IsSet = u3Draft.touched || savedU3.part_a !== null || savedU3.part_b !== null
  const u3Total = u3IsSet ? u3Draft.part_a + u3Draft.part_b : null
  const u3Grade = gradeFor('unit3', u3Total)
  const u3Dirty = (u3IsSet || savedU3.part_a !== null || savedU3.part_b !== null) && (u3Draft.part_a !== (savedU3.part_a ?? 0) || u3Draft.part_b !== (savedU3.part_b ?? 0))

  const setU4Component = (key: string, val: number) => {
    const comp = unit4?.components.find((c: any) => c.key === key)
    const max = comp?.max ?? 10
    const clamped = Math.max(0, Math.min(max, Number.isFinite(val) ? val : 0))
    setU4Marks((prev) => ({ ...prev, [key]: clamped }))
  }

  const saveU4 = async () => {
    setSavingU4(true)
    try {
      const res = await put('/grades/unit4', { components: u4Marks })
      setData((prev: any) => ({ ...prev, units: res.units }))
      toast('Unit 4 marks saved and projected grade updated')
    } catch (e: any) {
      toast(e.message || 'Could not save marks', 'error')
    } finally {
      setSavingU4(false)
    }
  }

  const saveU3 = async () => {
    setSavingU3(true)
    try {
      const res = await put('/grades/unit3', { part_a: u3Draft.part_a, part_b: u3Draft.part_b })
      setData((prev: any) => ({ ...prev, units: res.units }))
      setU3Draft((prev) => ({ ...prev, touched: true }))
      toast('Unit 3 marks saved')
    } catch (e: any) {
      toast(e.message || 'Could not save marks', 'error')
    } finally {
      setSavingU3(false)
    }
  }

  const setU3Part = (key: 'part_a' | 'part_b', val: number) => {
    const max = key === 'part_a' ? 36 : 30
    const clamped = Math.max(0, Math.min(max, Number.isFinite(val) ? val : 0))
    setU3Draft((prev) => ({ ...prev, [key]: clamped, touched: true }))
  }

  const resetU4Baseline = () => {
    setU4Marks({ ...U4_BASELINE })
    toast('Baseline 24/68 loaded — press Save marks to keep it')
  }

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data || !unit4 || !unit3) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading grades…</p></div></div></div>

  const lostSorted = [...unit4.components].sort((a: any, b: any) => b.lost - a.lost)

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Grades</h1>
          <p className="page-sub">Just Units 3 and 4. Track your real marks, test what-if scenarios, and see exactly where the Distinction marks are hiding.</p>
        </div>
        <div className="page-actions">
          <span className="chip"><Target /> Distinction targets: 55/68 · 46/66</span>
        </div>
      </div>

      <div className="exam-strip card">
        {sessions.map((s: any) => {
          const past = new Date(s.end_iso).getTime() < nowMs
          const next = new Date(s.start_iso).getTime() > nowMs
          return (
            <div key={s.id} className={cls('exam-strip-item', s.unit_id, past && 'past')}>
              <div className="exam-strip-top">
                <span className={cls('dot', s.unit_id === 'unit3' ? 'unit3' : 'unit4')} />
                <strong>{s.label}</strong>
                <span className="badge outline">{s.code}</span>
              </div>
              <div className="exam-strip-meta"><Calendar size={13} /> {formatDateWithDay(s.date)} 2027</div>
              <div className="exam-strip-meta"><Clock size={13} /> {formatTime(s.start_time)} – {formatTime(s.end_time)} · Room {s.room}</div>
            </div>
          )
        })}
      </div>

      <div className="grade-hero-grid">
        <motion.section className="card grade-hero unit4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div className="grade-hero-head">
            <div>
              <div className="eyebrow">Unit 4 · 31771H</div>
              <h2>Software Design and Development Project</h2>
            </div>
            <span className={cls('badge', gradeBadge(u4Grade))}>{u4Grade || 'Not set'}</span>
          </div>
          <div className="grade-hero-score-row">
            <div className="grade-big">{u4Projected} <small>/ 68</small></div>
            <div className="grade-hero-side">
              {u4Dirty && <span className="badge orange"><SlidersHorizontal size={12} /> What-if preview — not saved</span>}
              <span className="badge green"><Target size={12} /> Distinction target 55</span>
              <div className="grade-gap">{u4Projected >= 55 ? `${u4Projected - 55} mark${u4Projected - 55 === 1 ? '' : 's'} above the Distinction boundary` : `${55 - u4Projected} marks to the Distinction boundary (Jun 2026: 55)`}</div>
            </div>
          </div>
          <Progress value={u4Projected} max={68} marker={55} height={9} />
          <div className="grade-scale-labels"><span>0</span><span>Pass 27</span><span>Merit 41</span><span>D 55</span><span>68</span></div>
          <div className="grade-hero-foot">
            <span><TrendingUp size={14} /> Baseline from your marks breakdown: <strong>24/68</strong> (Near Pass)</span>
            <span>Three 2-hour sessions · {unit4.exam_window}</span>
          </div>
        </motion.section>

        <motion.section className="card grade-hero unit3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.05 }}>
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
          <Progress value={u3Total ?? 0} max={66} variant="purple" marker={46} height={9} />
          <div className="grade-scale-labels"><span>0</span><span>Pass 20</span><span>Merit 30</span><span>D 41</span><span>Target 46</span><span>66</span></div>
          <div className="u3-inputs">
            <div className="u3-input-row">
              <div className="u3-input-label"><strong>Part A</strong><span>PID + Gantt / resources / cost · 36 marks</span></div>
              <input type="range" min={0} max={36} step={1} value={u3Draft.part_a} onChange={(e) => setU3Part('part_a', Number(e.target.value))} aria-label="Unit 3 Part A mark" />
              <input className="input u3-num" type="number" min={0} max={36} value={u3Draft.part_a} onChange={(e) => setU3Part('part_a', Number(e.target.value))} aria-label="Unit 3 Part A number" />
              <span className="u3-max">/ 36</span>
            </div>
            <div className="u3-input-row">
              <div className="u3-input-label"><strong>Part B</strong><span>Checkpoint report + sponsor email · 30 marks</span></div>
              <input type="range" min={0} max={30} step={1} value={u3Draft.part_b} onChange={(e) => setU3Part('part_b', Number(e.target.value))} aria-label="Unit 3 Part B mark" />
              <input className="input u3-num" type="number" min={0} max={30} value={u3Draft.part_b} onChange={(e) => setU3Part('part_b', Number(e.target.value))} aria-label="Unit 3 Part B number" />
              <span className="u3-max">/ 30</span>
            </div>
          </div>
          <div className="grade-hero-foot">
            <span>{u3IsSet ? `Projected grade: ${u3Grade || 'U'} (Jun 2026 D boundary: 41)` : 'Not set — add mock marks when you have them'}</span>
            <button className="btn btn-primary btn-sm" onClick={saveU3} disabled={!u3Dirty || savingU3}>{savingU3 ? <Loader2 className="spin" /> : <Save />} Save Unit 3 marks</button>
          </div>
        </motion.section>
      </div>

      <div className="grades-main-grid">
        <div className="stack">
          <section className="card card-pad">
            <div className="card-header">
              <div>
                <h2 className="card-title"><SlidersHorizontal /> Unit 4 breakdown &amp; what-if</h2>
                <div className="card-sub">Drag a component to see your projected total. This is a what-if until you press Save marks.</div>
              </div>
              <div className="grade-actions">
                <button className="btn btn-ghost btn-sm" onClick={resetU4Baseline}><RotateCcw /> Load baseline 24</button>
                <button className="btn btn-primary btn-sm" onClick={saveU4} disabled={!u4Dirty || savingU4}>{savingU4 ? <Loader2 className="spin" /> : <Save />} Save marks</button>
              </div>
            </div>
            <div className="u4-compare">
              <div><span className="eyebrow">Teacher baseline</span><strong>24 / 68</strong><small>Near Pass</small></div>
              <ChevronRight size={18} />
              <div><span className="eyebrow">Your projection</span><strong style={{ color: u4Projected >= 55 ? 'var(--green)' : 'var(--text)' }}>{u4Projected} / 68</strong><small>{u4Grade} · target 55</small></div>
              <div className="u4-compare-bar"><Progress value={u4Projected} max={68} marker={55} height={8} /></div>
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
                      <div className="component-sub">Baseline {comp.mark}/{comp.max} · {lost > 0 ? `${lost} mark${lost === 1 ? '' : 's'} still on the table` : 'full marks'}</div>
                    </div>
                    <div className="component-bar">
                      <div className="progress"><span style={{ width: `${pct}%`, background: pct < 40 ? 'linear-gradient(90deg,#ffb340,#e08600)' : undefined }} /></div>
                    </div>
                    <input className="component-range" type="range" min={0} max={comp.max} step={1} value={val} onChange={(e) => setU4Component(comp.key, Number(e.target.value))} aria-label={`${comp.name} mark`} />
                    <div className="component-number"><input className="input input-sm" type="number" min={0} max={comp.max} step={1} value={val} onChange={(e) => setU4Component(comp.key, Number(e.target.value))} aria-label={`${comp.name} numeric mark`} /><span>/ {comp.max}</span></div>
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
        </div>

        <aside className="stack">
          <section className="card card-pad">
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
          </section>

          <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><Sparkles /> Recent boundary history</h2></div>
            {[unit4, unit3].map((u: any) => (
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
              const next = sessions.find((s: any) => new Date(s.end_iso).getTime() >= nowMs)
              if (!next) return <p className="card-sub">All five sessions are complete.</p>
              const days = Math.max(0, Math.ceil((new Date(next.start_iso).getTime() - nowMs) / 86400000))
              return (
                <>
                  <div className="next-exam-title">{next.label}</div>
                  <div className="next-exam-meta"><Calendar size={14} /> {formatDateWithDay(next.date)} 2027 · {formatTime(next.start_time)}–{formatTime(next.end_time)}</div>
                  <div className="next-exam-meta"><MapPin size={14} /> Room {next.room} · {next.part}</div>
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
