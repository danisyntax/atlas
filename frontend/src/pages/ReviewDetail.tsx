import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, Download, ExternalLink, Eye, FileCheck2, FilePenLine,
  FileText, FileUp, Info, ListChecks, Loader2, Plus, RotateCcw, Settings, Sparkles, Target, Trash2, Upload, Workflow, Wrench, X,
} from 'lucide-react'
import { del, get, patch, post } from '../api'
import { useToast } from '../components/toast'
import { PaperPanel } from '../components/PaperViewer'
import UploadReviewModal from '../components/UploadReviewModal'
import { ErrorState, Spinner } from '../components/ui'
import { cls, formatBytes, plural, unitLabel } from '../utils'

const ROUTE_OPTIONS = [
  { route: '/practice?tab=flowchart&scenario=solar-quote', label: 'Flowchart builder', lesson: 'u4-flowchart-symbols' },
  { route: '/practice?tab=testplan&scenario=solar-quote-testplan', label: 'Test Plan lab', lesson: 'u4-testplans' },
  { route: '/practice?tab=python&scenario=py-full', label: 'Python lab — full quote', lesson: 'u4-python' },
  { route: '/practice?tab=python&scenario=py-length', label: 'Python lab — validation', lesson: 'u4-python' },
  { route: '/practice?tab=python&scenario=py-bands', label: 'Python lab — bands', lesson: 'u4-python' },
  { route: '/learn/u4-flowchart-symbols', label: 'Flowchart symbols module', lesson: 'u4-flowchart-symbols' },
  { route: '/learn/u4-flowchart-logic', label: 'Flowchart logic module', lesson: 'u4-flowchart-logic' },
  { route: '/learn/u4-pseudocode', label: 'Pseudocode module', lesson: 'u4-pseudocode' },
  { route: '/learn/u4-testplans', label: 'Test plans module', lesson: 'u4-testplans' },
  { route: '/learn/u4-python', label: 'Python module', lesson: 'u4-python' },
  { route: '/learn/u4-testing', label: 'Testing evidence module', lesson: 'u4-testing' },
  { route: '/learn/u4-evaluation', label: 'Evaluation module', lesson: 'u4-evaluation' },
  { route: '/practice?tab=unit3&task=u3-pid', label: 'PID workspace', lesson: 'u3-pid' },
  { route: '/practice?tab=unit3&task=u3-plans', label: 'Gantt & cost workspace', lesson: 'u3-plans' },
  { route: '/practice?tab=unit3&task=u3-checkpoint', label: 'Checkpoint workspace', lesson: 'u3-checkpoint' },
  { route: '/practice?tab=unit3&task=u3-email', label: 'Sponsor email workspace', lesson: 'u3-email' },
  { route: '', label: 'No practice link', lesson: '' },
]

const STATUS_OPTIONS = [
  { key: 'open', label: 'Not fixed', color: 'red' },
  { key: 'practising', label: 'Practising', color: 'orange' },
  { key: 'fixed', label: 'Fixed', color: 'green' },
]

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Not fixed' },
  { key: 'practising', label: 'Practising' },
  { key: 'fixed', label: 'Fixed' },
]

function statusMeta(status: string) {
  return STATUS_OPTIONS.find((s) => s.key === status) || STATUS_OPTIONS[0]
}

function severityLabel(sev: string) {
  return sev === 'high' ? 'High impact' : sev === 'low' ? 'Polish' : 'Medium impact'
}

type TabKey = 'mistakes' | 'paper' | 'ai'

