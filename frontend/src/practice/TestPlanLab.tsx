import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Clock, History, Info, ListChecks, Loader2, Plus, RotateCcw,
  Sparkles, Target, Trash2, Trophy, Undo2, X, XCircle,
} from 'lucide-react'
import { get, post } from '../api'
import { useToast } from '../components/toast'
import ScenarioBrief from '../components/ScenarioBrief'
import { CheckStatusIcon, ErrorState, ScoreRing, Spinner } from '../components/ui'
import { cls, formatWhen } from '../utils'
import type { GradeFeedback } from '../types'

interface Row { id: string; type: string; purpose: string; data: string; expected: string; actual: string; comments: string }

const TYPE_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'abnormal', label: 'Abnormal' },
  { value: 'extreme', label: 'Extreme' },
]

function makeRow(seed?: Partial<Row>): Row {
  return {
    id: `r_${Math.random().toString(36).slice(2, 9)}`,
    type: seed?.type || 'normal', purpose: seed?.purpose || '', data: seed?.data || '',
    expected: seed?.expected || '', actual: seed?.actual || '', comments: seed?.comments || '',
  }
}

function normalizeRows(raw: any[]): Row[] {
  return (raw || []).map((r) => makeRow(r))
}

type ClearedPlan = { rows: Row[]; feedback: GradeFeedback | null }

