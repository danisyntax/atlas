import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, HandHeart, Lightbulb, RotateCcw, Sparkles,
} from 'lucide-react'
import { InlineText } from '../components/ui'
import { useActiveUnit } from '../unitContext'
import { cls } from '../utils'
import { HOLD_MY_HAND, type TutorialBlock, type TutorialUnit } from '../holdmyhand/content'
import TutorialVisual from '../holdmyhand/visuals'
import './holdmyhand.css'

function Block({ block }: { block: TutorialBlock }) {
  if (block.kind === 'p') return <p className="hm-p"><InlineText text={block.text} /></p>
  if (block.kind === 'bullets') {
    return (
      <ul className="hm-bullets">
        {block.items.map((it, i) => <li key={i}><InlineText text={it} /></li>)}
      </ul>
    )
  }
  if (block.kind === 'steps') {
    return (
      <ol className="hm-steps-list">
        {block.items.map((it, i) => (
          <li key={i}>
            <span className="hm-step-num">{i + 1}</span>
            <span><InlineText text={it} /></span>
          </li>
        ))}
      </ol>
    )
  }
  if (block.kind === 'callout') {
    const tone = block.tone || 'tip'
    const Icon = tone === 'warn' ? AlertCircle : tone === 'key' ? Sparkles : Lightbulb
    return (
      <div className={cls('hm-callout', tone)}>
        <span className="hm-callout-icon"><Icon size={15} /></span>
        <div>
          <strong>{block.title}</strong>
          <p><InlineText text={block.text} /></p>
        </div>
      </div>
    )
  }
  if (block.kind === 'frames') {
    return (
      <div className="hm-frames">
        <div className="hm-section-label"><HandHeart size={13} /> {block.title}</div>
        <div className="hm-frame-list">
          {block.items.map((it, i) => (
            <div className="hm-frame" key={i}>
              <span className="hm-frame-label">{it.label}</span>
              <p><InlineText text={it.text} /></p>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="hm-table-wrap">
      <table className="hm-table">
        <thead>
          <tr>{block.headers.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((row, ri) => (
            <tr key={ri}>{row.map((cell, ci) => <td key={ci}><InlineText text={cell} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Blocks({ blocks }: { blocks: TutorialBlock[] }) {
  return <>{blocks.map((b, i) => <Block key={i} block={b} />)}</>
}

function StepSidebar({ unit, stepIndex, onJump }: { unit: TutorialUnit; stepIndex: number; onJump: (i: number) => void }) {
  const done = stepIndex >= unit.steps.length
  const pct = Math.round((Math.min(stepIndex + (done ? 0 : 1), unit.steps.length) / unit.steps.length) * 100)
  return (
    <aside className="card hm-sidebar" aria-label="HoldMyHand steps">
      <div className="hm-side-head">
        <span className={cls('badge', unit.id === 'unit3' ? 'unit3' : 'unit4')}>Unit {unit.id === 'unit3' ? '3' : '4'} · {unit.code}</span>
        <strong>{unit.title}</strong>
        <span>{unit.tagline}</span>
      </div>
      <div className="hm-side-progress">
        <div className="hm-side-progress-top">
          <span>{done ? 'Walkthrough complete' : `Step ${stepIndex + 1} of ${unit.steps.length}`}</span>
          <strong>{pct}%</strong>
        </div>
        <div className="hm-progress"><span style={{ width: `${pct}%` }} /></div>
      </div>
      <nav className="hm-step-nav">
        {unit.chapters.map((chapter) => {
          const items = unit.steps.map((s, i) => ({ ...s, index: i })).filter((s) => s.chapter === chapter)
          if (!items.length) return null
          return (
            <div className="hm-chapter-group" key={chapter}>
              <div className="hm-chapter-label">{chapter}</div>
              {items.map((s) => {
                const active = s.index === stepIndex
                const complete = s.index < stepIndex || done
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={cls('hm-step-link', active && 'active', complete && 'complete')}
                    onClick={() => onJump(s.index)}
                    aria-current={active ? 'step' : undefined}
                  >
                    <span className="hm-step-dot">{complete ? <Check size={11} /> : s.index + 1}</span>
                    <span className="hm-step-link-text"><strong>{s.title}</strong><small>{s.kicker}</small></span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}

function Completion({ unit, onBack, onRestart, onPractice }: { unit: TutorialUnit; onBack: () => void; onRestart: () => void; onPractice: () => void }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className="card hm-stage hm-complete"
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="hm-complete-art">
        <motion.span className="hm-complete-ring" initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.35, duration: 0.6 }}>
          <CheckCircle2 size={34} />
        </motion.span>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span
            key={i}
            className={cls('hm-confetti', `c${i}`)}
            initial={reduce ? false : { opacity: 0, scale: 0, x: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], scale: [0.6, 1, 0.7], x: [0, (i - 2.5) * 22], y: [0, -34 - (i % 3) * 12] }}
            transition={{ duration: 1.1, delay: 0.1 + i * 0.06, ease: 'easeOut' }}
          />
        ))}
      </div>
      <div className="eyebrow">Walkthrough complete</div>
      <h2>You’ve walked through the whole {unit.id === 'unit3' ? 'Unit 3' : 'Unit 4'} exam</h2>
      <p className="hm-lead">You now know what each activity asks for, how to structure it and what to write. Keep this page open as a reference while you practise — or jump back to any step.</p>
      <div className="hm-complete-actions">
        <button type="button" className="btn btn-secondary" onClick={onBack}><ArrowLeft /> Back to last step</button>
        <button type="button" className="btn btn-secondary" onClick={onRestart}><RotateCcw /> Start again</button>
        <button type="button" className="btn btn-primary" onClick={onPractice}>Open {unit.id === 'unit3' ? 'Unit 3' : 'Unit 4'} practice <ArrowRight /></button>
      </div>
    </motion.div>
  )
}

export default function HoldMyHand() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { activeUnit } = useActiveUnit()
  const reduce = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const urlUnit = searchParams.get('unit')
  const unitId: 'unit4' | 'unit3' = urlUnit === 'unit3' || urlUnit === 'unit4' ? urlUnit : activeUnit
  const unit = HOLD_MY_HAND[unitId]
  const savedStep = (() => {
    try {
      const raw = Number(localStorage.getItem(`atlas:holdmyhand:${unitId}`))
      return Number.isFinite(raw) && raw >= 0 ? raw : 0
    } catch { return 0 }
  })()
  const urlStepRaw = searchParams.get('step')
  const requestedStep = urlStepRaw !== null && Number.isFinite(Number(urlStepRaw)) ? Number(urlStepRaw) : savedStep
  const safeStep = Math.max(0, Math.min(unit.steps.length, requestedStep))
  const done = safeStep >= unit.steps.length
  const step = done ? null : unit.steps[safeStep]
  const isLast = safeStep === unit.steps.length - 1
  const progressPct = Math.round((Math.min(safeStep + (done ? 0 : 1), unit.steps.length) / unit.steps.length) * 100)
  const [replayKey, setReplayKey] = useState(0)

  useEffect(() => {
    try { localStorage.setItem(`atlas:holdmyhand:${unitId}`, String(safeStep)) } catch {}
  }, [unitId, safeStep])

  const setUrl = (nextUnit: 'unit4' | 'unit3', index: number) => {
    const params = new URLSearchParams()
    params.set('unit', nextUnit)
    params.set('step', String(index))
    setSearchParams(params, { replace: true })
  }
  const goTo = (index: number) => {
    const next = Math.max(0, Math.min(unit.steps.length, index))
    setReplayKey(0)
    setUrl(unitId, next)
    window.setTimeout(() => {
      if (window.innerWidth <= 960) stageRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    }, 40)
  }
  const next = () => goTo(safeStep + 1)
  const back = () => goTo(safeStep - 1)
  const switchTutorialUnit = (nextUnit: 'unit4' | 'unit3') => {
    if (nextUnit === unitId) return
    setReplayKey(0)
    setUrl(nextUnit, 0)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(safeStep + 1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(safeStep - 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeStep, unitId])

  const mobileSteps = useMemo(() => unit.steps.map((s, i) => ({ id: s.id, label: `${i + 1}. ${s.title}`, index: i })), [unit])

  return (
    <div className="page wide holdmyhand-page">
      <div className="hm-page-head">
        <div>
          <div className="hm-eyebrow"><HandHeart size={14} /> Guided exam walkthrough</div>
          <h1 className="page-title">HoldMyHand</h1>
          <p className="page-sub">Read it like a story, press <strong>Next</strong> at your own pace, and see exactly how to answer every activity — from the first minute to the final checklist.</p>
        </div>
        <div className="hm-unit-switch seg seg-sm" role="group" aria-label="HoldMyHand unit">
          <button type="button" className={cls(unitId === 'unit4' && 'active')} onClick={() => switchTutorialUnit('unit4')} aria-pressed={unitId === 'unit4'}>
            <span className="dot unit4" /> Unit 4 · 31771H
          </button>
          <button type="button" className={cls(unitId === 'unit3' && 'active')} onClick={() => switchTutorialUnit('unit3')} aria-pressed={unitId === 'unit3'}>
            <span className="dot unit3" /> Unit 3 · 31770H
          </button>
        </div>
      </div>

      <div className="hm-shell">
        <StepSidebar unit={unit} stepIndex={safeStep} onJump={goTo} />

        <div className="hm-main" ref={stageRef}>
          <div className="hm-mobile-bar">
            <select
              className="input hm-mobile-select"
              value={done ? unit.steps.length : safeStep}
              onChange={(e) => goTo(Number(e.target.value))}
              aria-label="Jump to a HoldMyHand step"
            >
              {mobileSteps.map((s) => <option key={s.id} value={s.index}>{s.label}</option>)}
              <option value={unit.steps.length}>✓ Walkthrough complete</option>
            </select>
            <span>{done ? 'Complete' : `${safeStep + 1} / ${unit.steps.length}`}</span>
          </div>

          {done ? (
            <Completion
              unit={unit}
              onBack={() => goTo(unit.steps.length - 1)}
              onRestart={() => goTo(0)}
              onPractice={() => navigate(unit.practiceHref)}
            />
          ) : step ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.article
                key={`${unitId}-${step.id}`}
                className="card hm-stage"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="hm-stage-head">
                  <div>
                    <div className="hm-step-meta">
                      <span className="hm-chapter-pill">{step.chapter}</span>
                      <span>{step.kicker}</span>
                    </div>
                    <h2>{step.title}</h2>
                  </div>
                  <span className="hm-step-count">{safeStep + 1} / {unit.steps.length}</span>
                </div>
                <p className="hm-lead"><InlineText text={step.lead} /></p>

                <div className="hm-visual-panel">
                  <div className="hm-visual-top">
                    <span className="hm-viz-label"><Sparkles size={12} /> Watch it happen</span>
                    <button type="button" className="hm-replay-btn" onClick={() => setReplayKey((k) => k + 1)} title="Replay animation">
                      <RotateCcw size={12} /> Replay
                    </button>
                  </div>
                  <TutorialVisual key={`${step.id}-${replayKey}`} kind={step.visual} />
                </div>

                <div className="hm-body">
                  <Blocks blocks={step.body} />
                </div>

                <div className="hm-nav">
                  <button type="button" className="btn btn-secondary hm-back-btn" onClick={back} disabled={safeStep === 0}>
                    <ArrowLeft /> Back
                  </button>
                  <div className="hm-nav-progress" aria-hidden="true">
                    <div className="hm-progress"><span style={{ width: `${progressPct}%` }} /></div>
                    <small>{unit.id === 'unit3' ? 'Unit 3' : 'Unit 4'} · {unit.code}</small>
                  </div>
                  <button type="button" className="btn btn-primary hm-next-btn" onClick={next}>
                    {isLast ? 'Finish walkthrough' : 'Next step'} <ArrowRight />
                  </button>
                </div>
              </motion.article>
            </AnimatePresence>
          ) : null}
        </div>
      </div>
    </div>
  )
}