export default function ReviewDetail() {
  const { reviewId = '' } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [openMistake, setOpenMistake] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'practising' | 'fixed'>('all')
  const [notes, setNotes] = useState('')
  const [analysing, setAnalysing] = useState(false)
  const [aiMessage, setAiMessage] = useState<{ text: string; kind: 'info' | 'error' | 'success' } | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [addForm, setAddForm] = useState({
    topic: '', question: '', what_happened: '', why_lost: '', fix: '', marks_lost: '1', severity: 'medium', routeIndex: '0',
  })
  const [adding, setAdding] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)

  const rawTab = searchParams.get('tab')
  const tab: TabKey = rawTab === 'paper' || rawTab === 'ai' ? rawTab : 'mistakes'

  const load = useCallback(() => {
    setError('')
    get('/review').then(setData).catch((e) => setError(e.message))
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const onAi = () => load()
    window.addEventListener('atlas:ai-updated', onAi)
    return () => window.removeEventListener('atlas:ai-updated', onAi)
  }, [load])

  const applyPayload = (payload: any) => setData(payload)
  const selected = useMemo(() => (data?.reviews || []).find((r: any) => r.id === reviewId) || null, [data, reviewId])

  useEffect(() => {
    setOpenMistake(null); setStatusFilter('all'); setNotes(''); setAiMessage(null); setShowAdd(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [reviewId])

  const setTab = (next: TabKey) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'mistakes') params.delete('tab'); else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Opening review…</p></div></div></div>
  if (!selected) {
    return (
      <div className="page">
        <div className="card empty-state">
          <div className="empty-icon"><FileText /></div>
          <h3>That review doesn’t exist anymore</h3>
          <p>It may have been removed. Pick another review or upload a past paper.</p>
          <button className="btn btn-primary" onClick={() => navigate('/review')}><ArrowLeft /> All reviews</button>
        </div>
      </div>
    )
  }

  const ai = data.ai || {}
  const filteredMistakes = selected.mistakes.filter((m: any) => statusFilter === 'all' || m.status === statusFilter)
  const counts = {
    all: selected.mistakes.length,
    open: selected.mistakes.filter((m: any) => m.status === 'open').length,
    practising: selected.mistakes.filter((m: any) => m.status === 'practising').length,
    fixed: selected.mistakes.filter((m: any) => m.status === 'fixed').length,
  }

  const updateStatus = async (mistake: any, status: string) => {
    try {
      const res = await patch(`/review/mistakes/${mistake.id}`, { status })
      applyPayload(res.payload)
      const meta = statusMeta(status)
      if (status === 'fixed') toast(`Fixed: ${mistake.question} — +${mistake.marks_lost || 0} mark${Number(mistake.marks_lost) === 1 ? '' : 's'} recovered`)
      else toast(`Marked ${meta.label.toLowerCase()}`)
    } catch (e: any) {
      toast(e.message || 'Could not update mistake', 'error')
    }
  }

  const removeMistake = async (mistake: any) => {
    if (!window.confirm('Remove this mistake card from the review?')) return
    try {
      const res = await del(`/review/mistakes/${mistake.id}`)
      applyPayload(res.payload)
      setOpenMistake(null)
      toast('Mistake card removed')
    } catch (e: any) {
      toast(e.message || 'Could not remove mistake', 'error')
    }
  }

  const analyse = async () => {
    setAnalysing(true); setAiMessage(null)
    try {
      const res = await post(`/review/${selected.id}/analyse`, { notes })
      if (res.payload) applyPayload(res.payload)
      if (res.ai_required) setAiMessage({ kind: 'info', text: res.message })
      else if (res.error) setAiMessage({ kind: 'error', text: res.message || res.error })
      else if (res.analysed > 0) {
        setNotes('')
        setOpenMistake(null)
        setStatusFilter('all')
        setAiMessage({ kind: 'success', text: `${res.analysed} new mistake card${res.analysed === 1 ? '' : 's'} added. Open the Mistakes tab to read what you did and practise the fix.` })
        toast(`AI added ${plural(res.analysed, 'mistake')}`)
      } else setAiMessage({ kind: 'info', text: res.message || 'No clear mistakes found.' })
    } catch (e: any) {
      setAiMessage({ kind: 'error', text: e.message || 'Could not analyse this review' })
    } finally {
      setAnalysing(false)
    }
  }

  const submitMistake = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addForm.question.trim() || !addForm.fix.trim()) { toast('Add a short question and the fix', 'error'); return }
    setAdding(true)
    try {
      const opt = ROUTE_OPTIONS[Number(addForm.routeIndex)] || ROUTE_OPTIONS[0]
      const res = await post(`/review/${selected.id}/mistakes`, {
        topic: addForm.topic || 'General', question: addForm.question, what_happened: addForm.what_happened,
        why_lost: addForm.why_lost, fix: addForm.fix, marks_lost: Number(addForm.marks_lost) || 0,
        severity: addForm.severity, practice_route: opt.route, practice_label: opt.route ? opt.label : '', lesson_id: opt.lesson,
      })
      applyPayload(res.payload)
      setOpenMistake(res.mistake.id)
      setShowAdd(false)
      setStatusFilter('all')
      setAddForm({ topic: '', question: '', what_happened: '', why_lost: '', fix: '', marks_lost: '1', severity: 'medium', routeIndex: '0' })
      setTab('mistakes')
      toast('Mistake added — now practise the fix')
    } catch (err: any) {
      toast(err.message || 'Could not add mistake', 'error')
    } finally {
      setAdding(false)
    }
  }

  const deleteReview = async () => {
    if (selected.kind === 'seeded') return
    if (!window.confirm(`Remove “${selected.title}” from your reviews? The file stays in your Library.`)) return
    try {
      await del(`/review/${selected.id}`)
      toast('Review removed — the file is still in your Library')
      navigate('/review')
    } catch (e: any) { toast(e.message || 'Could not remove review', 'error') }
  }

  const needsSettingsLink = aiMessage && /settings|offline|api key|online/i.test(aiMessage.text)

  return (
    <div className="page wide review-detail-page">
      <button className="back-link" onClick={() => navigate('/review')}><ArrowLeft size={15} /> All reviews</button>

      <div className="review-detail-head">
        <div className="review-detail-headline">
          <div className="module-badges">
            <span className={cls('badge', selected.unit_id === 'unit3' ? 'unit3' : 'unit4')}>{unitLabel(selected.unit_id)}</span>
            {selected.kind === 'upload' ? <span className="badge purple"><FileUp size={12} /> Uploaded</span> : <span className="badge outline"><FileCheck2 size={12} /> From your marks</span>}
            {selected.editor && <span className="badge outline"><Workflow size={12} /> Editable flowchart</span>}
          </div>
          <h1>{selected.title}</h1>
          <p>{selected.summary}</p>
          {selected.stats.total > 0 && (
            <div className="review-inline-stats">
              <span><CheckCircle2 size={14} /> {selected.stats.fixed} of {selected.stats.total} fixed</span>
              {selected.stats.marks_targeted > 0 && <span><Target size={14} /> {selected.stats.marks_recovered}/{selected.stats.marks_targeted} marks recovered</span>}
              {selected.stats.open > 0 && <span>{selected.stats.open} still to fix</span>}
            </div>
          )}
        </div>
        <div className="review-detail-actions">
          {selected.file && <button className="btn btn-secondary" onClick={() => setTab('paper')}><Eye /> View paper</button>}
          {selected.editor && <button className="btn btn-primary" onClick={() => navigate(selected.editor.href)}><Workflow /> Open in Flowchart builder</button>}
          {selected.kind !== 'seeded' && (
            <button className="btn btn-ghost btn-sm review-remove-btn" onClick={deleteReview}><Trash2 /> Remove review</button>
          )}
        </div>
      </div>

      <div className="detail-tabs" role="tablist" aria-label="Review sections">
        {[
          { key: 'mistakes' as TabKey, label: 'Mistakes', icon: ListChecks, count: selected.mistakes.length },
          { key: 'paper' as TabKey, label: 'Your paper', icon: FileText },
          { key: 'ai' as TabKey, label: 'Add mistakes', icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon
          return (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={cls('detail-tab', tab === t.key && 'active')} onClick={() => setTab(t.key)}>
              <Icon size={16} /> {t.label}
              {t.count !== undefined && <span className="detail-tab-count">{t.count}</span>}
            </button>
          )
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
          {tab === 'mistakes' && (
            <div className="review-tab-panel">
              {selected.editor && (
                <div className="editor-cta card">
                  <div className="editor-cta-icon"><Workflow /></div>
                  <div className="editor-cta-body">
                    <strong>Fix the actual flowchart</strong>
                    <p>Your submitted Activity 1 chart is loaded in the Flowchart builder with its five mistakes already on the canvas. Edit it there and press “Check my work” — the same rubric scores it out of 10.</p>
                  </div>
                  <button className="btn btn-primary" onClick={() => navigate(selected.editor.href)}><FilePenLine /> Edit my flowchart <ArrowRight /></button>
                </div>
              )}

              {selected.mistakes.length > 0 && (
                <div className="mistakes-toolbar">
                  <div className="seg seg-sm" role="group" aria-label="Filter mistakes">
                    {FILTERS.map((f) => (
                      <button key={f.key} className={cls(statusFilter === f.key && 'active')} onClick={() => setStatusFilter(f.key as any)}>
                        {f.label} <span className="seg-count">{counts[f.key as keyof typeof counts]}</span>
                      </button>
                    ))}
                  </div>
                  <span className="card-sub">Tap a card to see what you did, why it cost marks and how to fix it.</span>
                </div>
              )}

              {filteredMistakes.length === 0 && (
                <div className="card empty-state">
                  <div className="empty-icon"><CheckCircle2 /></div>
                  <h3>{selected.mistakes.length === 0 ? 'No mistakes recorded yet' : statusFilter === 'fixed' ? 'Nothing marked fixed yet' : 'Nothing in this view'}</h3>
                  <p>{selected.mistakes.length === 0 ? 'Upload the paper, open Add mistakes and add what went wrong — or let AI read it for you once Online mode and your key are set.' : 'Try another filter or mark a card Practising when you start working on it.'}</p>
                  {selected.mistakes.length === 0 && <button className="btn btn-primary" onClick={() => setTab('ai')}><Plus /> Add a mistake</button>}
                </div>
              )}

              <div className="mistake-list clean">
                {filteredMistakes.map((m: any, idx: number) => {
                  const isOpen = openMistake === m.id
                  const meta = statusMeta(m.status)
                  return (
                    <motion.article key={m.id} layout="position" className={cls('card mistake-card clean', isOpen && 'open', `status-${m.status}`, `sev-${m.severity}`)}>
                      <button className="mistake-head clean" onClick={() => setOpenMistake(isOpen ? null : m.id)} aria-expanded={isOpen}>
                        <span className="mistake-num">{String(idx + 1).padStart(2, '0')}</span>
                        <span className="mistake-head-body">
                          <span className="mistake-eyebrow">{m.topic} · {severityLabel(m.severity)}</span>
                          <strong>{m.question}</strong>
                        </span>
                        <span className="mistake-head-right">
                          {m.marks_lost > 0 && <span className="mistake-marks">−{m.marks_lost} mark{m.marks_lost === 1 ? '' : 's'}</span>}
                          <span className={cls('badge', meta.color)}>{meta.label}</span>
                          <ChevronDown size={18} className={cls('mistake-chev', isOpen && 'rot')} />
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div className="mistake-body clean" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
                            <div className="mistake-body-inner">
                              <div className="mistake-panel did">
                                <div className="mistake-label"><FileText size={14} /> What you did</div>
                                <p>{m.what_happened || 'No description added yet.'}</p>
                              </div>
                              <div className="mistake-two-col">
                                <div className="mistake-panel cost">
                                  <div className="mistake-label"><AlertTriangle size={14} /> Why it cost marks</div>
                                  <p>{m.why_lost || 'Add the examiner’s reason so the fix makes sense later.'}</p>
                                </div>
                                <div className="mistake-panel fix">
                                  <div className="mistake-label"><Wrench size={14} /> How to fix it</div>
                                  <p>{m.fix}</p>
                                </div>
                              </div>
                              <div className="mistake-actions">
                                <div className="mistake-actions-left">
                                  {m.editor_href && (
                                    <button className="btn btn-primary btn-sm" onClick={() => navigate(m.editor_href)}><Workflow /> Fix in flowchart editor <ArrowRight /></button>
                                  )}
                                  {m.practice_route && (
                                    <button className={cls('btn btn-sm', m.editor_href ? 'btn-secondary' : 'btn-primary')} onClick={() => navigate(m.practice_route)}>
                                      <RotateCcw /> {m.practice_label || 'Practise this fix'}
                                    </button>
                                  )}
                                  {m.lesson_id && <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/learn/${m.lesson_id}`)}><BookOpen /> Relearn module</button>}
                                </div>
                                <div className="mistake-actions-right">
                                  <div className="seg seg-sm mistake-status-seg" role="group" aria-label="Mistake status">
                                    {STATUS_OPTIONS.map((s) => (
                                      <button key={s.key} className={cls(m.status === s.key && 'active')} onClick={() => updateStatus(m, s.key)}>
                                        {s.key === 'fixed' && <Check size={13} />} {s.label}
                                      </button>
                                    ))}
                                  </div>
                                  <button className="icon-btn danger" title="Delete mistake card" onClick={() => removeMistake(m)}><Trash2 /></button>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'paper' && (
            <div className="review-tab-panel">
              {selected.file ? (
                <div className="paper-tab">
                  <div className="paper-tab-head">
                    <div className="review-file-icon"><FileText /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{selected.file.name}</strong>
                      <small>{selected.file.doc_type || 'Document'} · {formatBytes(selected.file.size)} · {unitLabel(selected.file.unit_id)}</small>
                    </div>
                    <a className="btn btn-ghost btn-sm" href={`/api/library/files/${selected.file.id}/raw`} target="_blank" rel="noreferrer"><ExternalLink /> New tab</a>
                    <a className="btn btn-secondary btn-sm" href={`/api/library/files/${selected.file.id}/download`}><Download /> Download</a>
                  </div>
                  <PaperPanel file={selected.file} />
                </div>
              ) : (
                <div className="card empty-state">
                  <div className="empty-icon"><FileUp /></div>
                  <h3>No paper attached</h3>
                  <p>Upload the past paper or marked script for this review to read it here.</p>
                  <button className="btn btn-primary" onClick={() => setUploadOpen(true)}><Upload /> Upload paper</button>
                </div>
              )}
            </div>
          )}

          {tab === 'ai' && (
            <div className="review-tab-panel ai-tab">
              <section className="card card-pad ai-analysis-card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title"><Sparkles /> Read my paper with AI</h3>
                    <div className="card-sub">Atlas reads the paper text plus any notes you add, then creates mistake cards written directly to you.</div>
                  </div>
                  <span className={cls('badge', ai.status === 'online' ? 'green' : ai.status === 'offline' ? 'outline' : 'orange')}>
                    {ai.status === 'offline' ? 'Offline mode' : ai.configured ? `Online · ${ai.model_label}` : 'Online · key needed'}
                  </span>
                </div>

                {ai.mode === 'offline' ? (
                  <div className="ai-mode-note">
                    <Info size={15} />
                    <span>You’re in <strong>Offline mode</strong>, so AI analysis and web requests are off. Switch to Online in the top bar and add your API key in Settings → AI — or add mistakes yourself below.</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => navigate('/settings#ai')}><Settings /> AI settings</button>
                  </div>
                ) : !ai.configured ? (
                  <div className="ai-mode-note">
                    <Info size={15} />
                    <span>You’re in Online mode, but no API key is saved yet. Add your OpenCode key in Settings → AI to analyse papers automatically.</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => navigate('/settings#ai')}><Settings /> Add API key</button>
                  </div>
                ) : (
                  <div className="ai-mode-note ok">
                    <Sparkles size={15} />
                    <span>Connected to <strong>{ai.model_label}</strong> at <strong>{String(ai.effort)}</strong> effort. Your key stays on this Mac.</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => navigate('/settings#ai')}><Settings /> Change</button>
                  </div>
                )}

                <label className="ai-notes-field">
                  <span>Notes for the examiner (optional)</span>
                  <textarea className="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Paste examiner comments, the mark-scheme row, or what you remember going wrong…" />
                </label>
                <div className="ai-review-actions">
                  <button className="btn btn-primary" onClick={analyse} disabled={analysing}>
                    {analysing ? <Loader2 className="spin" /> : <Sparkles />} Analyse my paper
                  </button>
                  <button className="btn btn-secondary" onClick={() => setShowAdd((v) => !v)}>
                    {showAdd ? <X /> : <Plus />} {showAdd ? 'Close manual form' : 'Add a mistake myself'}
                  </button>
                </div>
                <AnimatePresence>
                  {aiMessage && (
                    <motion.div className={cls('review-ai-msg', aiMessage.kind)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                      <Info size={15} /><span>{aiMessage.text}</span>
                      {aiMessage.kind === 'success' && <button className="btn btn-secondary btn-sm" onClick={() => setTab('mistakes')}>Open mistakes <ArrowRight /></button>}
                      {needsSettingsLink && <button className="btn btn-secondary btn-sm" onClick={() => navigate('/settings#ai')}>Open AI settings <ArrowRight /></button>}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

              <AnimatePresence initial={false}>
                {showAdd && (
                  <motion.form className="card card-pad add-mistake-card clean" onSubmit={submitMistake} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <div className="card-header">
                      <div><h3 className="card-title"><Plus /> Add a mistake myself</h3><div className="card-sub">One card = one mistake. Write what you actually did and the exact fix.</div></div>
                      <button type="button" className="icon-btn" onClick={() => setShowAdd(false)}><X /></button>
                    </div>
                    <div className="add-mistake-grid">
                      <label className="span-2"><span>What did you do?</span><input className="input" value={addForm.question} onChange={(e) => setAddForm({ ...addForm, question: e.target.value })} placeholder="e.g. My length validation error message said 3–15 m" required /></label>
                      <label><span>Topic</span><input className="input" value={addForm.topic} onChange={(e) => setAddForm({ ...addForm, topic: e.target.value })} placeholder="e.g. Validation messages" list="review-topics" /></label>
                      <label><span>Marks lost</span><input className="input" type="number" min={0} max={30} step={0.5} value={addForm.marks_lost} onChange={(e) => setAddForm({ ...addForm, marks_lost: e.target.value })} /></label>
                      <label><span>Severity</span><select className="select" value={addForm.severity} onChange={(e) => setAddForm({ ...addForm, severity: e.target.value })}><option value="high">High impact</option><option value="medium">Medium impact</option><option value="low">Polish</option></select></label>
                      <label><span>Linked practice</span><select className="select" value={addForm.routeIndex} onChange={(e) => setAddForm({ ...addForm, routeIndex: e.target.value })}>{ROUTE_OPTIONS.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}</select></label>
                      <datalist id="review-topics"><option>Validation messages</option><option>Retry loops &amp; dead ends</option><option>Connectors &amp; clarity</option><option>Validation logic</option><option>Presence checks</option><option>Test plan</option><option>Python program</option><option>Pseudocode</option><option>Testing evidence</option><option>Evaluation</option><option>PID</option><option>Gantt &amp; costs</option><option>Checkpoint report</option><option>Sponsor email</option></datalist>
                      <label className="span-2"><span>What exactly did you write or draw?</span><textarea className="textarea" rows={2} value={addForm.what_happened} onChange={(e) => setAddForm({ ...addForm, what_happened: e.target.value })} placeholder="Quote your line, label or test row…" /></label>
                      <label className="span-2"><span>Why did it cost marks?</span><textarea className="textarea" rows={2} value={addForm.why_lost} onChange={(e) => setAddForm({ ...addForm, why_lost: e.target.value })} placeholder="What did the mark scheme or examiner want instead?" /></label>
                      <label className="span-2"><span>How to fix it</span><textarea className="textarea" rows={2} value={addForm.fix} onChange={(e) => setAddForm({ ...addForm, fix: e.target.value })} placeholder="Exact, doable fix you will practise…" required /></label>
                    </div>
                    <div className="add-mistake-foot">
                      <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                      <button type="submit" className="btn btn-primary" disabled={adding}>{adding ? <Loader2 className="spin" /> : <Plus />} Add mistake</button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <UploadReviewModal
        open={uploadOpen}
        defaultUnit={selected.unit_id === 'unit3' ? 'unit3' : 'unit4'}
        onClose={() => setUploadOpen(false)}
        onUploaded={(res) => navigate(`/review/${res.review_id}`)}
      />
    </div>
  )
}
