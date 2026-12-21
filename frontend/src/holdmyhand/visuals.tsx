import React from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  AlertCircle, ArrowRight, Calendar, Check, CheckCircle2, Circle, Clock, FileText, ListChecks, Mail,
  MessageCircle, ShieldCheck, Sparkles, Target, TrendingUp, Users,
} from 'lucide-react'
import type { VisualKey } from './content'

const EASE = [0.22, 1, 0.36, 1] as const

function Reveal({ children, delay = 0, reduce, className = '' }: { children: React.ReactNode; delay?: number; reduce: boolean | null; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: reduce ? 0 : delay, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------------ */
/* Code rendering                                                      */
/* ------------------------------------------------------------------ */

const PY_KW = new Set(['while', 'True', 'False', 'None', 'try', 'except', 'ValueError', 'if', 'elif', 'else', 'break', 'print', 'for', 'in', 'def', 'return', 'with', 'as', 'open', 'float', 'int', 'input', 'not', 'and', 'or', 'pass', 'continue', 'START', 'END', 'OUTPUT', 'INPUT', 'SET', 'WHILE', 'ENDWHILE', 'IF', 'THEN', 'ELSE', 'ENDIF', 'FOR', 'NEXT', 'AND', 'OR'])

function pyTokens(line: string) {
  const parts: React.ReactNode[] = []
  const re = /(#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b([A-Za-z_][A-Za-z0-9_]*)\b|(\b\d+(?:\.\d+)?\b)/g
  let last = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push(line.slice(last, m.index))
    if (m[1]) parts.push(<span key={key++} className="hm-tok-com">{m[1]}</span>)
    else if (m[2]) parts.push(<span key={key++} className="hm-tok-str">{m[2]}</span>)
    else if (m[3]) parts.push(<span key={key++} className={PY_KW.has(m[3]) ? 'hm-tok-kw' : ''}>{m[3]}</span>)
    else if (m[4]) parts.push(<span key={key++} className="hm-tok-num">{m[4]}</span>)
    last = m.index + m[0].length
  }
  if (last < line.length) parts.push(line.slice(last))
  return parts
}

function CodeCard({ file, lines, highlight = [], caption, reduce }: { file: string; lines: string[]; highlight?: number[]; caption?: string; reduce: boolean | null }) {
  return (
    <div className="hm-code-card">
      <div className="hm-code-top">
        <span className="hm-code-dots" aria-hidden><i /><i /><i /></span>
        <span className="hm-code-file">{file}</span>
        <span className="hm-code-lang">Python 3</span>
      </div>
      <div className="hm-code-body">
        {lines.map((line, i) => (
          <motion.div
            key={i}
            className={`hm-code-line${highlight.includes(i) ? ' hl' : ''}`}
            initial={reduce ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28, delay: reduce ? 0 : 0.12 + i * 0.09, ease: EASE }}
          >
            <span className="hm-code-num">{i + 1}</span>
            <code>{line ? pyTokens(line) : '\u00a0'}</code>
          </motion.div>
        ))}
      </div>
      {caption && <div className="hm-code-caption">{caption}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Unit 4 visuals                                                      */
/* ------------------------------------------------------------------ */

function U4MapVisual({ reduce }: { reduce: boolean | null }) {
  const items = [
    { n: '1', name: 'Flowchart', marks: 10, time: '1h 10m', pct: 19 },
    { n: '2', name: 'Pseudocode', marks: 10, time: '1h 10m', pct: 19 },
    { n: '3', name: 'Test plan', marks: 6, time: '35m', pct: 10 },
    { n: '4', name: 'Program + testing', marks: 30, time: '2h 20m', pct: 39 },
    { n: '5', name: 'Evaluation', marks: 12, time: '45m', pct: 13 },
  ]
  return (
    <div className="hm-viz hm-viz-map">
      <div className="hm-map-head">
        <span className="hm-viz-eyebrow">One scenario · 68 marks · 6 hours</span>
        <span className="hm-viz-badge"><Clock size={12} /> 6h supervised</span>
      </div>
      <div className="hm-map-list">
        {items.map((it, i) => (
          <Reveal key={it.n} delay={0.08 + i * 0.1} reduce={reduce} className="hm-map-row">
            <span className="hm-map-num">{it.n}</span>
            <div className="hm-map-info">
              <strong>{it.name}</strong>
              <small>{it.time}</small>
            </div>
            <div className="hm-map-bar"><motion.span initial={reduce ? false : { width: 0 }} animate={{ width: `${it.pct}%` }} transition={{ duration: 0.6, delay: reduce ? 0 : 0.25 + i * 0.1, ease: EASE }} /></div>
            <span className="hm-map-marks">{it.marks} marks</span>
          </Reveal>
        ))}
      </div>
    </div>
  )
}

function BriefMineU4Visual({ reduce }: { reduce: boolean | null }) {
  const groups = [
    { label: 'INPUTS', tone: 'blue', items: ['customer name', 'quantity', 'type / option'] },
    { label: 'VALIDATE', tone: 'orange', items: ['number?', '5–100', 'multiples of 5'] },
    { label: 'PROCESS', tone: 'purple', items: ['band table', 'price × qty', 'VAT 20%'] },
    { label: 'OUTPUT', tone: 'green', items: ['itemised quote', 'total + VAT', '2 d.p.'] },
  ]
  return (
    <div className="hm-viz hm-viz-brief">
      <div className="hm-brief-paper" aria-hidden>
        <span className="hm-paper-line w90" /><span className="hm-paper-line w70" /><span className="hm-paper-line w82" />
        <span className="hm-paper-line w55" /><span className="hm-paper-line w76" />
        <motion.span className="hm-paper-scan" initial={reduce ? false : { top: '-10%' }} animate={{ top: '110%' }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }} />
      </div>
      <div className="hm-brief-groups">
        {groups.map((g, gi) => (
          <Reveal key={g.label} delay={0.12 + gi * 0.14} reduce={reduce} className={`hm-brief-group ${g.tone}`}>
            <span className="hm-brief-label">{g.label}</span>
            <div className="hm-brief-chips">
              {g.items.map((it, ii) => (
                <motion.span key={it} className="hm-mini-chip" initial={reduce ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.24, delay: reduce ? 0 : 0.22 + gi * 0.14 + ii * 0.06 }}>
                  {it}
                </motion.span>
              ))}
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  )
}

function FlowchartBuildVisual({ reduce }: { reduce: boolean | null }) {
  const nodeIn = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: 0.3, delay: reduce ? 0 : delay, ease: EASE },
  })
  const draw = (delay: number, duration = 0.25) => ({
    initial: reduce ? false : ({ pathLength: 0 } as any),
    animate: { pathLength: 1 } as any,
    transition: { duration, delay: reduce ? 0 : delay },
  })
  return (
    <div className="hm-viz hm-viz-flow">
      <svg viewBox="0 0 640 424" className="hm-flow-svg" role="img" aria-label="Animated flowchart: START, INPUT length, valid decision loops back on No, Yes calculates area and price, outputs quote, END">
        <defs>
          <marker id="hm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--hm-flow-line, var(--text-3))" />
          </marker>
          <marker id="hm-arrow-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--red)" />
          </marker>
        </defs>
        {/* edges */}
        <motion.path d="M 320 52 L 320 82" className="hm-edge" markerEnd="url(#hm-arrow)" {...draw(0.35)} />
        <motion.path d="M 320 126 L 320 154" className="hm-edge" markerEnd="url(#hm-arrow)" {...draw(0.65)} />
        <motion.path d="M 410 193 L 458 193" className="hm-edge no" markerEnd="url(#hm-arrow-red)" {...draw(1.15, 0.3)} />
        <motion.path d="M 524 171 L 524 108 Q 524 96 512 96 L 420 96" className="hm-edge no" markerEnd="url(#hm-arrow-red)" {...draw(1.55, 0.5)} />
        <motion.path d="M 320 232 L 320 258" className="hm-edge" markerEnd="url(#hm-arrow)" {...draw(1.55)} />
        <motion.path d="M 320 304 L 320 330" className="hm-edge" markerEnd="url(#hm-arrow)" {...draw(1.95)} />
        <motion.path d="M 320 368 L 320 382" className="hm-edge" markerEnd="url(#hm-arrow)" {...draw(2.25, 0.2)} />

        <motion.g {...nodeIn(0.05)}>
          <rect x="250" y="18" width="140" height="34" rx="17" className="hm-node start" />
          <text x="320" y="40" className="hm-node-text">START</text>
        </motion.g>
        <motion.g {...nodeIn(0.45)}>
          <polygon points="232,84 438,84 420,126 214,126" className="hm-node io" />
          <text x="326" y="110" className="hm-node-text small">INPUT roof length</text>
        </motion.g>
        <motion.g {...nodeIn(0.85)}>
          <polygon points="320,154 410,193 320,232 230,193" className="hm-node decision" />
          <text x="320" y="190" className="hm-node-text small">valid number</text>
          <text x="320" y="206" className="hm-node-text tiny">5–15?</text>
        </motion.g>
        <motion.g {...nodeIn(1.3)}>
          <polygon points="476,174 594,174 578,212 460,212" className="hm-node io warn" />
          <text x="528" y="197" className="hm-node-text tiny">OUTPUT error</text>
        </motion.g>
        <motion.g {...nodeIn(1.7)}>
          <rect x="222" y="260" width="196" height="44" rx="6" className="hm-node process" />
          <text x="320" y="279" className="hm-node-text small">area = length × width</text>
          <text x="320" y="294" className="hm-node-text tiny">band → panels, power, total</text>
        </motion.g>
        <motion.g {...nodeIn(2.05)}>
          <polygon points="232,332 430,332 414,368 216,368" className="hm-node io" />
          <text x="324" y="354" className="hm-node-text small">OUTPUT itemised quote</text>
        </motion.g>
        <motion.g {...nodeIn(2.3)}>
          <rect x="266" y="384" width="108" height="28" rx="14" className="hm-node end" />
          <text x="320" y="402" className="hm-node-text tiny">END</text>
        </motion.g>

        <motion.text x="330" y="250" className="hm-edge-label yes" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.55 }}>Yes</motion.text>
        <motion.text x="420" y="185" className="hm-edge-label no" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.2 }}>No</motion.text>
      </svg>
      <div className="hm-flow-legend">
        <span><i className="lg start" /> Start / End</span>
        <span><i className="lg io" /> Input / Output</span>
        <span><i className="lg process" /> Process</span>
        <span><i className="lg decision" /> Decision (Yes / No)</span>
      </div>
    </div>
  )
}