export default function TestPlanLab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()
  const [scenarios, setScenarios] = useState<any[] | null>(null)
  const [latest, setLatest] = useState<Record<string, any>>({})
  const [scenarioId, setScenarioId] = useState(searchParams.get('scenario') || 'solar-quote-testplan')
  const [rows, setRows] = useState<Row[]>([])
  const [feedback, setFeedback] = useState<GradeFeedback | null>(null)
  const [cleared, setCleared] = useState<ClearedPlan | null>(null)
  const [attempts, setAttempts] = useState<any[]>([])
  const [checking, setChecking] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const resultRef = useRef<HTMLDivElement>(null)

  const loadScenarios = useCallback(() => {
    get('/practice/testplan/scenarios')
      .then((d) => {
        setScenarios(d.scenarios)
        setLatest(d.latest || {})
        if (!d.scenarios.find((s: any) => s.id === scenarioId) && d.scenarios[0]) setScenarioId(d.scenarios[0].id)
      })
      .catch((e) => setError(e.message))
  }, [scenarioId])

  useEffect(() => { loadScenarios() }, [])

  const scenario = useMemo(() => scenarios?.find((s) => s.id === scenarioId) || null, [scenarios, scenarioId])
  const visibleScenarios = useMemo(() => {
    const all = scenarios || []
    const list = [...all.filter((s) => !s.generated), ...all.filter((s) => s.generated).slice(-3)]
    if (scenario && !list.some((s) => s.id === scenario.id)) list.push(scenario)
    return list
  }, [scenarios, scenario])

  // Restore draft or latest attempt when scenario changes
  useEffect(() => {
    if (!scenario) return
    setLoaded(false)
    setFeedback(null)
    let draft: Row[] | null = null
    try {
      const raw = localStorage.getItem(`atlas:testplan:${scenario.id}`)
      if (raw) draft = normalizeRows(JSON.parse(raw))
    } catch {}
    let backup: ClearedPlan | null = null
    try {
      const raw = localStorage.getItem(`atlas:testplan:${scenario.id}:cleared`)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.rows)) backup = { rows: normalizeRows(parsed.rows), feedback: parsed.feedback ?? null }
      }
    } catch {}
    setCleared(backup)
    setRows(draft && draft.length ? draft : normalizeRows(scenario.starter_rows || [makeRow()]))
    get(`/attempts?tool=testplan&scenario_id=${encodeURIComponent(scenario.id)}&limit=8`).then((d) => {
      setAttempts(d.attempts || [])
      if (d.attempts?.length) {
        setLatest((prev) => ({ ...prev, [scenario.id]: { score: d.attempts[0].score, created_at: d.attempts[0].created_at } }))
      }
    }).catch(() => {})
    window.setTimeout(() => setLoaded(true), 0)
  }, [scenario?.id])

  useEffect(() => {
    if (!scenario || !loaded) return
    try { localStorage.setItem(`atlas:testplan:${scenario.id}`, JSON.stringify(rows)) } catch {}
  }, [rows, scenario?.id, loaded])

  const selectScenario = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('scenario', id)
    setSearchParams(next, { replace: true })
    setScenarioId(id)
  }

  const generateNew = async () => {
    setGenerating(true)
    try {
      const res = await post('/practice/generate', { tool: 'testplan' })
      const d = await get('/practice/testplan/scenarios')
      setScenarios(d.scenarios); setLatest(d.latest || {})
      selectScenario(res.scenario.id)
      toast(`New scenario generated: ${res.scenario.title}`)
    } catch (e: any) {
      toast(e.message || 'Could not generate a scenario', 'error')
    } finally {
      setGenerating(false)
    }
  }

  const updateRow = (id: string, field: keyof Row, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  }

  const addRow = (type?: string) => {
    setRows((prev) => [...prev, makeRow(type ? { type } : undefined)])
  }

  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id))

  const reset = () => {
    if (!scenario) return
    const hasWork = rows.some((r) => r.purpose.trim() || r.data.trim() || r.expected.trim() || r.actual.trim() || r.comments.trim()) || feedback !== null
    if (hasWork) {
      const snapshot: ClearedPlan = { rows: normalizeRows(rows), feedback }
      setCleared(snapshot)
      try { localStorage.setItem(`atlas:testplan:${scenario.id}:cleared`, JSON.stringify(snapshot)) } catch {}
    }
    setRows(normalizeRows(scenario.starter_rows || [makeRow()]))
    setFeedback(null)
    try { localStorage.removeItem(`atlas:testplan:${scenario.id}`) } catch {}
    toast(hasWork ? 'Test plan cleared — Restore cleared work brings it back' : 'Test plan cleared')
  }

  const restoreCleared = () => {
    if (!scenario || !cleared) return
    setRows(cleared.rows)
    setFeedback(cleared.feedback ?? null)
    setCleared(null)
    try { localStorage.removeItem(`atlas:testplan:${scenario.id}:cleared`) } catch {}
    toast('Cleared test plan restored')
  }

  const dismissCleared = () => {
    if (!scenario) return
    setCleared(null)
    try { localStorage.removeItem(`atlas:testplan:${scenario.id}:cleared`) } catch {}
  }

  const loadAttempt = (a: any) => {
    setRows(normalizeRows(a.payload?.rows || []))
    setFeedback(a.feedback)
    toast(`Loaded attempt from ${formatWhen(a.created_at)}`)
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }

  const check = async () => {
    if (!scenario) return
    setChecking(true)
    try {
      const res = await post('/practice/testplan/check', { scenario_id: scenario.id, rows })
      setFeedback(res)
      setLatest((prev) => ({ ...prev, [scenario.id]: { score: res.score, created_at: new Date().toISOString() } }))
      const hist = await get(`/attempts?tool=testplan&scenario_id=${encodeURIComponent(scenario.id)}&limit=8`)
      setAttempts(hist.attempts || [])
      toast(`Checked: ${res.score}/10 — ${res.band}`)
      window.dispatchEvent(new CustomEvent('atlas:progress-updated', { detail: { source: 'testplan' } }))
      if (res.plan_completed?.length) toast(`Plan task ticked: ${res.plan_completed[0].title}`)
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80)
    } catch (e: any) {
      toast(e.message || 'Could not check the test plan', 'error')
    } finally {
      setChecking(false)
    }
  }

  if (error && !scenarios) return <div className="card"><ErrorState message={error} /></div>
  if (!scenarios) return <div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading test plan scenario…</p></div></div>
  if (!scenario) return <div className="card empty-state"><h3>No test plan scenario</h3></div>

  const filledRows = rows.filter((r) => r.purpose || r.data || r.expected).length
  const genericScenario = Boolean(scenario.exam) && scenario.template !== 'solar-quotation'

  return (
    <div className="lab-shell">
      <div className="lab-top card">
        <div className="lab-top-bar">
          <div className="lab-scenario-switch">
            {visibleScenarios.map((s) => (
              <button key={s.id} className={cls('scenario-chip', s.id === scenario.id && 'active', s.generated && 'generated')} onClick={() => selectScenario(s.id)}>
                <span className="scenario-chip-icon">{s.generated ? <Sparkles /> : <ListChecks />}</span>
                <span><strong>{s.title}</strong><small>{s.minutes} min · {s.difficulty}</small></span>
                {latest[s.id] && <span className={cls('scenario-score', latest[s.id].score >= 8 ? 'good' : latest[s.id].score >= 5 ? 'mid' : 'low')}>{latest[s.id].score}/10</span>}
              </button>
            ))}
          </div>
          <button className="btn btn-secondary btn-sm generate-btn" onClick={generateNew} disabled={generating} title="Create a fresh test-plan scenario from the Unit 4 past-paper bank">
            {generating ? <Loader2 className="spin" /> : <Sparkles />} New scenario
          </button>
        </div>
        <button className={cls('lab-brief-toggle', briefOpen && 'open')} onClick={() => setBriefOpen((v) => !v)} aria-expanded={briefOpen}>
          <span className="lab-brief-toggle-icon"><Info size={15} /></span>
          <span className="lab-brief-toggle-text"><strong>Scenario &amp; key facts</strong><em>{scenario.title} · {scenario.minutes} min · {scenario.difficulty}</em></span>
          <span className="lab-brief-toggle-cta">{briefOpen ? 'Hide brief' : 'Show brief'} {briefOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</span>
        </button>
        {briefOpen && (scenario.exam ? <ScenarioBrief exam={scenario.exam} hideMarkScheme /> : (
          <div className="lab-brief">
            <p>{scenario.brief}</p>
            <div className="lab-band-row">
              {scenario.bands?.map((b: any) => (
                <span className="lab-band" key={b.label}><strong>{b.label}</strong> → {b.panels} panels · {b.power} kW · £{b.total.toLocaleString()} <em>({b.example})</em></span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card testplan-workspace">
        <div className="tp-toolbar">
          <div>
            <h2 className="card-title"><ListChecks /> Test plan</h2>
            <div className="card-sub">{rows.length === 1 ? '1 row' : `${rows.length} rows`} · {filledRows} started · cover every normal case, validation rule, bad data type and boundary</div>
          </div>
          <div className="tp-toolbar-actions">
            {cleared && (
              <span className="restore-clear-group">
                <button type="button" className="btn btn-secondary btn-sm restore-cleared-btn" onClick={restoreCleared} title="Bring back the test plan you cleared">
                  <Undo2 /> Restore cleared work
                </button>
                <button type="button" className="icon-btn" onClick={dismissCleared} title="Dismiss restore" aria-label="Dismiss restore"><X /></button>
              </span>
            )}
            <button className="btn btn-ghost btn-sm" onClick={reset}><RotateCcw /> Clear</button>
            <button className="btn btn-primary" onClick={check} disabled={checking}>{checking ? <Loader2 className="spin" /> : <CheckCircle2 />} Check my work</button>
          </div>
        </div>

        <div className="tp-table-wrap">
          <table className="tp-table">
            <thead>
              <tr>
                <th style={{ width: 42 }}>#</th>
                <th style={{ width: 110 }}>Type</th>
                <th style={{ width: 170 }}>Purpose of test</th>
                <th style={{ width: 190 }}>Test data</th>
                <th style={{ width: 240 }}>Expected result</th>
                <th style={{ width: 180 }}>Actual result</th>
                <th style={{ width: 170 }}>Comments</th>
                <th style={{ width: 40 }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={`tp-row type-${r.type}`}>
                  <td className="tp-num">{i + 1}</td>
                  <td>
                    <select className={`select select-sm tp-type type-${r.type}`} value={r.type} onChange={(e) => updateRow(r.id, 'type', e.target.value)}>
                      {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </td>
                  <td><textarea className="tp-cell" rows={2} value={r.purpose} onChange={(e) => updateRow(r.id, 'purpose', e.target.value)} placeholder={genericScenario ? 'e.g. Normal valid order' : 'e.g. Valid band 2 quote'} /></td>
                  <td><textarea className="tp-cell mono" rows={2} value={r.data} onChange={(e) => updateRow(r.id, 'data', e.target.value)} placeholder={genericScenario ? 'e.g. exact inputs from the brief' : 'e.g. length 5, width 5'} /></td>
                  <td><textarea className="tp-cell" rows={2} value={r.expected} onChange={(e) => updateRow(r.id, 'expected', e.target.value)} placeholder={genericScenario ? 'e.g. exact expected result & total' : 'e.g. 12 panels, 4.5 kW, £5,840, fee £2,300'} /></td>
                  <td><textarea className="tp-cell" rows={2} value={r.actual} onChange={(e) => updateRow(r.id, 'actual', e.target.value)} placeholder="What actually happened" /></td>
                  <td><textarea className="tp-cell" rows={2} value={r.comments} onChange={(e) => updateRow(r.id, 'comments', e.target.value)} placeholder="Pass/fail + note" /></td>
                  <td><button className="icon-btn danger" onClick={() => removeRow(r.id)} title="Delete row"><Trash2 /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tp-foot">
          <button className="btn btn-secondary btn-sm" onClick={() => addRow('normal')}><Plus /> Add normal</button>
          <button className="btn btn-secondary btn-sm" onClick={() => addRow('abnormal')}><Plus /> Add abnormal</button>
          <button className="btn btn-secondary btn-sm" onClick={() => addRow('extreme')}><Plus /> Add extreme</button>
          <div style={{ flex: 1 }} />
          <span className="hint-text">Draft auto-saves in this browser</span>
        </div>
      </div>

      <div className="lab-result-grid" ref={resultRef}>
        <div className="card card-pad feedback-card">
          {feedback ? (
            <>
              <div className="feedback-head">
                <ScoreRing score={feedback.score} max={10} size={92} subtitle="/ 10" />
                <div style={{ flex: 1 }}>
                  <div className="eyebrow">Check result</div>
                  <h2>{feedback.band}</h2>
                  <p>{feedback.summary}</p>
                </div>
                <span className="badge green"><CheckCircle2 size={13} /> {feedback.passed}/{feedback.total_checks} checks</span>
              </div>
              <div className="check-list">
                {feedback.checks.map((c) => (
                  <div key={c.id} className={cls('check-item', c.status)}>
                    <CheckStatusIcon status={c.status} />
                    <div style={{ flex: 1 }}>
                      <div className="check-label">{c.label}</div>
                      {c.detail && <div className="check-detail">{c.detail}</div>}
                      {c.status !== 'pass' && c.hint && <div className="check-hint">Fix: {c.hint}</div>}
                    </div>
                    <span className={cls('badge', c.status === 'pass' ? 'green' : c.status === 'partial' ? 'orange' : 'red')}>{c.status === 'pass' ? 'Pass' : c.status === 'partial' ? `${Math.round(c.got * 100)}%` : 'Missing'}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="feedback-empty">
              <div className="feedback-empty-art"><Target /></div>
              <h2>Ready when you are</h2>
              <p>Fill in normal, abnormal and extreme tests, then press <strong>Check my work</strong>. You’ll get a score out of 10, specific fixes, and every attempt is saved so you can watch the score climb.</p>
              <div className="feedback-empty-tips">
                {scenario.checklist?.slice(0, 3).map((tip: string, i: number) => <span key={i}><Check size={14} /> {tip}</span>)}
              </div>
            </div>
          )}
        </div>

        <aside className="stack">
          <div className="card card-pad">
            <div className="card-header"><h3 className="card-title"><Target /> Band 3 checklist</h3></div>
            <ul className="plain-checklist">
              {scenario.checklist?.map((c: string, i: number) => <li key={i}><span className="checklist-dot" /> {c}</li>)}
            </ul>
          </div>
          <div className="card card-pad">
            <div className="card-header"><h3 className="card-title"><History /> Attempt history</h3><span className="card-sub">{attempts.length} saved</span></div>
            {attempts.length === 0 ? <p className="card-sub">No attempts yet — your first check will appear here.</p> : (
              <div className="history-list">
                {attempts.map((a) => (
                  <button key={a.id} className="history-row" onClick={() => loadAttempt(a)}>
                    <span className={cls('attempt-score small', a.score >= 8 ? 'good' : a.score >= 5 ? 'mid' : 'low')}>{a.score}</span>
                    <span style={{ flex: 1, textAlign: 'left' }}><strong>{formatWhen(a.created_at)}</strong><small>{a.feedback?.passed}/{a.feedback?.total_checks} checks passed</small></span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
