import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AlertCircle, BookOpen, CheckCircle2, ClipboardCheck, ClipboardList, Code2, Compass, FileText,
  FlaskConical, GitBranch, ListTree, Loader2, Mail, Scale, ShieldCheck, SquareGanttChart, Workflow, X, XCircle,
} from 'lucide-react'
import { cls } from '../utils'

export const LESSON_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Workflow, GitBranch, ClipboardCheck, ListTree, Code2, FlaskConical, Scale, Compass,
  FileText, SquareGanttChart, GanttChartSquare: SquareGanttChart, ShieldCheck, ClipboardList, Mail,
  BookOpen,
}

export function LessonIcon({ name, unit }: { name?: string; unit?: string }) {
  const Icon = (name && LESSON_ICONS[name]) || BookOpen
  return (
    <div className={cls('lesson-icon', unit === 'unit3' && 'u3')}>
      <Icon />
    </div>
  )
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return <Loader2 className={cls('spin', className)} style={{ width: size, height: size }} />
}

export function ScoreRing({ score, max = 10, size = 82, stroke = 7, subtitle }: { score: number; max?: number; size?: number; stroke?: number; subtitle?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, max ? score / max : 0))
  const color = score >= 8 ? 'var(--green)' : score >= 5 ? '#e08a00' : score > 0 ? 'var(--red)' : 'var(--text-3)'
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ type: 'spring', bounce: 0, duration: 0.8 }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="score-ring-center">
        <div className="score-ring-num" style={{ color }}>{score % 1 === 0 ? score : score.toFixed(1)}</div>
        <div className="score-ring-sub">{subtitle || `/${max}`}</div>
      </div>
    </div>
  )
}

export function Progress({ value, max, variant, marker, height }: { value: number; max: number; variant?: string; marker?: number; height?: number }) {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0))
  return (
    <div className="unit-target-bar">
      <div className={cls('progress', variant)} style={height ? { height } : undefined}>
        <span style={{ width: `${pct}%` }} />
      </div>
      {marker !== undefined && (
        <div className="target-tick" style={{ left: `${Math.max(0, Math.min(100, (marker / max) * 100))}%` }} title={`Target: ${marker}/${max}`} />
      )}
    </div>
  )
}

export function CheckStatusIcon({ status, size = 16 }: { status: string; size?: number }) {
  if (status === 'pass') return <CheckCircle2 style={{ width: size, height: size, color: 'var(--green)', flexShrink: 0 }} />
  if (status === 'partial') return <AlertCircle style={{ width: size, height: size, color: 'var(--orange)', flexShrink: 0 }} />
  return <XCircle style={{ width: size, height: size, color: 'var(--red)', flexShrink: 0 }} />
}

export function Modal({ open, onClose, children, className, labelledBy }: { open: boolean; onClose: () => void; children: React.ReactNode; className?: string; labelledBy?: string }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-scrim"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
        >
          <motion.div
            className={cls('modal', className)}
            role="dialog" aria-modal="true" aria-labelledby={labelledBy}
            initial={{ opacity: 0, y: 18, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: 'spring', bounce: 0.12, duration: 0.42 }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function ModalHeader({ title, sub, onClose, id }: { title: string; sub?: string; onClose: () => void; id?: string }) {
  return (
    <div className="modal-head">
      <div>
        <h2 id={id}>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      <button className="icon-btn" onClick={onClose} aria-label="Close"><X /></button>
    </div>
  )
}

/** Lightweight inline markdown renderer for lesson cards: **bold**, `code`, *italic*. */
export function InlineText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = regex.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index))
    const tok = m[0]
    if (tok.startsWith('**')) nodes.push(<strong key={key++}>{tok.slice(2, -2)}</strong>)
    else nodes.push(<code key={key++} className="inline-code">{tok.slice(1, -1)}</code>)
    last = m.index + tok.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return <>{nodes}</>
}

export function CardBody({ lines }: { lines: string[] }) {
  return (
    <div className="card-body-lines">
      {lines.map((line, i) => <p key={i}><InlineText text={line} /></p>)}
    </div>
  )
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: c }) => <a href={href} target="_blank" rel="noreferrer">{c}</a>,
          code: ({ children: c, className }) => <code className={cls('inline-code', className)}>{c}</code>,
          table: ({ children: c }) => (
            <div className="md-table-wrap" role="region" aria-label="Table" tabIndex={0}>
              <table>{c}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><AlertCircle /></div>
      <h3>Something went wrong</h3>
      <p>{message}</p>
      {onRetry && <button className="btn btn-secondary btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  )
}
