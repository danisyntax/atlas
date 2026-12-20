import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { AlertTriangle, ArrowRight, BookOpen, Check, ChevronRight, Clock, FileText, GraduationCap, Layers, Lightbulb, ListChecks, Play, Sparkles, Target } from 'lucide-react'
import { get } from '../api'
import { useActiveUnit } from '../unitContext'
import { ErrorState, LessonIcon, Spinner } from '../components/ui'
import { cls, unitLabel } from '../utils'

export default function Learn() {
  const navigate = useNavigate()
  const { activeUnit, unitMeta } = useActiveUnit()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'insights' ? 'insights' : 'modules'
  const urlUnit = searchParams.get('unit')
  const unitFilter = urlUnit === 'all' ? 'all' : (urlUnit === 'unit3' || urlUnit === 'unit4' ? urlUnit : activeUnit)
  const [lessons, setLessons] = useState<any[] | null>(null)
  const [insights, setInsights] = useState<any[] | null>(null)
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    Promise.all([get('/lessons'), get('/insights')])
      .then(([l, i]) => { setLessons(l.lessons); setInsights(i.insights) })
      .catch((e) => setError(e.message))
  }
  useEffect(() => {
    load()
    const onProgress = () => load()
    window.addEventListener('atlas:progress-updated', onProgress)
    window.addEventListener('atlas:library-updated', onProgress)
    return () => {
      window.removeEventListener('atlas:progress-updated', onProgress)
      window.removeEventListener('atlas:library-updated', onProgress)
    }
  }, [])

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (!value || (key === 'tab' && value === 'modules')) next.delete(key)
    else next.set(key, value)
    setSearchParams(next, { replace: true })
  }

  const filteredLessons = useMemo(() => (lessons || []).filter((l) => unitFilter === 'all' || l.unit_id === unitFilter), [lessons, unitFilter])
  const filteredInsights = useMemo(() => (insights || []).filter((i) => unitFilter === 'all' || i.unit_id === unitFilter), [insights, unitFilter])
  const completed = filteredLessons.filter((l) => l.completed).length
  const totalCards = filteredLessons.reduce((n, l) => n + l.cards_total, 0)
  const doneCards = filteredLessons.reduce((n, l) => n + l.cards_done, 0)
  const scopeLabel = unitFilter === 'all' ? 'All units' : unitFilter === 'unit3' ? 'Unit 3' : 'Unit 4'

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">{scopeLabel} · Learn</h1>
          <p className="page-sub">
            {unitFilter === 'unit3'
              ? 'Short visual modules for Part A (PID, Gantt & cost, risk) and Part B (checkpoint report, sponsor email).'
              : unitFilter === 'unit4'
                ? 'Short visual modules for flowcharts, pseudocode, test plans, Python and evaluation.'
                : 'Short, visual modules built from examiner reports and mark-scheme bands — plus every warning examiners keep repeating.'}
          </p>
        </div>
        <div className="page-actions">
          <span className="chip"><ListChecks /> {doneCards}/{totalCards} cards</span>
          <span className="chip"><GraduationCap /> {completed}/{filteredLessons.length} modules</span>
        </div>
      </div>

      {unitFilter === 'unit3' ? (
        <div className="learn-focus card">
          <div className="learn-focus-icon unit3"><Target /></div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <strong>Part A (36 marks) &amp; Part B (30 marks): make every detail scenario-specific.</strong>
            <p>Examiner reports flag SMART objectives, Gantt resources/costs, real risk contingencies and transferable lessons learned as the fastest Distinction marks.</p>
          </div>
          <div className="learn-focus-actions">
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/practice?tab=unit3&task=u3-pid')}><Layers /> PID workspace</button>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/practice?tab=unit3&task=u3-plans')}><ListChecks /> Gantt &amp; cost</button>
          </div>
        </div>
      ) : (
        <div className="learn-focus card">
          <div className="learn-focus-icon"><Target /></div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <strong>Exam-first order: flowcharts and test plans are your fastest marks.</strong>
            <p>{unitMeta.short === 'Unit 4' ? 'Unit 4’s examiner report shows test plans and testing are where learners lose the most. Rebuild those first.' : 'Examiner reports highlight test plans and flowcharts as the fastest marks in Unit 4.'}</p>
          </div>
          <div className="learn-focus-actions">
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/practice?tab=flowchart&scenario=solar-quote')}><Layers /> Flowchart builder</button>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/practice?tab=testplan&scenario=solar-quote-testplan')}><ListChecks /> Test Plan lab</button>
          </div>
        </div>
      )}

      <div className="learn-toolbar">
        <div className="seg">
          <button className={cls(tab === 'modules' && 'active')} onClick={() => setParam('tab', 'modules')}><BookOpen /> Modules <span className="seg-count">{filteredLessons.length}</span></button>
          <button className={cls(tab === 'insights' && 'active')} onClick={() => setParam('tab', 'insights')}><Lightbulb /> Examiner insights <span className="seg-count">{filteredInsights.length}</span></button>
        </div>
        <div className="seg">
          <button className={cls(unitFilter === 'unit3' && 'active')} onClick={() => setParam('unit', 'unit3')}><span className="dot unit3" /> Unit 3</button>
          <button className={cls(unitFilter === 'unit4' && 'active')} onClick={() => setParam('unit', 'unit4')}><span className="dot unit4" /> Unit 4</button>
          <button className={cls(unitFilter === 'all' && 'active')} onClick={() => setParam('unit', 'all')}>Both</button>
        </div>
      </div>

      {error && <div className="card"><ErrorState message={error} onRetry={load} /></div>}

      {!error && !lessons && (
        <div className="module-grid">{[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="skeleton" style={{ height: 220, borderRadius: 22 }} />)}</div>
      )}

      {!error && lessons && tab === 'modules' && (
        <div className="module-grid">
          {filteredLessons.map((l, i) => (
            <motion.button
              key={l.id}
              className={cls('card module-card', l.completed && 'completed')}
              onClick={() => navigate(`/learn/${l.id}`)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.25), duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="module-top">
                <LessonIcon name={l.icon} unit={l.unit_id} />
                <div className="module-badges">
                  {l.priority && <span className="badge orange">Exam priority</span>}
                  <span className={cls('badge', l.unit_id === 'unit3' ? 'unit3' : 'unit4')}>{unitLabel(l.unit_id)}</span>
                </div>
              </div>
              <div className="module-title">{l.title}</div>
              <div className="module-sub">{l.subtitle}</div>
              <div className="module-meta"><Clock size={13} /> {l.minutes} min · {l.cards_total} cards{l.completed ? ' · Completed' : l.cards_done ? ` · ${l.cards_done}/${l.cards_total} done` : ''}</div>
              <div className="module-foot">
                <div className="progress" style={{ flex: 1 }}><span style={{ width: `${l.cards_total ? (l.cards_done / l.cards_total) * 100 : 0}%` }} /></div>
                <span className={cls('module-cta', l.completed && 'done')}>
                  {l.completed ? <><Check size={14} /> Review</> : l.cards_done ? <><Play size={14} /> Continue</> : <><Play size={14} /> Start</>}
                </span>
              </div>
            </motion.button>
          ))}
          {filteredLessons.length === 0 && <div className="card empty-state" style={{ gridColumn: '1 / -1' }}><div className="empty-icon"><BookOpen /></div><h3>No modules for this filter</h3></div>}
        </div>
      )}

      {!error && insights && tab === 'insights' && (
        <div className="insights-grid">
          {filteredInsights.map((ins, i) => (
            <motion.article key={ins.id} className="card insight-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.025, 0.25), duration: 0.35 }}>
              <div className="insight-top">
                <span className="insight-icon"><AlertTriangle /></span>
                <div className="module-badges">
                  <span className="badge">{ins.tag}</span>
                  <span className={cls('badge', ins.unit_id === 'unit3' ? 'unit3' : 'unit4')}>{unitLabel(ins.unit_id)}</span>
                </div>
              </div>
              <h3>{ins.title}</h3>
              <p>{ins.detail}</p>
              <div className="insight-source"><FileText size={13} /> {ins.source}{ins.page ? ` · ${ins.page}` : ''}</div>
            </motion.article>
          ))}
          {filteredInsights.length === 0 && <div className="card empty-state" style={{ gridColumn: '1 / -1' }}><div className="empty-icon"><Lightbulb /></div><h3>No insights for this filter</h3></div>}
        </div>
      )}
    </div>
  )
}
