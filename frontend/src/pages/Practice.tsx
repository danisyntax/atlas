import React, { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, ArrowRight, BookOpen, ClipboardCheck, ClipboardList, Code2, FileQuestion, ListChecks, Workflow, Wrench, Zap,
} from 'lucide-react'
import FlowchartLab from '../practice/FlowchartLab'
import TestPlanLab from '../practice/TestPlanLab'
import PythonLab from '../practice/PythonLab'
import Unit3Lab from '../practice/Unit3Lab'
import ExamQuestionsLab from '../practice/ExamQuestionsLab'
import TrapsLab from '../practice/TrapsLab'
import FlashcardsLab from '../practice/FlashcardsLab'
import { cls } from '../utils'

const TABS = [
  {
    key: 'flowchart', label: 'Flowchart builder', short: 'Flowchart', icon: Workflow, group: 'labs',
    unit: 'Unit 4', tag: 'Activity 1', desc: 'Drag real BCS shapes onto a canvas, connect them and check your chart against the rubric.',
  },
  {
    key: 'testplan', label: 'Test Plan lab', short: 'Test plan', icon: ClipboardCheck, group: 'labs',
    unit: 'Unit 4', tag: 'Activity 3', desc: 'Write normal, abnormal and extreme tests — marked automatically with exact expected results.',
  },
  {
    key: 'python', label: 'Python lab', short: 'Python', icon: Code2, group: 'labs',
    unit: 'Unit 4', tag: 'Activity 4', desc: 'Write and run real Python with a mini IDE, then check it against the brief and scenario tests.',
  },
  {
    key: 'unit3', label: 'Unit 3 workspaces', short: 'Unit 3', icon: ClipboardList, group: 'labs',
    unit: 'Unit 3', tag: 'Parts A & B', desc: 'Build a PID, Gantt and cost plan, checkpoint report and sponsor email, one task at a time.',
  },
  {
    key: 'exam', label: 'Exam questions', short: 'Exam Qs', icon: FileQuestion, group: 'labs',
    unit: 'Units 3 & 4', tag: 'Exam papers', desc: 'Clean exam sheets with bold key facts — plus unlimited freshly generated papers and scenarios.',
  },
  {
    key: 'traps', label: 'Examiner traps', short: 'Traps', icon: Zap, group: 'quick',
    unit: 'Units 3 & 4', tag: '12 questions', desc: 'Spot the mistakes examiners warn about again and again. One quick question at a time.',
  },
  {
    key: 'flashcards', label: 'Flashcards', short: 'Cards', icon: BookOpen, group: 'quick',
    unit: 'Units 3 & 4', tag: '22 cards', desc: 'Active recall with spaced repetition — mark Again, Hard, Good or Easy.',
  },
]

export default function Practice() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const rawTab = searchParams.get('tab') || ''
  const active = TABS.find((t) => t.key === rawTab) || null
  const tab = active?.key || ''

  const setTab = (key: string) => {
    const next = new URLSearchParams()
    next.set('tab', key)
    setSearchParams(next)
  }

  const labs = useMemo(() => TABS.filter((t) => t.group === 'labs'), [])
  const quick = useMemo(() => TABS.filter((t) => t.group === 'quick'), [])

  if (!active) {
    return (
      <div className="page wide practice-home">
        <div className="page-header">
          <div>
            <h1 className="page-title">Practice</h1>
            <p className="page-sub">Pick one thing to work on. Every lab checks your answer, scores it out of 10 and gives you the next fix.</p>
          </div>
        </div>

        <div className="hub-section">
          <div className="hub-section-label">Labs <span>write it, run it, check it</span></div>
          <div className="practice-hub-grid">
            {labs.map((t, i) => {
              const Icon = t.icon
              return (
                <motion.button
                  key={t.key}
                  className="card practice-hub-card"
                  onClick={() => setTab(t.key)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.035, 0.2), duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="hub-card-top">
                    <span className={cls('hub-card-icon', t.key === 'python' ? 'green' : t.key === 'unit3' ? 'purple' : t.key === 'exam' ? 'orange' : 'blue')}><Icon /></span>
                    <div className="hub-card-badges">
                      <span className={cls('badge', t.unit === 'Unit 3' ? 'unit3' : t.unit === 'Unit 4' ? 'unit4' : 'outline')}>{t.unit}</span>
                      <span className="badge outline">{t.tag}</span>
                    </div>
                  </div>
                  <h2>{t.label}</h2>
                  <p>{t.desc}</p>
                  <span className="hub-card-cta">Open <ArrowRight size={15} /></span>
                </motion.button>
              )
            })}
          </div>
        </div>

        <div className="hub-section">
          <div className="hub-section-label">Quick recall <span>short warm-ups</span></div>
          <div className="practice-hub-grid two">
            {quick.map((t) => {
              const Icon = t.icon
              return (
                <button key={t.key} className="card practice-hub-card compact" onClick={() => setTab(t.key)}>
                  <div className="hub-card-top">
                    <span className={cls('hub-card-icon', t.key === 'traps' ? 'orange' : 'purple')}><Icon /></span>
                    <span className="badge outline">{t.tag}</span>
                  </div>
                  <h2>{t.label}</h2>
                  <p>{t.desc}</p>
                  <span className="hub-card-cta">Start <ArrowRight size={15} /></span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page wide practice-tool-page">
      <div className="practice-toolbar">
        <button className="btn btn-ghost btn-sm practice-back" onClick={() => navigate('/practice')}><ArrowLeft /> All practice</button>
        <div className="practice-toolbar-tabs" role="tablist" aria-label="Practice tools">
          {TABS.map((t) => {
            const Icon = t.icon
            return (
              <button key={t.key} role="tab" aria-selected={tab === t.key} className={cls('practice-tool-tab', tab === t.key && 'active')} onClick={() => setTab(t.key)} title={t.label}>
                {tab === t.key && <motion.span layoutId="practice-tab-bg" className="practice-tool-tab-bg" transition={{ type: 'spring', bounce: 0.12, duration: 0.4 }} />}
                <Icon />
                <span>{t.short}</span>
              </button>
            )
          })}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          {tab === 'flowchart' && <FlowchartLab />}
          {tab === 'testplan' && <TestPlanLab />}
          {tab === 'python' && <PythonLab />}
          {tab === 'unit3' && <Unit3Lab />}
          {tab === 'exam' && <ExamQuestionsLab />}
          {tab === 'traps' && <TrapsLab />}
          {tab === 'flashcards' && <FlashcardsLab />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