function FlowchartCheckVisual({ reduce }: { reduce: boolean | null }) {
  const checks = [
    'One START and at least one END',
    'Every path reaches END — no dead ends',
    'Every input validates with a retry loop',
    'Every diamond has Yes + No exits',
    'Every calculation and output included',
    'File saved with the exact name as a PDF',
  ]
  return (
    <div className="hm-viz hm-viz-checklist">
      <div className="hm-checklist-head">
        <span className="hm-viz-eyebrow">60-second self-check</span>
        <span className="hm-score-pill"><CheckCircle2 size={13} /> ready to submit</span>
      </div>
      <div className="hm-checklist">
        {checks.map((c, i) => (
          <motion.div key={c} className="hm-check-row" initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, delay: reduce ? 0 : 0.12 + i * 0.16, ease: EASE }}>
            <motion.span className="hm-check-icon" initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.3 + i * 0.16, type: 'spring', bounce: 0.35, duration: 0.4 }}>
              <Check size={13} />
            </motion.span>
            <span>{c}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function PseudocodeBuildVisual({ reduce }: { reduce: boolean | null }) {
  const lines = [
    'START',
    '  OUTPUT "Enter roof length"',
    '  INPUT roofLength',
    '  WHILE roofLength < 5 OR roofLength > 15',
    '    OUTPUT "Enter a number from 5 to 15"',
    '    INPUT roofLength',
    '  ENDWHILE',
    '  SET area ← roofLength × roofWidth',
    '  IF area ≥ 16 AND area ≤ 35 THEN',
    '    SET panels ← 10',
    '  ENDIF',
    '  OUTPUT "Total: £", total',
    'END',
  ]
  return (
    <div className="hm-viz">
      <div className="hm-code-card pseudo">
        <div className="hm-code-top">
          <span className="hm-code-dots" aria-hidden><i /><i /><i /></span>
          <span className="hm-code-file">activity2pseudocode</span>
          <span className="hm-code-lang">Pseudocode</span>
        </div>
        <div className="hm-code-body">
          {lines.map((line, i) => (
            <motion.div key={i} className={`hm-code-line${i === 4 || i === 5 ? ' hl' : ''}`} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.24, delay: reduce ? 0 : 0.08 + i * 0.07, ease: EASE }}>
              <span className="hm-code-num">{i + 1}</span>
              <code>{pyTokens(line)}</code>
            </motion.div>
          ))}
        </div>
        <div className="hm-code-caption">Indentation shows what is inside the loop. Every input is validated before the calculation.</div>
      </div>
    </div>
  )
}

