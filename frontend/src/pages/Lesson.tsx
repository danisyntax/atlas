import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronRight, Clock, FileText, Lightbulb, Play, RotateCcw, Sparkles, Trophy, X, XCircle } from 'lucide-react'
import { get, post } from '../api'
import { useToast } from '../components/toast'
import { CardBody, ErrorState, InlineText, LessonIcon, ScoreRing, Spinner } from '../components/ui'
import { cls, unitLabel } from '../utils'

export default function Lesson() {
  const { lessonId } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [answered, setAnswered] = useState(false)
  const [quizCorrect, setQuizCorrect] = useState(0)
  const [quizTotal, setQuizTotal] = useState(0)
  const [finished, setFinished] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [allLessons, setAllLessons] = useState<any[]>([])

  const load = () => {
    if (!lessonId) return
    setError('')
    setData(null)
    setSaveState('idle')
    get(`/lessons/${lessonId}`)
      .then((d) => {
        setData(d)
        const total = d.lesson.cards.length
        const done = Number(d.progress?.cards_done || 0)
        const completed = Boolean(d.progress?.completed)
        // cards_done = cards already finished; when not complete, resume on the next card.
        setIndex(completed ? Math.max(0, total - 1) : Math.min(Math.max(0, done), Math.max(0, total - 1)))
        setQuizCorrect(Number(d.progress?.quiz_correct || 0))
        setQuizTotal(Number(d.progress?.quiz_total || 0))
        setSelected(null); setAnswered(false); setFinished(completed)
      })
      .catch((e) => setError(e.message))
    get('/lessons').then((d) => setAllLessons(d.lessons || [])).catch(() => {})
  }
  useEffect(() => { load() }, [lessonId])

  const lesson = data?.lesson
  const cards = lesson?.cards || []
  const card = cards[index]
  const hasCheck = Boolean(card?.check)
  const isLast = index === cards.length - 1

  const nextLesson = useMemo(() => {
    if (!allLessons.length || !lessonId) return null
    return allLessons.find((l) => !l.completed && l.id !== lessonId) || allLessons.find((l) => l.id !== lessonId) || null
  }, [allLessons, lessonId])

  const saveProgress = async (cardsDone: number, opts: { completed?: boolean; quizCorrect?: number; quizTotal?: number } = {}) => {
    if (!lessonId) return null
    setSaving(true); setSaveState('saving')
    const payload = {
      cards_done: cardsDone, completed: opts.completed || false,
      quiz_correct: opts.quizCorrect ?? quizCorrect, quiz_total: opts.quizTotal ?? quizTotal,
    }
    let lastErr: any = null
    // Persist to SQLite now; retry transient errors so progress is never silently dropped.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await post(`/lessons/${lessonId}/progress`, payload)
        setData((prev: any) => (prev ? { ...prev, progress: res.progress } : prev))
        setSaveState('saved')
        window.dispatchEvent(new CustomEvent('atlas:progress-updated', { detail: { source: 'lesson', lesson_id: lessonId } }))
        if (res.plan_completed?.length) toast(`Plan task ticked: ${res.plan_completed[0].title}`)
        setSaving(false)
        return res
      } catch (e: any) {
        lastErr = e
        if (attempt < 2) await new Promise((r) => window.setTimeout(r, 350 * (attempt + 1)))
      }
    }
    setSaving(false); setSaveState('error')
    toast(lastErr?.message || 'Could not save progress. Check the Atlas server and try again.', 'error')
    return null
  }

  const pickOption = async (i: number) => {
    if (answered) return
    setSelected(i)
    setAnswered(true)
    const correct = i === card.check.answer
    const newCorrect = quizCorrect + (correct ? 1 : 0)
    const newTotal = quizTotal + 1
    setQuizCorrect(newCorrect)
    setQuizTotal(newTotal)
    // Answering the quick check saves immediately, but the card only counts as done when you press Next.
    await saveProgress(Math.max(Number(data?.progress?.cards_done || 0), index), { quizCorrect: newCorrect, quizTotal: newTotal })
  }

  const goNext = async () => {
    if (!lesson) return
    if (isLast) {
      const res = await saveProgress(cards.length, { completed: true })
      if (!res) return
      setFinished(true)
      toast('Module complete — saved to your progress')
      return
    }
    const savedBefore = Number(data?.progress?.cards_done || 0)
    const res = await saveProgress(Math.max(savedBefore, index + 1))
    if (!res) return
    const ni = index + 1
    setIndex(ni)
    setSelected(null)
    setAnswered(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goBack = () => {
    if (index === 0) return
    setIndex(index - 1)
    setSelected(null)
    setAnswered(false)
  }

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data || !lesson) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Opening module…</p></div></div></div>

  const progressPct = cards.length ? ((finished ? cards.length : index + 1) / cards.length) * 100 : 0
  const correctPct = quizTotal ? Math.round((quizCorrect / quizTotal) * 100) : 0

  return (
    <div className="page lesson-page">
      <Link to="/learn" className="back-link"><ArrowLeft /> All modules</Link>

      <div className="lesson-head">
        <div className="lesson-head-main">
          <LessonIcon name={lesson.icon} unit={lesson.unit_id} />
          <div>
            <div className="lesson-head-badges">
              <span className={cls('badge', lesson.unit_id === 'unit3' ? 'unit3' : 'unit4')}>{unitLabel(lesson.unit_id)}</span>
              {lesson.priority && <span className="badge orange">Exam priority</span>}
              <span className="badge outline"><Clock size={12} /> {lesson.minutes} min</span>
            </div>
            <h1 className="lesson-title">{lesson.title}</h1>
            <p className="page-sub" style={{ marginTop: 4 }}>{lesson.subtitle}</p>
          </div>
        </div>
        <div className="lesson-source"><FileText size={14} /> {lesson.source}</div>
      </div>

      <div className="lesson-progress-row">
        <div className="progress" style={{ flex: 1 }}><span style={{ width: `${progressPct}%` }} /></div>
        {saveState !== 'idle' && (
          <span className={cls('lesson-save-state', saveState)}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Not saved — retry'}
          </span>
        )}
        <span>{finished ? 'Completed' : `Card ${index + 1} of ${cards.length}`}</span>
      </div>

      {finished ? (
        <motion.div className="card lesson-complete" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}>
          <div className="lesson-complete-glow" />
          <div className="complete-trophy"><Trophy /></div>
          <span className="eyebrow">Module complete</span>
          <h2>Nice work — {lesson.title} is done.</h2>
          <p>You moved through {cards.length} short cards. Quick checks are there to wake up recall, not to grade you.</p>
          {quizTotal > 0 && (
            <div className="complete-stats">
              <ScoreRing score={correctPct} max={100} size={92} subtitle="%" />
              <div>
                <strong>{quizCorrect} of {quizTotal} quick checks correct</strong>
                <p>{correctPct >= 80 ? 'Strong understanding — lock it in with a practice run.' : correctPct >= 50 ? 'Good start — a short practice run will expose the gaps.' : 'Worth another pass later today, then try a 5-minute practice.'}</p>
              </div>
            </div>
          )}
          <div className="complete-actions">
            {lesson.practice?.to && <button className="btn btn-primary" onClick={() => navigate(lesson.practice.to)}><Play /> {lesson.practice.label || 'Practise this'}</button>}
            {nextLesson && <button className="btn btn-secondary" onClick={() => navigate(`/learn/${nextLesson.id}`)}>Next: {nextLesson.title} <ArrowRight /></button>}
            <button className="btn btn-ghost" onClick={() => { setFinished(false); setIndex(0); setSelected(null); setAnswered(false) }}><RotateCcw /> Review cards</button>
          </div>
        </motion.div>
      ) : (
        <div className="lesson-grid">
          <div>
            <AnimatePresence mode="wait">
              <motion.article
                key={index}
                className="card lesson-card"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="eyebrow">{lesson.title} · Card {index + 1}</div>
                <h2>{card.title}</h2>
                <CardBody lines={card.body} />

                {card.example && (
                  <div className="lesson-example">
                    <div className="lesson-example-title"><Sparkles size={14} /> {card.example.title}</div>
                    {card.example.lines.map((ln: string, i: number) => <div key={i} className="lesson-example-line">{ln}</div>)}
                  </div>
                )}

                {card.callout && (
                  <div className="lesson-callout">
                    <Lightbulb />
                    <div><InlineText text={card.callout} /></div>
                  </div>
                )}

                {hasCheck && (
                  <div className="quick-check">
                    <div className="quick-check-head"><span className="quick-check-label">Quick check</span><span className="card-sub">No marks — just recall</span></div>
                    <div className="quick-check-q">{card.check.question}</div>
                    <div className="quick-check-options">
                      {card.check.options.map((opt: string, i: number) => {
                        const isCorrect = i === card.check.answer
                        const isPicked = selected === i
                        let clsName = 'quick-option'
                        if (answered) {
                          if (isCorrect) clsName += ' correct'
                          else if (isPicked) clsName += ' wrong'
                          else clsName += ' dim'
                        }
                        return (
                          <button key={i} className={clsName} onClick={() => pickOption(i)} disabled={answered}>
                            <span className="quick-option-letter">{String.fromCharCode(65 + i)}</span>
                            <span>{opt}</span>
                            {answered && isCorrect && <Check size={16} />}
                            {answered && isPicked && !isCorrect && <X size={16} />}
                          </button>
                        )
                      })}
                    </div>
                    <AnimatePresence>
                      {answered && (
                        <motion.div className={cls('quick-feedback', selected === card.check.answer ? 'correct' : 'wrong')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                          {selected === card.check.answer ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                          <div><strong>{selected === card.check.answer ? 'Correct.' : `Not quite — the answer is ${String.fromCharCode(65 + card.check.answer)}.`}</strong> {card.check.explain}</div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <div className="lesson-card-foot">
                  <button className="btn btn-ghost" onClick={goBack} disabled={index === 0}><ArrowLeft /> Back</button>
                  <div className="lesson-dots">
                    {cards.map((_: any, i: number) => <span key={i} className={cls('lesson-dot', i === index && 'active', i < index && 'done')} />)}
                  </div>
                  <button className="btn btn-primary" onClick={goNext} disabled={saving}>
                    {saving ? <Spinner /> : isLast ? <Check /> : null}
                    {isLast ? 'Finish module' : 'Next card'} {!isLast && <ArrowRight />}
                  </button>
                </div>
              </motion.article>
            </AnimatePresence>
          </div>

          <aside className="lesson-rail">
            <div className="card card-pad">
              <div className="card-header"><h3 className="card-title"><BookOpen /> In this module</h3></div>
              <div className="lesson-step-list">
                {cards.map((c: any, i: number) => (
                  <button key={i} className={cls('lesson-step', i === index && 'active', i < index && 'done')} onClick={() => { setIndex(i); setSelected(null); setAnswered(false) }}>
                    <span className="lesson-step-num">{i < index ? <Check size={12} /> : i + 1}</span>
                    <span>{c.title}</span>
                  </button>
                ))}
              </div>
            </div>
            {lesson.practice?.to && (
              <div className="card card-pad practice-nudge">
                <div className="stat-icon purple"><Play /></div>
                <h3>Turn theory into marks</h3>
                <p>Reading alone won’t move your grade. Try the interactive tool and press <strong>Check my work</strong> for a score out of 10.</p>
                <button className="btn btn-primary btn-sm btn-block" onClick={() => navigate(lesson.practice.to)}>{lesson.practice.label || 'Practise this'} <ChevronRight /></button>
              </div>
            )}
            <div className="lesson-tip">
              <Lightbulb size={15} />
              <span>Stuck? <Link to={`/tutor?q=${encodeURIComponent(`Explain "${card?.title}" from ${lesson.title} simply`)}`}>Ask the Tutor</Link> about this card.</span>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