function TestPlanBuildVisual({ reduce }: { reduce: boolean | null }) {
  const rows = [
    { type: 'Normal', tone: 'green', purpose: 'Typical valid order', data: '20 m², Basic, ×5', expected: 'Total: £5,060.00' },
    { type: 'Extreme', tone: 'blue', purpose: 'Minimum boundary', data: '4 m × 4 m', expected: 'Valid minimum band' },
    { type: 'Abnormal', tone: 'red', purpose: 'Letters in quantity', data: 'abc', expected: 'Error + re-prompt' },
    { type: 'Extreme', tone: 'blue', purpose: 'Just over maximum', data: '101 phones', expected: 'Error + re-prompt' },
    { type: 'Abnormal', tone: 'red', purpose: 'Wrong multiple', data: '7 phones', expected: 'Error: multiples of 5' },
  ]
  return (
    <div className="hm-viz hm-viz-test">
      <div className="hm-test-head">
        <span className="hm-viz-eyebrow">Testplan.rtf · columns</span>
        <span className="hm-score-pill"><ListChecks size={13} /> 8–12 rows</span>
      </div>
      <div className="hm-test-table">
        <div className="hm-test-row header"><span>#</span><span>Purpose</span><span>Test data</span><span>Expected result</span></div>
        {rows.map((r, i) => (
          <motion.div key={r.purpose} className="hm-test-row" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: reduce ? 0 : 0.15 + i * 0.14, ease: EASE }}>
            <span className="hm-test-num">{i + 1}</span>
            <span className="hm-test-purpose"><em className={`hm-type ${r.tone}`}>{r.type}</em>{r.purpose}</span>
            <span className="hm-test-data">{r.data}</span>
            <span className="hm-test-expected">{r.expected}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function TestingEvidenceVisual({ reduce }: { reduce: boolean | null }) {
  const cards = [
    { tag: 'Before', tone: 'red', title: 'Test 4 failed', body: 'Input 4 → program accepted it and printed a quote.', code: 'Total: £5,060.00' },
    { tag: 'Change', tone: 'orange', title: 'Fix the validation', body: 'Added the lower-bound check inside the retry loop.', code: 'if length < 5 or length > 15' },
    { tag: 'After', tone: 'green', title: 'Retest passed', body: 'Same input now shows an error and asks again.', code: 'Enter a number from 5 to 15.' },
  ]
  return (
    <div className="hm-viz hm-viz-testing">
      <div className="hm-testing-flow">
        {cards.map((c, i) => (
          <React.Fragment key={c.tag}>
            <Reveal delay={0.12 + i * 0.22} reduce={reduce} className={`hm-evidence-card ${c.tone}`}>
              <span className="hm-evidence-tag">{c.tag}</span>
              <strong>{c.title}</strong>
              <p>{c.body}</p>
              <code>{c.code}</code>
            </Reveal>
            {i < cards.length - 1 && (
              <motion.span className="hm-evidence-arrow" initial={reduce ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: reduce ? 0 : 0.32 + i * 0.22 }}>
                <ArrowRight size={18} />
              </motion.span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

function EvaluationPillarsVisual({ reduce }: { reduce: boolean | null }) {
  const pillars = [
    { icon: <Target size={16} />, title: 'Requirements', line: 'Meets each input, process and output — with evidence.' },
    { icon: <ShieldCheck size={16} />, title: 'Quality & performance', line: 'Robust validation, readable code, efficient logic.' },
    { icon: <FileText size={16} />, title: 'Coding conventions', line: 'Clear names, indentation, comments and structure.' },
    { icon: <TrendingUp size={16} />, title: 'Changes made', line: 'What changed during development and why.' },
  ]
  return (
    <div className="hm-viz hm-viz-pillars">
      {pillars.map((p, i) => (
        <Reveal key={p.title} delay={0.1 + i * 0.14} reduce={reduce} className="hm-pillar">
          <span className="hm-pillar-icon">{p.icon}</span>
          <strong>{p.title}</strong>
          <p>{p.line}</p>
          <span className="hm-pillar-quote">“{i === 0 ? 'My program meets … because …' : i === 1 ? 'The retry loop makes it robust because …' : i === 2 ? 'I used clear names so …' : 'I changed … because …'}”</span>
        </Reveal>
      ))}
    </div>
  )
}

function SubmissionVisual({ unit, reduce }: { unit: 'unit4' | 'unit3'; reduce: boolean | null }) {
  const u4 = [
    ['activity1flowchart_…', 'PDF'], ['activity2pseudocode_…', 'PDF'], ['activity3testplan_…', 'PDF'],
    ['activity4code_…', '.txt + PDF'], ['activity4testing_…', 'PDF'], ['activity5evaluation_…', 'PDF'],
  ]
  const u3 = [
    ['activity1PID_…', 'PDF'], ['activity2gantt_…', 'PDF'], ['activity2resource_…', 'PDF'], ['activity2cost_…', 'PDF'],
    ['activity3checkpoint_…', 'PDF'], ['activity4email_…', 'PDF'],
  ]
  const files = unit === 'unit4' ? u4 : u3
  return (
    <div className="hm-viz hm-viz-submit">
      <div className="hm-submit-folder">
        <div className="hm-submit-folder-head">
          <span className="hm-folder-icon"><FileText size={16} /></span>
          <div><strong>{unit === 'unit4' ? '[Centre]_[Reg]_[surname]_[initial]' : '…_U3A  +  …_U3B'}</strong><small>{files.length} files · all checked</small></div>
        </div>
        <div className="hm-submit-files">
          {files.map(([name, fmt], i) => (
            <motion.div key={name} className="hm-submit-row" initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: reduce ? 0 : 0.12 + i * 0.11, ease: EASE }}>
              <span className="hm-file-dot"><FileText size={12} /></span>
              <span className="hm-file-name">{name}</span>
              <span className="hm-file-fmt">{fmt}</span>
              <motion.span className="hm-file-check" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.3 + i * 0.11, type: 'spring', bounce: 0.4, duration: 0.35 }}><Check size={11} /></motion.span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Unit 3 visuals                                                      */
/* ------------------------------------------------------------------ */

function U3MapVisual({ reduce }: { reduce: boolean | null }) {
  const parts = [
    { part: 'Part A', total: 36, hours: '3 hours · one week', items: [
      { name: 'Activity 1 · PID', marks: 22, time: '1h 30m', pct: 61 },
      { name: 'Activity 2 · Gantt, resources & cost', marks: 14, time: '1h', pct: 39 },
    ] },
    { part: 'Part B', total: 30, hours: '2 hours · over 3 days', items: [
      { name: 'Activity 3 · Checkpoint report', marks: 8, time: '45m', pct: 27 },
      { name: 'Activity 4 · Sponsor email', marks: 22, time: '1h 15m', pct: 73 },
    ] },
  ]
  return (
    <div className="hm-viz hm-viz-u3map">
      {parts.map((p, pi) => (
        <Reveal key={p.part} delay={0.1 + pi * 0.2} reduce={reduce} className="hm-u3part">
          <div className="hm-u3part-head">
            <div><span className="hm-viz-eyebrow">{p.part} · {p.total} marks</span><strong>{p.hours}</strong></div>
            <span className="hm-score-pill">{p.total} marks</span>
          </div>
          {p.items.map((it, i) => (
            <div className="hm-map-row compact" key={it.name}>
              <div className="hm-map-info"><strong>{it.name}</strong><small>{it.time}</small></div>
              <div className="hm-map-bar"><motion.span initial={reduce ? false : { width: 0 }} animate={{ width: `${it.pct}%` }} transition={{ duration: 0.6, delay: reduce ? 0 : 0.28 + pi * 0.2 + i * 0.12, ease: EASE }} /></div>
              <span className="hm-map-marks">{it.marks}</span>
            </div>
          ))}
        </Reveal>
      ))}
    </div>
  )
}

function BriefMineU3Visual({ reduce }: { reduce: boolean | null }) {
  const facts = [
    { label: 'Client', value: 'Harbour City Council', icon: <Users size={13} /> },
    { label: 'Budget', value: '£90,000', icon: <TrendingUp size={13} /> },
    { label: 'Dates', value: '9 Jan → 27 Mar', icon: <Calendar size={13} /> },
    { label: 'Team', value: 'PM + 5 roles', icon: <Users size={13} /> },
    { label: 'Rates', value: '£22–£40 / hour', icon: <TrendingUp size={13} /> },
    { label: 'Scale', value: 'Function points', icon: <Target size={13} /> },
    { label: 'Success', value: '40% saving · safer', icon: <CheckCircle2 size={13} /> },
    { label: 'Part B', value: 'cabling +4d · illness', icon: <AlertCircle size={13} /> },
  ]
  return (
    <div className="hm-viz hm-viz-u3brief">
      {facts.map((f, i) => (
        <Reveal key={f.label} delay={0.08 + i * 0.09} reduce={reduce} className="hm-fact-card">
          <span className="hm-fact-icon">{f.icon}</span>
          <span className="hm-fact-label">{f.label}</span>
          <strong>{f.value}</strong>
        </Reveal>
      ))}
    </div>
  )
}

function PidOverviewVisual({ reduce }: { reduce: boolean | null }) {
  const sections = ['Project title & sponsor', 'Business case', 'SMART objectives', 'Scope — in & out', 'Deliverables', 'Constraints & assumptions', 'Risks + contingency', 'Stakeholders & communication']
  return (
    <div className="hm-viz hm-viz-pidstack">
      {sections.map((s, i) => (
        <motion.div key={s} className={`hm-pid-row${i === 1 ? ' done' : ''}`} initial={reduce ? false : { opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: reduce ? 0 : 0.1 + i * 0.09, ease: EASE }}>
          <span className="hm-pid-num">{i + 1}</span>
          <span className="hm-pid-name">{s}</span>
          <span className={`hm-pid-tag${i === 1 ? ' pre' : ''}`}>{i === 1 ? 'pre-filled' : i === 2 || i === 6 || i === 7 ? 'examiner favourite' : 'complete'}</span>
        </motion.div>
      ))}
    </div>
  )
}

function PidSmartVisual({ reduce }: { reduce: boolean | null }) {
  const letters = [
    ['S', 'Specific', 'one clear deliverable'],
    ['M', 'Measurable', 'a number or %'],
    ['A', 'Achievable', 'fits team & time'],
    ['R', 'Relevant', 'links to the client'],
    ['T', 'Time-bound', 'a real date'],
  ]
  return (
    <div className="hm-viz hm-viz-smart">
      <div className="hm-smart-tiles">
        {letters.map(([l, word, hint], i) => (
          <motion.div key={l} className="hm-smart-tile" initial={reduce ? false : { opacity: 0, y: 14, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: reduce ? 0 : 0.1 + i * 0.12, type: 'spring', bounce: 0.3, duration: 0.5 }}>
            <span className="hm-smart-letter">{l}</span>
            <strong>{word}</strong>
            <small>{hint}</small>
          </motion.div>
        ))}
      </div>
      <Reveal delay={0.8} reduce={reduce} className="hm-smart-example">
        <span className="hm-viz-eyebrow">Example objective</span>
        <p>By <mark>14 March</mark>, train at least <mark>95% of 30 staff</mark> in four sessions, signed off by the sponsor.</p>
      </Reveal>
    </div>
  )
}

function PidScopeVisual({ reduce }: { reduce: boolean | null }) {
  const cards = [
    { title: 'In scope', tone: 'green', items: ['new booking system', 'data migration', 'staff training'] },
    { title: 'Out of scope', tone: 'red', items: ['mobile app', 'extra reports', 'future phases'] },
    { title: 'Constraints', tone: 'orange', items: ['budget £28,000', 'go-live 12 Apr', 'team availability'] },
    { title: 'Assumptions', tone: 'blue', items: ['staff released for training', 'supplier delivers on time'] },
  ]
  return (
    <div className="hm-viz hm-viz-scope">
      {cards.map((c, i) => (
        <Reveal key={c.title} delay={0.1 + i * 0.14} reduce={reduce} className={`hm-scope-card ${c.tone}`}>
          <strong>{c.title}</strong>
          {c.items.map((it) => <span key={it} className="hm-scope-item"><Check size={11} /> {it}</span>)}
        </Reveal>
      ))}
    </div>
  )
}

function PidRiskVisual({ reduce }: { reduce: boolean | null }) {
  const cells = [
    ['low', 'low', 'med'], ['low', 'med', 'high'], ['med', 'high', 'high'],
  ]
  return (
    <div className="hm-viz hm-viz-risk">
      <div className="hm-risk-matrix-wrap">
        <div className="hm-risk-axis-y">Impact</div>
        <div className="hm-risk-matrix">
          {cells.flatMap((row, ri) => row.map((tone, ci) => (
            <motion.span key={`${ri}-${ci}`} className={`hm-risk-cell ${tone}`} initial={reduce ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : 0.12 + (ri * 3 + ci) * 0.06, duration: 0.3 }}>
              {(ri === 1 && ci === 1) || (ri === 2 && ci === 1) ? <motion.i className="hm-risk-dot" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.9, type: 'spring', bounce: 0.5 }} /> : null}
            </motion.span>
          )))}
        </div>
        <div className="hm-risk-axis-x">Likelihood</div>
      </div>
      <Reveal delay={0.55} reduce={reduce} className="hm-risk-row">
        <span className="hm-risk-name">Developer absence</span>
        <span className="hm-risk-pill med">Medium</span>
        <span className="hm-risk-pill high">High</span>
        <span className="hm-risk-contingency">Contingency: cross-train a backup developer</span>
      </Reveal>
    </div>
  )
}

function GanttVisual({ reduce }: { reduce: boolean | null }) {
  const tasks = [
    { name: 'Requirements', start: 0, len: 16, tone: 'blue' },
    { name: 'Design', start: 14, len: 16, tone: 'blue' },
    { name: 'Build', start: 28, len: 28, tone: 'purple' },
    { name: 'Test', start: 54, len: 20, tone: 'orange' },
    { name: 'Train', start: 68, len: 16, tone: 'green' },
    { name: 'Go-live', start: 84, len: 12, tone: 'green' },
  ]
  return (
    <div className="hm-viz hm-viz-gantt">
      <div className="hm-gantt-head"><span>Task</span><span>Weeks 1–8</span></div>
      <div className="hm-gantt-body">
        {tasks.map((t, i) => (
          <div className="hm-gantt-row" key={t.name}>
            <span className="hm-gantt-name">{t.name}</span>
            <div className="hm-gantt-track">
              <motion.span className={`hm-gantt-bar ${t.tone}`} style={{ left: `${t.start}%` }} initial={reduce ? false : { width: 0, opacity: 0 }} animate={{ width: `${t.len}%`, opacity: 1 }} transition={{ duration: 0.5, delay: reduce ? 0 : 0.14 + i * 0.13, ease: EASE }} />
              {t.name === 'Go-live' && <motion.span className="hm-gantt-milestone" style={{ left: `${t.start + t.len}%` }} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.95, type: 'spring', bounce: 0.4 }} />}
            </div>
          </div>
        ))}
      </div>
      <div className="hm-gantt-foot"><span>Testing finishes before go-live</span><span>Every bar has an owner</span></div>
    </div>
  )
}

function CostVisual({ reduce }: { reduce: boolean | null }) {
  const rows = [
    { name: 'Project manager', calc: '40 hrs × £35', cost: 1400, pct: 26 },
    { name: 'Developers ×2', calc: '120 hrs × £40', cost: 4800, pct: 88 },
    { name: 'Test devices', calc: '5 × £120', cost: 600, pct: 11 },
    { name: 'Training', calc: '4 sessions × £250', cost: 1000, pct: 18 },
  ]
  return (
    <div className="hm-viz hm-viz-cost">
      {rows.map((r, i) => (
        <Reveal key={r.name} delay={0.1 + i * 0.12} reduce={reduce} className="hm-cost-row">
          <div className="hm-cost-name"><strong>{r.name}</strong><small>{r.calc}</small></div>
          <div className="hm-cost-bar"><motion.span initial={reduce ? false : { width: 0 }} animate={{ width: `${r.pct}%` }} transition={{ duration: 0.55, delay: reduce ? 0 : 0.25 + i * 0.12, ease: EASE }} /></div>
          <span className="hm-cost-val">£{r.cost.toLocaleString()}</span>
        </Reveal>
      ))}
      <Reveal delay={0.62} reduce={reduce} className="hm-cost-total">
        <span>Total</span>
        <strong>£7,800</strong>
        <em>within the £28,000 budget</em>
      </Reveal>
    </div>
  )
}

function CheckpointVisual({ reduce }: { reduce: boolean | null }) {
  const issues = [
    { issue: 'Cabling delivered late', impact: '+4 days', action: 'Replanned installation', status: 'Closed', tone: 'green' },
    { issue: 'Senior engineer absent', impact: '2 weeks', action: 'Backup developer took over', status: 'Closed', tone: 'green' },
    { issue: 'Security issue after go-live', impact: '+8 days', action: 'Shutdown + script update', status: 'Open', tone: 'orange' },
  ]
  return (
    <div className="hm-viz hm-viz-checkpoint">
      <div className="hm-cp-head"><span className="hm-viz-eyebrow">Issues log · from the Part B brief</span><span className="hm-score-pill"><ClipboardIcon /> real issues only</span></div>
      {issues.map((it, i) => (
        <motion.div key={it.issue} className="hm-cp-row" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: reduce ? 0 : 0.12 + i * 0.16, ease: EASE }}>
          <div className="hm-cp-main"><strong>{it.issue}</strong><small>Impact: {it.impact}</small></div>
          <span className="hm-cp-action">{it.action}</span>
          <span className={`hm-status ${it.tone}`}>{it.status}</span>
        </motion.div>
      ))}
      <div className="hm-cp-tags"><span>Progress vs plan</span><span>Quality evidence</span><span>Lifecycle review</span><span>Lessons learned</span></div>
    </div>
  )
}

function ClipboardIcon() {
  return <ListChecks size={13} />
}

function EmailVisual({ reduce }: { reduce: boolean | null }) {
  const sections = [
    { icon: <Mail size={13} />, label: 'Subject + greeting', text: 'Smart Town project — final report' },
    { icon: <TrendingUp size={13} />, label: 'Final cost', text: 'Actual vs budget, with reasons' },
    { icon: <CheckCircle2 size={13} />, label: 'Success criteria', text: 'Evidence for every criterion' },
    { icon: <Users size={13} />, label: 'Project management', text: 'Planning, monitoring, control, communication' },
    { icon: <Sparkles size={13} />, label: 'Lessons + recommendations', text: 'What to transfer, what happens next' },
  ]
  return (
    <div className="hm-viz hm-viz-email">
      <div className="hm-email-card">
        <div className="hm-email-top"><span className="hm-email-dot" /><span className="hm-email-dot" /><span className="hm-email-dot" /><span className="hm-email-title"><Mail size={12} /> Email.rtf</span></div>
        {sections.map((s, i) => (
          <motion.div key={s.label} className="hm-email-row" initial={reduce ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: reduce ? 0 : 0.12 + i * 0.14, ease: EASE }}>
            <span className="hm-email-icon">{s.icon}</span>
            <div><strong>{s.label}</strong><small>{s.text}</small></div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

export default function TutorialVisual({ kind }: { kind: VisualKey }) {
  const reduce = useReducedMotion()
  switch (kind) {
    case 'u4-map': return <U4MapVisual reduce={reduce} />
    case 'brief-mine-u4': return <BriefMineU4Visual reduce={reduce} />
    case 'flowchart-build': return <FlowchartBuildVisual reduce={reduce} />
    case 'flowchart-check': return <FlowchartCheckVisual reduce={reduce} />
    case 'pseudocode-build': return <PseudocodeBuildVisual reduce={reduce} />
    case 'testplan-build': return <TestPlanBuildVisual reduce={reduce} />
    case 'code-validate': return (
      <div className="hm-viz">
        <CodeCard reduce={reduce} file="activity4code.py" highlight={[3, 4]} lines={[
          'while True:',
          '    try:',
          '        length = float(input("Roof length (5-15 m): "))',
          '        if 5 <= length <= 15:',
          '            break',
          '        print("Enter a value from 5 to 15.")',
          '    except ValueError:',
          '        print("Numbers only, please.")',
        ]} caption="The prompt sits inside the loop. Bad data prints a message and asks again — it never crashes." />
      </div>
    )
    case 'code-logic': return (
      <div className="hm-viz">
        <CodeCard reduce={reduce} file="activity4code.py" highlight={[4]} lines={[
          'BANDS = [',
          '    {"min": 16, "max": 35, "panels": 10, "install": 1800},',
          '    {"min": 37, "max": 54, "panels": 12, "install": 1800},',
          '    {"min": 56, "max": None, "panels": 16, "install": 4200},',
          ']',
          'band = next((b for b in BANDS if area >= b["min"] and (b["max"] is None or area <= b["max"])), None)',
          'total = band["panels"] * PANEL_PRICE + INVERTER_PRICE + band["install"]',
        ]} caption="Store the table once, then look up the matching band. A dictionary keeps each value readable." />
      </div>
    )
    case 'code-output': return (
      <div className="hm-viz">
        <CodeCard reduce={reduce} file="activity4code.py" highlight={[3, 5, 6]} lines={[
          'if band is None:',
          '    print("No matching band")',
          'else:',
          '    total = band["panels"] * PANEL_PRICE + INVERTER_PRICE + band["install"]',
          '    print(f"Panels: {band[\'panels\']} ({band[\'power\']} kW)")',
          '    print(f"Total: £{total:.2f}")',
          '    with open("quotation.txt", "a") as file:',
          '        file.write(f"Total: £{total:.2f}\\n")',
        ]} caption="Format money with .2f. Use append mode “a” when the brief says every quote must be kept." />
      </div>
    )
    case 'testing-evidence': return <TestingEvidenceVisual reduce={reduce} />
    case 'evaluation-pillars': return <EvaluationPillarsVisual reduce={reduce} />
    case 'u4-final': return <SubmissionVisual unit="unit4" reduce={reduce} />
    case 'u3-map': return <U3MapVisual reduce={reduce} />
    case 'brief-mine-u3': return <BriefMineU3Visual reduce={reduce} />
    case 'pid-overview': return <PidOverviewVisual reduce={reduce} />
    case 'pid-smart': return <PidSmartVisual reduce={reduce} />
    case 'pid-scope': return <PidScopeVisual reduce={reduce} />
    case 'pid-risk': return <PidRiskVisual reduce={reduce} />
    case 'gantt-build': return <GanttVisual reduce={reduce} />
    case 'cost-build': return <CostVisual reduce={reduce} />
    case 'checkpoint-build': return <CheckpointVisual reduce={reduce} />
    case 'email-build': return <EmailVisual reduce={reduce} />
    case 'u3-final': return <SubmissionVisual unit="unit3" reduce={reduce} />
    default: return null
  }
}
