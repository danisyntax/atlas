import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  AlertCircle, ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronRight, Circle, CircleDot, Diamond, FilePenLine, GitBranch, History,
  Info, Lightbulb, Link2, ListChecks, Loader2, Maximize2, Minimize2, Minus, MousePointer2, Plus, RectangleHorizontal, RotateCcw, ShieldCheck,
  Sparkles, Square, Target, Trash2, Unlink, Workflow, X,
} from 'lucide-react'
import { get, post } from '../api'
import { useToast } from '../components/toast'
import { CheckStatusIcon, ErrorState, ScoreRing, Spinner } from '../components/ui'
import FlowchartBrief from './FlowchartBrief'
import { cls, formatWhen } from '../utils'
import { modifierLabel, shortcutLabel, undoRedoAction } from '../platform'
import type { GradeFeedback } from '../types'

type PortSide = 'top' | 'right' | 'bottom' | 'left'
type SidePref = PortSide | 'auto'
interface FNode { id: string; type: string; label: string; x: number; y: number }
interface FEdge { id: string; from: string; to: string; label: string; fromSide?: SidePref; toSide?: SidePref }
interface GraphSnapshot { nodes: FNode[]; edges: FEdge[] }
type PanelKey = 'brief' | 'scenarios' | 'inspector' | 'checks' | 'result' | 'history' | null

const PORT_SIDES: PortSide[] = ['top', 'right', 'bottom', 'left']
const VALID_SIDE_PREFS = new Set<string>(['auto', 'top', 'right', 'bottom', 'left'])
const LAYOUT_VERSION = 2

const NODE_SIZES: Record<string, { w: number; h: number }> = {
  start: { w: 136, h: 46 },
  end: { w: 136, h: 46 },
  io: { w: 196, h: 54 },
  process: { w: 186, h: 54 },
  decision: { w: 204, h: 104 },
  document: { w: 176, h: 58 },
  database: { w: 148, h: 64 },
  connector: { w: 48, h: 48 },
}
const NODE_LABEL: Record<string, string> = {
  start: 'Start', end: 'End', process: 'Process', decision: 'Decision',
  io: 'Input / Output', document: 'Document', database: 'Database', connector: 'Connector',
}
const PALETTE = [
  { type: 'start', label: 'Start', defaultLabel: 'START' },
  { type: 'end', label: 'End', defaultLabel: 'END' },
  { type: 'process', label: 'Process', defaultLabel: 'area = length × width' },
  { type: 'decision', label: 'Decision', defaultLabel: 'Is value valid?' },
  { type: 'io', label: 'Input / Output', defaultLabel: 'INPUT value' },
  { type: 'document', label: 'Document', defaultLabel: 'Quote document' },
  { type: 'database', label: 'Database', defaultLabel: 'Save quotation' },
  { type: 'connector', label: 'Connector', defaultLabel: 'A' },
]
const PANEL_TITLE: Record<string, string> = {
  brief: 'Flowchart brief', scenarios: 'Scenarios', inspector: 'Inspector', checks: 'Live checks', result: 'Check result', history: 'Attempt history',
}

function buildFlowHints(scenario: any, nodes: FNode[], edges: FEdge[]) {
  const hints: { title: string; text: string }[] = []
  const starts = nodes.filter((n) => n.type === 'start')
  const ends = nodes.filter((n) => n.type === 'end')
  const decisions = nodes.filter((n) => n.type === 'decision')
  const empty = nodes.filter((n) => !n.label.trim())
  const badDec = decisions.filter((d) => {
    const outs = edges.filter((e) => e.from === d.id)
    const labels = outs.map((e) => e.label.trim().toLowerCase())
    return outs.length !== 2 || !labels.includes('yes') || !labels.includes('no')
  })
  if (!nodes.length) hints.push({ title: 'Start with START', text: 'Add a START oval, then an INPUT shape for the first value the program asks for.' })
  if (nodes.length && !starts.length) hints.push({ title: 'Add a START oval', text: 'Every flowchart needs a START terminator where the flow begins.' })
  if (nodes.length && !ends.length) hints.push({ title: 'Add an END oval', text: 'Every path must finish at an END oval — check that no branch is a dead end.' })
  if (empty.length) hints.push({ title: 'Label every shape', text: `You have ${empty.length} empty shape${empty.length === 1 ? '' : 's'}. Select it and write a short action or question, e.g. “INPUT roofLength”.` })
  if (decisions.length && badDec.length) hints.push({ title: 'Give every diamond Yes and No', text: `${badDec.length} decision${badDec.length === 1 ? '' : 's'} need exactly two outgoing arrows, one labelled Yes and one labelled No.` })
  if (!decisions.length && nodes.length) hints.push({ title: 'Add a decision diamond', text: 'Use a diamond to validate an input or choose a band. On No, loop back to the matching input.' })
  const checklist: string[] = scenario?.checklist || []
  for (const item of checklist) hints.push({ title: 'Checklist nudge', text: `Make sure your chart shows: ${String(item).replace(/\.$/, '')}.` })
  const task = (scenario?.exam?.tasks || []).find((t: any) => /flow\s*chart/i.test(t.label || '') || /flow\s*chart/i.test(t.prompt || ''))
  if (task?.prompt) hints.push({ title: 'Remember the marks', text: task.prompt })
  if (!hints.length) hints.push({ title: 'Keep going', text: 'Check every input is validated, every calculation is shown, and every path reaches END.' })
  return hints
}
const MIN_K = 0.2
const MAX_K = 2.5

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

function normSidePref(val: any): SidePref {
  return typeof val === 'string' && VALID_SIDE_PREFS.has(val) ? (val as SidePref) : 'auto'
}

function cleanStarter(nodes: any[], edges: any[]): { nodes: FNode[]; edges: FEdge[] } {
  const ns: FNode[] = (nodes || []).map((n: any) => ({
    id: String(n.id), type: n.type in NODE_SIZES ? n.type : 'process', label: String(n.label || ''),
    x: Number.isFinite(Number(n.x)) ? Number(n.x) : 60, y: Number.isFinite(Number(n.y)) ? Number(n.y) : 60,
  }))
  const ids = new Set(ns.map((n) => n.id))
  const es: FEdge[] = (edges || []).filter((e: any) => ids.has(String(e.from)) && ids.has(String(e.to))).map((e: any) => ({
    id: String(e.id || uid('e')), from: String(e.from), to: String(e.to), label: String(e.label || ''),
    fromSide: normSidePref(e.fromSide), toSide: normSidePref(e.toSide),
  }))
  return { nodes: ns, edges: es }
}

function contentSignature(data: { nodes: FNode[]; edges: FEdge[] }): string {
  const ns = [...data.nodes].map((n) => `${n.id}:${n.type}:${n.label}`).sort().join('|')
  const es = [...data.edges].map((e) => `${e.from}>${e.to}:${e.label}`).sort().join('|')
  return `${ns}#${es}`
}

function portPos(n: FNode, side: PortSide): { x: number; y: number } {
  const s = NODE_SIZES[n.type] || NODE_SIZES.process
  if (side === 'top') return { x: n.x + s.w / 2, y: n.y }
  if (side === 'bottom') return { x: n.x + s.w / 2, y: n.type === 'document' ? n.y + s.h - 10 : n.y + s.h }
  if (side === 'left') return { x: n.type === 'io' ? n.x + 9 : n.x, y: n.y + s.h / 2 }
  return { x: n.type === 'io' ? n.x + s.w - 9 : n.x + s.w, y: n.y + s.h / 2 }
}

function sideNormal(side: PortSide): { x: number; y: number } {
  if (side === 'top') return { x: 0, y: -1 }
  if (side === 'bottom') return { x: 0, y: 1 }
  if (side === 'left') return { x: -1, y: 0 }
  return { x: 1, y: 0 }
}

function nearestSide(n: FNode, pt: { x: number; y: number }): PortSide {
  let best: PortSide = 'top'
  let bestD = Infinity
  for (const side of PORT_SIDES) {
    const p = portPos(n, side)
    const d = Math.hypot(pt.x - p.x, pt.y - p.y)
    if (d < bestD) { bestD = d; best = side }
  }
  return best
}

function nodeCenter(n: FNode): { x: number; y: number } {
  const s = NODE_SIZES[n.type] || NODE_SIZES.process
  return { x: n.x + s.w / 2, y: n.y + s.h / 2 }
}

function segHitsNode(x1: number, y1: number, x2: number, y2: number, n: FNode, pad = 6): boolean {
  const s = NODE_SIZES[n.type] || NODE_SIZES.process
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2)
  const minY = Math.min(y1, y2), maxY = Math.max(y1, y2)
  return maxX > n.x - pad && minX < n.x + s.w + pad && maxY > n.y - pad && minY < n.y + s.h + pad
}

function verticalBlocked(x: number, y1: number, y2: number, nodes: FNode[], excludeIds: Set<string>): boolean {
  return nodes.some((n) => !excludeIds.has(n.id) && segHitsNode(x, y1, x, y2, n, 4))
}

function chooseAutoSides(from: FNode, to: FNode, nodes: FNode[]): { fromSide: PortSide; toSide: PortSide } {
  const cF = nodeCenter(from)
  const cT = nodeCenter(to)
  const dx = cT.x - cF.x
  const dy = cT.y - cF.y
  const excl = new Set([from.id, to.id])
  const aBottom = portPos(from, 'bottom')
  const bTop = portPos(to, 'top')

  // Clearly below
  if (dy > 20 && Math.abs(dy) >= Math.abs(dx) * 0.5) {
    if (Math.abs(dx) > 120) {
      // Decisions branch cleanly sideways (classic textbook layout); others drop bottom -> top unless blocked.
      if (from.type === 'decision' || verticalBlocked(aBottom.x, aBottom.y, bTop.y, nodes, excl)) {
        return { fromSide: dx > 0 ? 'right' : 'left', toSide: 'top' }
      }
      return { fromSide: 'bottom', toSide: 'top' }
    }
    // Roughly same column: check if another shape sits between from and to (e.g. stacked bands feeding price)
    if (verticalBlocked(aBottom.x, aBottom.y + 4, bTop.y - 4, nodes, excl)) {
      return { fromSide: 'right', toSide: 'right' }
    }
    return { fromSide: 'bottom', toSide: 'top' }
  }

  // Roughly same vertical band -> horizontal connection
  if (Math.abs(dx) > 20 && Math.abs(dx) >= Math.abs(dy) * 0.7) {
    return dx >= 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' }
  }

  // Clearly above (e.g. retry loop or connector return)
  const aTop = portPos(from, 'top')
  const bBottom = portPos(to, 'bottom')
  if (Math.abs(dx) <= 120) {
    if (!verticalBlocked(aTop.x, bBottom.y + 4, aTop.y - 4, nodes, excl)) {
      return { fromSide: 'top', toSide: 'bottom' }
    }
    return cF.x >= cT.x ? { fromSide: 'right', toSide: 'right' } : { fromSide: 'left', toSide: 'left' }
  }
  if (dx < -120) return { fromSide: 'top', toSide: 'right' }
  return { fromSide: 'top', toSide: 'left' }
}

function simplifyPoints(pts: { x: number; y: number }[]): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (const p of pts) {
    const prev = out[out.length - 1]
    if (prev && Math.abs(prev.x - p.x) < 0.5 && Math.abs(prev.y - p.y) < 0.5) continue
    out.push(p)
  }
  const clean: { x: number; y: number }[] = []
  for (const p of out) {
    while (clean.length >= 2) {
      const a = clean[clean.length - 2]
      const b = clean[clean.length - 1]
      const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - p.x) < 0.5
      const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - p.y) < 0.5
      if (sameX || sameY) clean.pop()
      else break
    }
    clean.push(p)
  }
  return clean
}

function roundedPath(pts: { x: number; y: number }[], radius = 10): string {
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1]
    const v1x = p1.x - p0.x, v1y = p1.y - p0.y
    const v2x = p2.x - p1.x, v2y = p2.y - p1.y
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y)
    if (l1 < 1 || l2 < 1) { d += ` L ${p1.x} ${p1.y}`; continue }
    const r = Math.min(radius, l1 / 2, l2 / 2)
    const sx = p1.x - (v1x / l1) * r, sy = p1.y - (v1y / l1) * r
    const ex = p1.x + (v2x / l2) * r, ey = p1.y + (v2y / l2) * r
    d += ` L ${sx} ${sy} Q ${p1.x} ${p1.y} ${ex} ${ey}`
  }
  const last = pts[pts.length - 1]
  d += ` L ${last.x} ${last.y}`
  return d
}

function routeOrthogonal(
  a: { x: number; y: number },
  fromSide: PortSide,
  b: { x: number; y: number },
  toSide: PortSide,
  busOffset: number,
  nodes: FNode[],
  excludeIds: Set<string>,
): { path: string; mx: number; my: number } {
  const STUB = 22
  const nA = sideNormal(fromSide)
  const nB = sideNormal(toSide)
  const isHorizA = fromSide === 'left' || fromSide === 'right'
  const isHorizB = toSide === 'left' || toSide === 'right'

  let pts: { x: number; y: number }[] = [a, b]

  if (fromSide === toSide) {
    // Same-side bus / loop channel: stay clearly outside any intermediate boxes in the span.
    const minY = Math.min(a.y, b.y) - 8, maxY = Math.max(a.y, b.y) + 8
    const minX = Math.min(a.x, b.x) - 8, maxX = Math.max(a.x, b.x) + 8
    if (fromSide === 'right') {
      let edgeX = Math.max(a.x, b.x)
      for (const n of nodes) {
        if (excludeIds.has(n.id)) continue
        const s = NODE_SIZES[n.type] || NODE_SIZES.process
        if (n.y + s.h > minY && n.y < maxY && n.x + s.w > Math.min(a.x, b.x) - 40) edgeX = Math.max(edgeX, n.x + s.w)
      }
      const bx = edgeX + 34 + busOffset
      pts = [a, { x: bx, y: a.y }, { x: bx, y: b.y }, b]
    } else if (fromSide === 'left') {
      let edgeX = Math.min(a.x, b.x)
      for (const n of nodes) {
        if (excludeIds.has(n.id)) continue
        const s = NODE_SIZES[n.type] || NODE_SIZES.process
        if (n.y + s.h > minY && n.y < maxY && n.x < Math.max(a.x, b.x) + 40) edgeX = Math.min(edgeX, n.x)
      }
      const bx = edgeX - 34 - busOffset
      pts = [a, { x: bx, y: a.y }, { x: bx, y: b.y }, b]
    } else if (fromSide === 'bottom') {
      let edgeY = Math.max(a.y, b.y)
      for (const n of nodes) {
        if (excludeIds.has(n.id)) continue
        const s = NODE_SIZES[n.type] || NODE_SIZES.process
        if (n.x + s.w > minX && n.x < maxX && n.y + s.h > Math.min(a.y, b.y) - 40) edgeY = Math.max(edgeY, n.y + s.h)
      }
      const by = edgeY + 28 + busOffset
      pts = [a, { x: a.x, y: by }, { x: b.x, y: by }, b]
    } else {
      let edgeY = Math.min(a.y, b.y)
      for (const n of nodes) {
        if (excludeIds.has(n.id)) continue
        const s = NODE_SIZES[n.type] || NODE_SIZES.process
        if (n.x + s.w > minX && n.x < maxX && n.y < Math.max(a.y, b.y) + 40) edgeY = Math.min(edgeY, n.y)
      }
      const by = edgeY - 28 - busOffset
      pts = [a, { x: a.x, y: by }, { x: b.x, y: by }, b]
    }
  } else if (isHorizA !== isHorizB) {
    // Perpendicular sides: clean 1-bend L-elbow when facing each other, stubbed otherwise.
    const canSimple = isHorizA
      ? (b.x - a.x) * nA.x >= 8 && (a.y - b.y) * nB.y >= 8
      : (b.y - a.y) * nA.y >= 8 && (a.x - b.x) * nB.x >= 8
    if (canSimple) {
      pts = isHorizA ? [a, { x: b.x, y: a.y }, b] : [a, { x: a.x, y: b.y }, b]
    } else {
      const sA = { x: a.x + nA.x * STUB, y: a.y + nA.y * STUB }
      const sB = { x: b.x + nB.x * STUB, y: b.y + nB.y * STUB }
      pts = isHorizA ? [a, sA, { x: sA.x, y: sB.y }, sB, b] : [a, sA, { x: sB.x, y: sA.y }, sB, b]
    }
  } else {
    // Opposite sides (bottom->top, right->left, top->bottom, left->right)
    const forward = isHorizA ? (b.x - a.x) * nA.x >= 12 : (b.y - a.y) * nA.y >= 12
    if (forward) {
      const aligned = isHorizA ? Math.abs(a.y - b.y) < 3 : Math.abs(a.x - b.x) < 3
      if (aligned) {
        pts = [a, b]
      } else if (isHorizA) {
        const midX = (a.x + b.x) / 2
        pts = [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b]
      } else {
        const midY = (a.y + b.y) / 2
        pts = [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b]
      }
    } else {
      const sA = { x: a.x + nA.x * STUB, y: a.y + nA.y * STUB }
      const sB = { x: b.x + nB.x * STUB, y: b.y + nB.y * STUB }
      if (isHorizA) {
        const midY = (a.y + b.y) / 2 + (Math.abs(a.y - b.y) < 30 ? -46 - busOffset : 0)
        pts = [a, sA, { x: sA.x, y: midY }, { x: sB.x, y: midY }, sB, b]
      } else {
        const midX = (a.x + b.x) / 2 + (Math.abs(a.x - b.x) < 30 ? -90 - busOffset : 0)
        pts = [a, sA, { x: midX, y: sA.y }, { x: midX, y: sB.y }, sB, b]
      }
    }
  }

  const simp = simplifyPoints(pts)
  const path = roundedPath(simp, 10)
  // Place label cleanly near the source exit on the first segment so Yes/No sits right next to its diamond.
  let mx = (a.x + b.x) / 2
  let my = (a.y + b.y) / 2
  if (simp.length >= 2) {
    const p0 = simp[0], p1 = simp[1]
    const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y)
    if (simp.length === 2 || segLen < 68) {
      mx = (p0.x + p1.x) / 2
      my = (p0.y + p1.y) / 2
    } else {
      const t = Math.min(0.45, 38 / segLen)
      mx = p0.x + (p1.x - p0.x) * t
      my = p0.y + (p1.y - p0.y) * t
    }
  }
  return { path, mx, my }
}

function PaletteGlyph({ type }: { type: string }) {
  return (
    <svg className={`palette-glyph glyph-${type}`} viewBox="0 0 22 15" width="22" height="15" aria-hidden>
      {type === 'start' || type === 'end' ? (
        <rect x="1" y="2" width="20" height="11" rx="5.5" />
      ) : type === 'process' ? (
        <rect x="1" y="2" width="20" height="11" rx="1" />
      ) : type === 'decision' ? (
        <polygon points="11,1 21,7.5 11,14 1,7.5" />
      ) : type === 'io' ? (
        <polygon points="4.5,2 21,2 17.5,13 1,13" />
      ) : type === 'document' ? (
        <path d="M1.5,1.5 L20.5,1.5 L20.5,11 C15.5,7.5 6.5,14.5 1.5,11 Z" />
      ) : type === 'database' ? (
        <>
          <path d="M3,4 L3,11.5 A8,2.4 0 0 0 19,11.5 L19,4 Z" />
          <ellipse cx="11" cy="4" rx="8" ry="2.4" />
        </>
      ) : (
        <circle cx="11" cy="7.5" r="5.5" />
      )}
    </svg>
  )
}

export default function FlowchartLab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const reviewId = searchParams.get('review') || ''
  const focusTopic = searchParams.get('focus') || ''

  const [scenarios, setScenarios] = useState<any[] | null>(null)
  const [draft, setDraft] = useState<any | null>(null)
  const [draftLoading, setDraftLoading] = useState(Boolean(reviewId))
  const [draftError, setDraftError] = useState('')
  const [focusNodes, setFocusNodes] = useState<string[]>([])
  const [latest, setLatest] = useState<Record<string, any>>({})
  const [activeId, setActiveId] = useState(searchParams.get('scenario') || 'solar-quote')

  const [nodes, setNodes] = useState<FNode[]>([])
  const [edges, setEdges] = useState<FEdge[]>([])
  const edgesRef = useRef<FEdge[]>(edges)
  edgesRef.current = edges
  const [selected, setSelected] = useState<{ type: 'node' | 'edge'; id: string } | null>(null)
  const [linkingFrom, setLinkingFrom] = useState<{ nodeId: string; side: PortSide } | null>(null)
  const [hoverSnap, setHoverSnap] = useState<{ nodeId: string; side: PortSide } | null>(null)
  const [tempPos, setTempPos] = useState<{ x: number; y: number } | null>(null)
  const [feedback, setFeedback] = useState<GradeFeedback | null>(null)
  const [attempts, setAttempts] = useState<any[]>([])
  const [checking, setChecking] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [newNodeId, setNewNodeId] = useState<string | null>(null)
  const [panel, setPanel] = useState<PanelKey>(null)
  const [hintOpen, setHintOpen] = useState(false)
  const [hintIndex, setHintIndex] = useState(0)

  // Endless-canvas viewport: pan (x, y) + zoom (k). The sheet itself is unbounded.
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null)
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  const viewRef = useRef(view)
  useEffect(() => { viewRef.current = view }, [view])
  const [panning, setPanning] = useState(false)
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; pointerId: number } | null>(null)
  const spaceRef = useRef(false)
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean; pushed: boolean; k: number } | null>(null)
  const graphRef = useRef<GraphSnapshot>({ nodes: [], edges: [] })
  graphRef.current = { nodes, edges }
  const undoStackRef = useRef<GraphSnapshot[]>([])
  const redoStackRef = useRef<GraphSnapshot[]>([])
  const labelEditRef = useRef<{ key: string; time: number } | null>(null)

  const labRef = useRef<HTMLDivElement>(null)
  const [nativeFs, setNativeFs] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const isFullscreen = nativeFs || focusMode

  useEffect(() => {
    get('/practice/flowchart/scenarios')
      .then((d) => {
        setScenarios(d.scenarios)
        setLatest(d.latest || {})
        if (!d.scenarios.find((s: any) => s.id === activeId) && d.scenarios[0]) setActiveId(d.scenarios[0].id)
      })
      .catch((e) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Review mode: load the editable rebuild of the student's submitted flowchart.
  useEffect(() => {
    if (!reviewId) {
      setDraft(null); setDraftLoading(false); setDraftError(''); setFocusNodes([])
      return
    }
    let cancelled = false
    setDraftLoading(true); setDraftError(''); setDraft(null); setFocusNodes([])
    get(`/review/${encodeURIComponent(reviewId)}/editor${focusTopic ? `?focus=${encodeURIComponent(focusTopic)}` : ''}`)
      .then((d) => {
        if (cancelled) return
        setDraft(d)
        setFocusNodes(d.focus_nodes || [])
        setActiveId(d.scenario_id)
        setDraftLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setDraftError(e.message || 'Could not load your submitted flowchart.')
        setDraftLoading(false)
      })
    return () => { cancelled = true }
  }, [reviewId, focusTopic])

  const scenario = useMemo(() => scenarios?.find((s) => s.id === activeId) || null, [scenarios, activeId])
  const reviewMode = Boolean(reviewId && draft && scenario && draft.scenario_id === scenario.id)
  const visibleScenarios = useMemo(() => {
    const all = scenarios || []
    const list = [...all.filter((s) => !s.generated), ...all.filter((s) => s.generated).slice(-3)]
    if (scenario && !list.some((s) => s.id === scenario.id)) list.push(scenario)
    return list
  }, [scenarios, scenario])
  const nodeById = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n])), [nodes])

  // Load scenario draft / starter (or the review draft when opened from Post-exam review)
  useEffect(() => {
    if (!scenario) return
    if (reviewId && draftLoading) return
    setLoaded(false)
    setFeedback(null)
    setSelected(null); setLinkingFrom(null); setHoverSnap(null); setTempPos(null); setPanel(null)
    setHintOpen(false); setHintIndex(0)
    const useReviewDraft = Boolean(reviewId && draft && draft.scenario_id === scenario.id)
    const starter = useReviewDraft
      ? cleanStarter(draft.nodes, draft.edges)
      : cleanStarter(scenario.starter_nodes || [], scenario.starter_edges || [])
    const storageKey = useReviewDraft ? `atlas:flow:review:${reviewId}` : `atlas:flow:${scenario.id}`
    let saved: { nodes: FNode[]; edges: FEdge[] } | null = null
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          const candidate = cleanStarter(parsed.nodes, parsed.edges)
          // Migrate unedited v1 review drafts to the clean top-to-bottom layout automatically.
          if (useReviewDraft && parsed.layoutVersion !== LAYOUT_VERSION && contentSignature(candidate) === contentSignature(starter)) {
            saved = null
          } else {
            saved = candidate
          }
        }
      }
    } catch {}
    const initial = saved ?? starter
    undoStackRef.current = []
    redoStackRef.current = []
    labelEditRef.current = null
    graphRef.current = { nodes: initial.nodes, edges: initial.edges }
    setNodes(initial.nodes); setEdges(initial.edges)
    get(`/attempts?tool=flowchart&scenario_id=${encodeURIComponent(scenario.id)}&limit=8`).then((d) => {
      setAttempts(d.attempts || [])
      if (d.attempts?.length) setLatest((prev) => ({ ...prev, [scenario.id]: { score: d.attempts[0].score, created_at: d.attempts[0].created_at } }))
    }).catch(() => {})
    window.setTimeout(() => setLoaded(true), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.id, reviewId, draftLoading, draft?.scenario_id])

  useEffect(() => {
    if (!scenario || !loaded) return
    const useReviewDraft = Boolean(reviewId && draft && draft.scenario_id === scenario.id)
    const key = useReviewDraft ? `atlas:flow:review:${reviewId}` : `atlas:flow:${scenario.id}`
    try { localStorage.setItem(key, JSON.stringify({ nodes, edges, layoutVersion: LAYOUT_VERSION })) } catch {}
  }, [nodes, edges, scenario?.id, reviewId, draft, loaded])

  // ---- Viewport math (screen <-> world) ------------------------------------
  const zoomAt = useCallback((nextK: number, cx: number, cy: number) => {
    setView((v) => {
      const k = Math.max(MIN_K, Math.min(MAX_K, nextK))
      const wx = (cx - v.x) / v.k
      const wy = (cy - v.y) / v.k
      return { k, x: cx - wx * k, y: cy - wy * k }
    })
  }, [])

  const zoomBy = (factor: number) => {
    const el = viewportEl
    if (!el) return
    const v = viewRef.current
    zoomAt(v.k * factor, el.clientWidth / 2, el.clientHeight / 2)
  }

  const fitView = useCallback((list: FNode[]) => {
    const el = viewportEl
    if (!el) return
    const w = el.clientWidth || 1000
    const h = el.clientHeight || 650
    if (!list.length) { setView({ x: 0, y: 0, k: 1 }); return }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const n of list) {
      const s = NODE_SIZES[n.type] || NODE_SIZES.process
      minX = Math.min(minX, n.x); minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x + s.w); maxY = Math.max(maxY, n.y + s.h)
    }
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY)
    const compact = w < 780
    const padX = compact ? 18 : 48
    const padTop = compact ? 186 : 162
    const padBottom = compact ? 118 : 104
    const availW = Math.max(160, w - padX * 2)
    const availH = Math.max(160, h - padTop - padBottom)
    const k = Math.max(MIN_K, Math.min(1, availW / bw, availH / bh))
    setView({ k, x: (w - bw * k) / 2 - minX * k, y: padTop + (availH - bh * k) / 2 - minY * k })
  }, [viewportEl])

  const centerOnNode = useCallback((target: FNode) => {
    const el = viewportEl
    if (!el) return
    const w = el.clientWidth || 1000
    const h = el.clientHeight || 650
    const s = NODE_SIZES[target.type] || NODE_SIZES.process
    const k = w < 600 ? 0.78 : 0.88
    setView({ k, x: w / 2 - (target.x + s.w / 2) * k, y: h / 2 - (target.y + s.h / 2) * k })
  }, [viewportEl])

  const fitLatestRef = useRef<() => void>(() => {})
  fitLatestRef.current = () => fitView(nodes)

  // After the sheet loads: fit the whole chart, or focus the review mistake shapes.
  useEffect(() => {
    if (!loaded || !viewportEl) return
    if (reviewId && focusNodes.length) {
      const first = focusNodes.map((id) => nodes.find((n) => n.id === id)).find(Boolean)
      if (first) {
        setSelected({ type: 'node', id: first.id })
        window.setTimeout(() => centerOnNode(first), 70)
        return
      }
    }
    const t = window.setTimeout(() => fitView(nodes), 40)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, viewportEl])

  // Native wheel: two-finger scroll pans the sheet; Ctrl/Cmd+scroll (pinch) zooms at the cursor.
  // Wheels over floating overlays (result checklist, checks, brief, inspector, bars) scroll what is under
  // the pointer instead of panning the sheet behind it.
  useEffect(() => {
    const el = viewportEl
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const target = e.target as Element | null
      if (target?.closest?.('.flow-overlay')) return
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect()
        const v = viewRef.current
        const factor = Math.exp(-e.deltaY * 0.0015)
        const k = Math.max(MIN_K, Math.min(MAX_K, v.k * factor))
        const cx = e.clientX - rect.left, cy = e.clientY - rect.top
        const wx = (cx - v.x) / v.k, wy = (cy - v.y) / v.k
        setView({ k, x: cx - wx * k, y: cy - wy * k })
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [viewportEl])

  // Fullscreen (native where available, fixed-viewport fallback otherwise).
  useEffect(() => {
    const onFs = () => {
      const active = document.fullscreenElement === labRef.current
      setNativeFs(active)
      window.setTimeout(() => fitLatestRef.current?.(), 120)
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFullscreen = async () => {
    if (focusMode) { setFocusMode(false); window.setTimeout(() => fitLatestRef.current?.(), 60); return }
    if (document.fullscreenElement) {
      try { await document.exitFullscreen() } catch {}
      return
    }
    const el = labRef.current
    if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen()
        return
      } catch {}
    }
    setFocusMode(true)
    window.setTimeout(() => fitLatestRef.current?.(), 80)
  }

  const backToReview = () => {
    if (draft?.href) navigate(draft.href)
    else if (reviewId) navigate(`/review/${reviewId}`)
    else navigate('/review')
  }

  const selectScenario = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('scenario', id)
    next.delete('review'); next.delete('focus')
    setSearchParams(next, { replace: true })
    setActiveId(id)
  }

  const generateNew = async () => {
    setGenerating(true)
    try {
      const res = await post('/practice/generate', { tool: 'flowchart' })
      const all = await get('/practice/flowchart/scenarios')
      setScenarios(all.scenarios)
      selectScenario(res.scenario.id)
      setPanel(null)
      toast(`New scenario generated: ${res.scenario.title}`)
    } catch (e: any) {
      toast(e.message || 'Could not generate a scenario', 'error')
    } finally {
      setGenerating(false)
    }
  }

  // ---- Sheet interactions ---------------------------------------------------
  const clampNode = (x: number, y: number) => ({
    x: Math.max(-5000, Math.min(5000, Math.round(x / 10) * 10)),
    y: Math.max(-5000, Math.min(5000, Math.round(y / 10) * 10)),
  })

  // Undo/redo history for graph edits (nodes, edges, labels). Pan/zoom stays untouched.
  const pushUndo = useCallback(() => {
    const current = graphRef.current
    undoStackRef.current.push({ nodes: current.nodes, edges: current.edges })
    if (undoStackRef.current.length > 100) undoStackRef.current.shift()
    redoStackRef.current = []
    labelEditRef.current = null
  }, [])

  const recordLabelUndo = useCallback((key: string) => {
    const now = Date.now()
    const last = labelEditRef.current
    if (last && last.key === key && now - last.time <= 800) {
      last.time = now
      return
    }
    const current = graphRef.current
    undoStackRef.current.push({ nodes: current.nodes, edges: current.edges })
    if (undoStackRef.current.length > 100) undoStackRef.current.shift()
    redoStackRef.current = []
    labelEditRef.current = { key, time: now }
  }, [])

  const applySnapshot = useCallback((snap: GraphSnapshot) => {
    graphRef.current = snap
    edgesRef.current = snap.edges
    labelEditRef.current = null
    setNodes(snap.nodes)
    setEdges(snap.edges)
    setSelected((sel) => {
      if (!sel) return sel
      if (sel.type === 'node') return snap.nodes.some((n) => n.id === sel.id) ? sel : null
      return snap.edges.some((e) => e.id === sel.id) ? sel : null
    })
    setLinkingFrom(null)
    setHoverSnap(null)
    setTempPos(null)
  }, [])

  const undo = useCallback(() => {
    const previous = undoStackRef.current.pop()
    if (!previous) return false
    const current = graphRef.current
    redoStackRef.current.push({ nodes: current.nodes, edges: current.edges })
    applySnapshot(previous)
    return true
  }, [applySnapshot])

  const redo = useCallback(() => {
    const next = redoStackRef.current.pop()
    if (!next) return false
    const current = graphRef.current
    undoStackRef.current.push({ nodes: current.nodes, edges: current.edges })
    applySnapshot(next)
    return true
  }, [applySnapshot])

  const addNode = (type: string, defaultLabel: string) => {
    pushUndo()
    if (linkingFrom) { setLinkingFrom(null); setHoverSnap(null); setTempPos(null) }
    const el = viewportEl
    const v = viewRef.current
    const s = NODE_SIZES[type] || NODE_SIZES.process
    const cx = (el?.clientWidth || 1000) / 2
    const cy = (el?.clientHeight || 650) / 2
    const stagger = nodes.length % 6
    const pos = clampNode(
      (cx - v.x) / v.k - s.w / 2 + stagger * 20,
      (cy - v.y) / v.k - s.h / 2 + (stagger % 4) * 20,
    )
    const node: FNode = { id: uid('n'), type, label: defaultLabel, ...pos }
    setNodes((prev) => [...prev, node])
    setSelected({ type: 'node', id: node.id })
    setNewNodeId(node.id)
    window.setTimeout(() => setNewNodeId(null), 450)
  }

  const deleteNode = useCallback((id: string) => {
    pushUndo()
    setNodes((prev) => prev.filter((n) => n.id !== id))
    setEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id))
    setSelected((sel) => (sel?.type === 'node' && sel.id === id ? null : sel))
    setLinkingFrom((lf) => (lf?.nodeId === id ? null : lf))
    setHoverSnap((hs) => (hs?.nodeId === id ? null : hs))
  }, [pushUndo])

  const deleteEdge = useCallback((id: string) => {
    pushUndo()
    setEdges((prev) => prev.filter((e) => e.id !== id))
    setSelected((sel) => (sel?.type === 'edge' && sel.id === id ? null : sel))
  }, [pushUndo])

  const addEdge = useCallback((fromId: string, toId: string, reqFromSide?: PortSide, reqToSide?: PortSide) => {
    if (!fromId || !toId || fromId === toId) return false
    const fromNode = nodeById[fromId]; const toNode = nodeById[toId]
    if (!fromNode || !toNode) return false
    const current = edgesRef.current
    if (current.some((e) => e.from === fromId && e.to === toId)) {
      toast('Those shapes are already connected', 'info')
      return false
    }
    const outgoing = current.filter((e) => e.from === fromId)
    let label = ''
    if (fromNode.type === 'decision') {
      if (outgoing.length >= 2) {
        toast('This decision already has two exits. Delete one before adding another.', 'info')
        return false
      }
      const used = new Set(outgoing.map((e) => (e.label || '').trim().toLowerCase()))
      label = !used.has('yes') ? 'Yes' : !used.has('no') ? 'No' : ''
    }
    const auto = chooseAutoSides(fromNode, toNode, nodes)
    const fromSide: SidePref = reqFromSide && reqFromSide !== auto.fromSide ? reqFromSide : 'auto'
    const toSide: SidePref = reqToSide && reqToSide !== auto.toSide ? reqToSide : 'auto'
    const edge: FEdge = { id: uid('e'), from: fromId, to: toId, label, fromSide, toSide }
    pushUndo()
    const next = [...current, edge]
    edgesRef.current = next
    setEdges(next)
    setSelected({ type: 'edge', id: edge.id })
    return true
  }, [nodeById, nodes, toast, pushUndo])

  const startPan = (e: React.PointerEvent) => {
    const v = viewRef.current
    panRef.current = { sx: e.clientX, sy: e.clientY, ox: v.x, oy: v.y, moved: false, pointerId: e.pointerId }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch {}
    setPanning(true)
  }

  const onViewportPointerDown = (e: React.PointerEvent) => {
    const target = e.target as Element
    if (target.closest('.flow-overlay')) return
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return
    const onInteractive = Boolean(target.closest('.flow-node, .flow-edge-hit, .flow-edge-label'))
    if (!(e.button === 1 || spaceRef.current || !onInteractive)) return
    e.preventDefault()
    startPan(e)
  }

  const onViewportPointerMove = (e: React.PointerEvent) => {
    const p = panRef.current
    if (!p || p.pointerId !== e.pointerId) return
    const dx = e.clientX - p.sx, dy = e.clientY - p.sy
    if (Math.hypot(dx, dy) > 3) p.moved = true
    setView((v) => ({ ...v, x: p.ox + dx, y: p.oy + dy }))
  }

  const onViewportPointerUp = (e: React.PointerEvent) => {
    const p = panRef.current
    if (!p) return
    panRef.current = null
    setPanning(false)
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId) } catch {}
    if (!p.moved) {
      setSelected(null); setLinkingFrom(null); setHoverSnap(null); setTempPos(null)
    }
  }

  const handleNodePointerDown = (e: React.PointerEvent, node: FNode) => {
    if (e.button === 1 || spaceRef.current) return // let the viewport pan
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.stopPropagation()
    if (linkingFrom) {
      if (linkingFrom.nodeId !== node.id) {
        const wpt = screenToWorld(e.clientX, e.clientY)
        addEdge(linkingFrom.nodeId, node.id, linkingFrom.side, nearestSide(node, wpt))
      }
      setLinkingFrom(null); setHoverSnap(null); setTempPos(null)
      return
    }
    setSelected({ type: 'node', id: node.id })
    const target = e.currentTarget as HTMLElement
    try { target.setPointerCapture(e.pointerId) } catch {}
    dragRef.current = { id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false, pushed: false, k: viewRef.current.k }
  }

  const handleNodePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.sx) / d.k; const dy = (e.clientY - d.sy) / d.k
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return
    if (!d.pushed) { d.pushed = true; pushUndo() }
    d.moved = true
    const pos = clampNode(d.ox + dx, d.oy + dy)
    setNodes((prev) => prev.map((n) => (n.id === d.id ? { ...n, x: pos.x, y: pos.y } : n)))
  }

  const handleNodePointerUp = (e: React.PointerEvent) => {
    if (dragRef.current) {
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId) } catch {}
      dragRef.current = null
    }
  }

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = viewportEl?.getBoundingClientRect()
    const v = viewRef.current
    if (!rect) return { x: 0, y: 0 }
    return { x: (clientX - rect.left - v.x) / v.k, y: (clientY - rect.top - v.y) / v.k }
  }

  const startConnect = (e: React.PointerEvent, node: FNode, side: PortSide) => {
    e.stopPropagation(); e.preventDefault()
    const handle = e.currentTarget as HTMLElement
    try { handle.setPointerCapture(e.pointerId) } catch {}
    setSelected({ type: 'node', id: node.id })
    setLinkingFrom({ nodeId: node.id, side })
    setHoverSnap(null)
    setTempPos(portPos(node, side))
  }

  const moveConnect = (e: React.PointerEvent) => {
    if (!linkingFrom) return
    const wpt = screenToWorld(e.clientX, e.clientY)
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    const targetEl = el?.closest('[data-node-id]') as HTMLElement | null
    const targetId = targetEl?.getAttribute('data-node-id')
    if (targetId && targetId !== linkingFrom.nodeId && nodeById[targetId]) {
      const snapSide = nearestSide(nodeById[targetId], wpt)
      setHoverSnap({ nodeId: targetId, side: snapSide })
      setTempPos(portPos(nodeById[targetId], snapSide))
    } else {
      setHoverSnap(null)
      setTempPos(wpt)
    }
  }

  const endConnect = (e: React.PointerEvent) => {
    if (!linkingFrom) return
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId) } catch {}
    const wpt = screenToWorld(e.clientX, e.clientY)
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    const targetEl = el?.closest('[data-node-id]') as HTMLElement | null
    const targetId = targetEl?.getAttribute('data-node-id')
    if (targetId && targetId !== linkingFrom.nodeId && nodeById[targetId]) {
      const snapSide = nearestSide(nodeById[targetId], wpt)
      addEdge(linkingFrom.nodeId, targetId, linkingFrom.side, snapSide)
    }
    setLinkingFrom(null); setHoverSnap(null); setTempPos(null)
  }

  // Keyboard: space = temporary pan mode, Esc closes panel/linking/fullscreen, Del removes selection.
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const tag = (target as HTMLElement)?.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target)) {
        spaceRef.current = true
        const el = e.target as HTMLElement | null
        if (!el?.closest('button, a, [role="button"]')) e.preventDefault()
      }
      if (isTyping(e.target)) return
      const historyAction = undoRedoAction(e)
      if (historyAction) {
        e.preventDefault()
        if (historyAction === 'undo') undo(); else redo()
        return
      }
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {})
          return
        }
        if (focusMode) { setFocusMode(false); window.setTimeout(() => fitLatestRef.current?.(), 60) }
        else if (hintOpen) setHintOpen(false)
        else if (panel) setPanel(null)
        else if (linkingFrom) { setLinkingFrom(null); setHoverSnap(null); setTempPos(null) }
        else setSelected(null)
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault()
        if (selected.type === 'node') deleteNode(selected.id); else deleteEdge(selected.id)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false }
    const onBlur = () => { spaceRef.current = false }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [selected, deleteNode, deleteEdge, panel, hintOpen, focusMode, linkingFrom, undo, redo])

  const updateNodeLabel = (id: string, label: string) => {
    recordLabelUndo('node:' + id)
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, label } : n)))
  }
  const updateEdgeLabel = (id: string, label: string) => {
    recordLabelUndo('edge:' + id)
    setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, label } : e)))
  }
  const updateEdgeSides = (id: string, patch: { fromSide?: SidePref; toSide?: SidePref }) => {
    pushUndo()
    setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  const reset = () => {
    if (!scenario) return
    pushUndo()
    if (reviewMode && draft) {
      const source = cleanStarter(draft.nodes, draft.edges)
      setNodes(source.nodes); setEdges(source.edges)
      setSelected(null); setLinkingFrom(null); setTempPos(null); setFeedback(null)
      try { localStorage.removeItem(`atlas:flow:review:${reviewId}`) } catch {}
      setPanel(null)
      window.setTimeout(() => fitView(source.nodes), 50)
      toast(`Reset to your submission — ${shortcutLabel('Z')} to undo`)
      return
    }
    const starter = cleanStarter(scenario.starter_nodes || [], scenario.starter_edges || [])
    setNodes(starter.nodes); setEdges(starter.edges)
    setSelected(null); setLinkingFrom(null); setTempPos(null); setFeedback(null)
    try { localStorage.removeItem(`atlas:flow:${scenario.id}`) } catch {}
    setPanel(null)
    window.setTimeout(() => fitView(starter.nodes), 50)
    toast(`Canvas reset — ${shortcutLabel('Z')} to undo`)
  }

  const check = async () => {
    if (!scenario) return
    setChecking(true)
    try {
      const res = await post('/practice/flowchart/check', { scenario_id: scenario.id, nodes, edges })
      setFeedback(res)
      setLatest((prev) => ({ ...prev, [scenario.id]: { score: res.score, created_at: new Date().toISOString() } }))
      setPanel('result')
      window.dispatchEvent(new CustomEvent('atlas:progress-updated', { detail: { source: 'flowchart' } }))
      const hist = await get(`/attempts?tool=flowchart&scenario_id=${encodeURIComponent(scenario.id)}&limit=8`)
      setAttempts(hist.attempts || [])
      toast(`Checked: ${res.score}/10 — ${res.band}`)
      if (res.plan_completed?.length) toast(`Plan task ticked: ${res.plan_completed[0].title}`)
      if (isFullscreen) window.setTimeout(() => fitLatestRef.current?.(), 40)
    } catch (e: any) {
      toast(e.message || 'Could not check flowchart', 'error')
    } finally {
      setChecking(false)
    }
  }

  const loadAttempt = (a: any) => {
    const loadedData = cleanStarter(a.payload?.nodes || [], a.payload?.edges || [])
    pushUndo()
    setNodes(loadedData.nodes); setEdges(loadedData.edges)
    setFeedback(a.feedback)
    setSelected(null); setLinkingFrom(null); setTempPos(null)
    setPanel(null)
    window.setTimeout(() => fitView(loadedData.nodes), 50)
    toast(`Loaded attempt from ${formatWhen(a.created_at)}`)
  }

  const liveChecks = useMemo(() => {
    const starts = nodes.filter((n) => n.type === 'start')
    const ends = nodes.filter((n) => n.type === 'end')
    const unlabelled = nodes.filter((n) => !n.label.trim())
    const decisions = nodes.filter((n) => n.type === 'decision')
    const badDecisions = decisions.filter((d) => {
      const outs = edges.filter((e) => e.from === d.id)
      const labels = outs.map((e) => e.label.trim().toLowerCase())
      return outs.length !== 2 || !labels.includes('yes') || !labels.includes('no')
    })
    const adjacency = new Map<string, string[]>()
    edges.forEach((e) => { if (!adjacency.has(e.from)) adjacency.set(e.from, []); adjacency.get(e.from)!.push(e.to) })
    const fromStart = new Set<string>(starts.map((s) => s.id))
    const q = [...fromStart]
    while (q.length) { const u = q.shift()!; for (const v of adjacency.get(u) || []) if (!fromStart.has(v)) { fromStart.add(v); q.push(v) } }
    const reachEnd = new Set<string>(ends.map((s) => s.id))
    let changed = true
    while (changed) {
      changed = false
      for (const e of edges) if (reachEnd.has(e.to) && !reachEnd.has(e.from)) { reachEnd.add(e.from); changed = true }
    }
    const unreachable = starts.length > 0 && nodes.some((n) => !fromStart.has(n.id))
    const deadEnds = ends.length > 0 && nodes.some((n) => !reachEnd.has(n.id))
    const isolated = nodes.filter((n) => n.type !== 'start' && n.type !== 'end' && !edges.some((e) => e.from === n.id || e.to === n.id))
    return [
      { label: 'Start and End shapes', ok: starts.length >= 1 && ends.length >= 1, hint: 'Add both terminators.' },
      { label: 'Every shape labelled', ok: nodes.length > 0 && unlabelled.length === 0, hint: 'Give every shape a clear label.' },
      { label: 'Decisions have Yes + No exits', ok: decisions.length > 0 && badDecisions.length === 0, hint: 'Each diamond needs exactly two exits labelled Yes and No.' },
      { label: 'All shapes reachable from START', ok: nodes.length > 1 && !unreachable && isolated.length === 0, hint: 'Connect every shape into the flow.' },
      { label: 'Every path can reach END (no dead ends)', ok: nodes.length > 1 && ends.length > 0 && !deadEnds, hint: 'Follow each branch to END.' },
    ]
  }, [nodes, edges])
  const allLiveOk = liveChecks.every((c) => c.ok)
  const hints = useMemo(() => buildFlowHints(scenario, nodes, edges), [scenario, nodes, edges])

  if (error && !scenarios) return <div className="card"><ErrorState message={error} /></div>
  if (!scenarios) return <div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading flowchart studio…</p></div></div>
  if (!scenario) return <div className="card empty-state"><h3>No flowchart scenarios</h3></div>
  if (reviewId && draftLoading && !draft) {
    return <div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Opening your submitted flowchart…</p></div></div>
  }

  const selectedNode = selected?.type === 'node' ? nodeById[selected.id] : null
  const selectedEdge = selected?.type === 'edge' ? edges.find((e) => e.id === selected.id) : null
  const linkSource = linkingFrom ? nodeById[linkingFrom.nodeId] : null
  const focusedSet = new Set(focusNodes)
  const busCounters: Record<string, number> = {}
  const edgeRender = edges.map((e) => {
    const from = nodeById[e.from]; const to = nodeById[e.to]
    if (!from || !to) return null
    const auto = chooseAutoSides(from, to, nodes)
    const fromSide: PortSide = e.fromSide && e.fromSide !== 'auto' ? e.fromSide : auto.fromSide
    const toSide: PortSide = e.toSide && e.toSide !== 'auto' ? e.toSide : auto.toSide
    const busKey = fromSide === toSide ? `${to.id}:${fromSide}` : `${from.id}:${fromSide}`
    const busIdx = fromSide === toSide ? (busCounters[busKey] = (busCounters[busKey] || 0) + 1) - 1 : 0
    const a = portPos(from, fromSide); const b = portPos(to, toSide)
    const excl = new Set([from.id, to.id])
    return { e, fromSide, toSide, c: routeOrthogonal(a, fromSide, b, toSide, busIdx * 10, nodes, excl) }
  }).filter(Boolean) as { e: FEdge; fromSide: PortSide; toSide: PortSide; c: { path: string; mx: number; my: number } }[]

  const togglePanel = (key: PanelKey) => {
    setHintOpen(false)
    setPanel((cur) => (cur === key ? null : key))
  }
  const closePanel = () => setPanel(null)
  const openHint = () => {
    setPanel(null)
    setHintIndex(0)
    setHintOpen(true)
  }
  const toggleHint = () => {
    if (hintOpen) { setHintOpen(false); return }
    openHint()
  }

  return (
    <div ref={labRef} className={cls('flowchart-lab flow-studio', focusMode && 'flow-focus')}>
      <div
        ref={setViewportEl}
        className={cls('flow-viewport', panning && 'panning', linkingFrom && 'linking')}
        style={{ backgroundSize: `${20 * view.k}px ${20 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onViewportPointerMove}
        onPointerUp={onViewportPointerUp}
        onPointerCancel={onViewportPointerUp}
      >
        <div className="flow-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="flow-edges" viewBox="-6000 -6000 12000 12000" width={12000} height={12000} style={{ left: -6000, top: -6000 }} aria-hidden>
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-3)" />
              </marker>
              <marker id="arrow-selected" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent)" />
              </marker>
            </defs>
            {edgeRender.map(({ e, c }) => {
              const isSel = selected?.type === 'edge' && selected.id === e.id
              return (
                <g key={e.id} className="flow-edge-group">
                  <path d={c.path} className="flow-edge-hit" onClick={(ev) => { ev.stopPropagation(); setSelected({ type: 'edge', id: e.id }) }} />
                  <path d={c.path} className={cls('flow-edge', isSel && 'selected')} markerEnd={isSel ? 'url(#arrow-selected)' : 'url(#arrow)'} />
                </g>
              )
            })}
            {linkingFrom && nodeById[linkingFrom.nodeId] && tempPos && (() => {
              const a = portPos(nodeById[linkingFrom.nodeId], linkingFrom.side)
              const toSide = hoverSnap?.side || nearestSide(nodeById[linkingFrom.nodeId], tempPos)
              const seg = hoverSnap
                ? routeOrthogonal(a, linkingFrom.side, tempPos, toSide, 0, nodes, new Set([linkingFrom.nodeId, hoverSnap.nodeId])).path
                : `M ${a.x} ${a.y} L ${tempPos.x} ${tempPos.y}`
              return <path d={seg} className="flow-edge temp" markerEnd="url(#arrow-selected)" />
            })()}
          </svg>

          {edgeRender.map(({ e, c }) => (e.label || selected?.id === e.id) && (
            <button
              key={`label-${e.id}`}
              className={cls('flow-edge-label', selected?.type === 'edge' && selected.id === e.id && 'selected', e.label.toLowerCase() === 'yes' && 'yes', e.label.toLowerCase() === 'no' && 'no')}
              style={{ left: c.mx, top: c.my }}
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={(ev) => { ev.stopPropagation(); setSelected({ type: 'edge', id: e.id }) }}
              title="Edit connection label"
            >
              {e.label || 'label?'}
            </button>
          ))}

          {nodes.map((n) => {
            const s = NODE_SIZES[n.type] || NODE_SIZES.process
            const isSel = selected?.type === 'node' && selected.id === n.id
            const dbRx = (s.w - 4) / 2
            return (
              <motion.div
                key={n.id}
                data-node-id={n.id}
                className={cls('flow-node', `type-${n.type}`, isSel && 'selected', newNodeId === n.id && 'pop', linkingFrom?.nodeId === n.id && 'linking-source', hoverSnap?.nodeId === n.id && 'snap-target', reviewMode && focusedSet.has(n.id) && 'focus-target')}
                style={{ left: n.x, top: n.y, width: s.w, height: s.h }}
                role="button"
                tabIndex={0}
                aria-label={`${NODE_LABEL[n.type]}: ${n.label}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    if (linkingFrom && linkingFrom.nodeId !== n.id) {
                      addEdge(linkingFrom.nodeId, n.id, linkingFrom.side)
                      setLinkingFrom(null); setHoverSnap(null); setTempPos(null)
                    } else setSelected({ type: 'node', id: n.id })
                  }
                }}
                onDoubleClick={(e) => { e.stopPropagation(); setSelected({ type: 'node', id: n.id }); setPanel('inspector') }}
                onPointerDown={(e) => handleNodePointerDown(e, n)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={handleNodePointerUp}
                onPointerCancel={handleNodePointerUp}
                initial={newNodeId === n.id ? { scale: 0.7, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', bounce: 0.25, duration: 0.35 }}
              >
                <svg className="flow-shape-svg" viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden>
                  {n.type === 'start' || n.type === 'end' ? (
                    <rect x={1.5} y={1.5} width={s.w - 3} height={s.h - 3} rx={(s.h - 3) / 2} />
                  ) : n.type === 'io' ? (
                    <polygon points={`18,1.5 ${s.w - 1.5},1.5 ${s.w - 18},${s.h - 1.5} 1.5,${s.h - 1.5}`} />
                  ) : n.type === 'decision' ? (
                    <polygon points={`${s.w / 2},2 ${s.w - 2},${s.h / 2} ${s.w / 2},${s.h - 2} 2,${s.h / 2}`} />
                  ) : n.type === 'document' ? (
                    <path d={`M 1.5 1.5 L ${s.w - 1.5} 1.5 L ${s.w - 1.5} ${s.h - 11} C ${s.w * 0.72} ${s.h - 23}, ${s.w * 0.28} ${s.h + 1}, 1.5 ${s.h - 10} Z`} />
                  ) : n.type === 'database' ? (
                    <>
                      <path d={`M 2 13 L 2 ${s.h - 13} A ${dbRx} 11 0 0 0 ${s.w - 2} ${s.h - 13} L ${s.w - 2} 13 Z`} />
                      <ellipse cx={s.w / 2} cy={13} rx={dbRx} ry={11} />
                    </>
                  ) : n.type === 'connector' ? (
                    <circle cx={s.w / 2} cy={s.h / 2} r={s.w / 2 - 2} />
                  ) : (
                    <rect x={1.5} y={1.5} width={s.w - 3} height={s.h - 3} rx={2} />
                  )}
                </svg>
                <div className="flow-node-label" style={{ fontSize: n.type === 'decision' ? (n.label.length > 48 ? 8.5 : n.label.length > 34 ? 9.5 : 10.5) : (n.label.length > 54 ? 8.5 : n.label.length > 38 ? 9.5 : n.label.length > 26 ? 10.5 : 11.5) }}>
                  {n.label || <span className="placeholder">Select to edit</span>}
                </div>
                {n.type !== 'end' && PORT_SIDES.map((side) => (
                  <button
                    key={side}
                    data-port-side={side}
                    className={cls('flow-port', `port-${side}`, hoverSnap?.nodeId === n.id && hoverSnap.side === side && 'snap')}
                    title={`Drag from ${side} to connect`}
                    aria-label={`Connect from ${side} of shape`}
                    onPointerDown={(e) => startConnect(e, n, side)}
                    onPointerMove={moveConnect}
                    onPointerUp={endConnect}
                    onPointerCancel={() => { setLinkingFrom(null); setHoverSnap(null); setTempPos(null) }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ))}
                {n.type === 'end' && hoverSnap?.nodeId === n.id && (
                  <span className={cls('flow-snap-dot', `port-${hoverSnap.side}`)} aria-hidden />
                )}
              </motion.div>
            )
          })}
        </div>

        {nodes.length === 0 && (
          <div className="flow-empty-hint">
            <MousePointer2 />
            <strong>Empty sheet</strong>
            <span>Tap a shape in the palette to add it. Drag the sheet to pan, {modifierLabel()}+scroll to zoom.</span>
          </div>
        )}
        {linkingFrom && (
          <div className="flow-link-banner"><Link2 size={14} /> Click a target shape to connect from “{linkSource?.label || 'shape'}” · Esc to cancel</div>
        )}

        {/* ---------------- Floating overlays (never push the canvas) ---------------- */}
        <div className="flow-overlay flow-top-left" onPointerDown={(e) => e.stopPropagation()}>
          {reviewMode ? (
            <div className="flow-review-pill">
              <div className="lab-review-icon"><FilePenLine /></div>
              <div className="lab-review-text">
                <span className="eyebrow">Review mode · {draft.subtitle}</span>
                <strong>{draft.title}</strong>
                {focusTopic ? <p className="flow-review-focus"><Target size={12} /> Focus: <b>{focusTopic}</b> — matching shapes are highlighted</p> : null}
              </div>
              <button className="btn btn-secondary btn-sm" onClick={backToReview}><ArrowLeft /> Review</button>
              <button className="icon-btn" onClick={reset} title="Reset to the flowchart you submitted" aria-label="Reset to my submission"><RotateCcw /></button>
            </div>
          ) : (
            <button className={cls('flow-scenario-btn', panel === 'scenarios' && 'active')} onClick={() => togglePanel('scenarios')} title="Switch or generate a scenario">
              <span className="flow-scenario-icon"><Workflow /></span>
              <span className="flow-scenario-btn-text"><strong>{scenario.title}</strong><small>{scenario.minutes} min · {scenario.difficulty} · tap to switch</small></span>
              <ChevronDown size={15} className={cls(panel === 'scenarios' && 'rot')} />
            </button>
          )}
          {reviewId && draftError && !draft && (
            <div className="flow-inline-warn"><AlertCircle size={14} /> {draftError} Showing the clean starter instead.</div>
          )}
          <div className="flow-palette flow-palette-float" role="toolbar" aria-label="Standard flowchart symbols">
            {PALETTE.map((p) => (
              <button key={p.type} className="palette-btn" onClick={() => addNode(p.type, p.defaultLabel)} title={`Add ${p.label}`}>
                <PaletteGlyph type={p.type} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flow-overlay flow-top-right" onPointerDown={(e) => e.stopPropagation()}>
          <div className="flow-actions">
            <button className={cls('flow-action', panel === 'brief' && 'active')} onClick={() => togglePanel('brief')} title="Flowchart brief & key data"><Info /><span>Brief</span></button>
            <button className={cls('flow-action', hintOpen && 'active')} onClick={toggleHint} title="Give me a small hint" aria-label="Hint"><Lightbulb /><span>Hint</span></button>
            <button className={cls('flow-action', panel === 'checks' && 'active')} onClick={() => togglePanel('checks')} title="Quick structural checks">
              <ListChecks /><span>Checks</span><em className={cls('flow-action-badge', allLiveOk && 'ok')}>{liveChecks.filter((c) => c.ok).length}/{liveChecks.length}</em>
            </button>
            <button className={cls('flow-action', panel === 'result' && 'active')} onClick={() => togglePanel('result')} title="Check result">
              <Target /><span>Result</span>{feedback && <em className={cls('flow-action-badge', feedback.score >= 8 ? 'ok' : feedback.score >= 5 ? 'mid' : 'low')}>{feedback.score}</em>}
            </button>
            <button className={cls('flow-action', panel === 'history' && 'active')} onClick={() => togglePanel('history')} title="Attempt history"><History /><span>History</span></button>
            <button className={cls('flow-action', panel === 'inspector' && 'active')} onClick={() => togglePanel('inspector')} title="Inspector"><MousePointer2 /><span>Inspect</span></button>
            <button className="flow-action primary" onClick={check} disabled={checking} title="Check my work (scores out of 10)">
              {checking ? <Loader2 className="spin" /> : <ShieldCheck />}<span>Check my work</span>
            </button>
            <button className="flow-action icon-only" onClick={toggleFullscreen} title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen endless canvas'} aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
              {isFullscreen ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
        </div>

        {panel && (
          <aside className={cls('flow-overlay flow-panel', `flow-panel-${panel}`)} onPointerDown={(e) => e.stopPropagation()} aria-label={PANEL_TITLE[panel] || 'Panel'}>
            <div className="flow-panel-head">
              <strong>{panel === 'result' && feedback ? `Result · ${feedback.score}/10` : (PANEL_TITLE[panel] || '')}</strong>
              <button className="icon-btn" onClick={closePanel} aria-label="Close panel"><X /></button>
            </div>
            <div className="flow-panel-body">
              {panel === 'brief' && (
                <div className="flow-panel-scroll">
                  <FlowchartBrief
                    scenario={scenario}
                    reviewNote={reviewMode ? draft.note : null}
                    onHint={openHint}
                  />
                </div>
              )}

              {panel === 'scenarios' && (
                <div className="flow-scenario-list">
                  {reviewMode ? (
                    <div className="grade-note"><Info size={14} /> You’re editing your submitted flowchart. Use “Review” to go back before switching scenarios.</div>
                  ) : (
                    <>
                      {visibleScenarios.map((s) => (
                        <button key={s.id} className={cls('scenario-chip', s.id === scenario.id && 'active', s.generated && 'generated')} onClick={() => { selectScenario(s.id); closePanel() }}>
                          <span className="scenario-chip-icon blue">{s.generated ? <Sparkles /> : <Workflow />}</span>
                          <span><strong>{s.title}</strong><small>{s.minutes} min · {s.difficulty}</small></span>
                          {latest[s.id] && <span className={cls('scenario-score', latest[s.id].score >= 8 ? 'good' : latest[s.id].score >= 5 ? 'mid' : 'low')}>{latest[s.id].score}/10</span>}
                        </button>
                      ))}
                      <button className="btn btn-secondary btn-sm generate-btn" onClick={generateNew} disabled={generating}>
                        {generating ? <Loader2 className="spin" /> : <Sparkles />} New scenario
                      </button>
                      <p className="card-sub">Each new scenario picks a Unit 4 past-paper topic (or a fresh solar variant) plus a linked Unit 3 project scenario.</p>
                    </>
                  )}
                </div>
              )}

              {panel === 'inspector' && (
                selectedNode ? (
                  <div className="inspector">
                    <div className="inspector-row"><span className={cls('badge', selectedNode.type === 'decision' ? 'orange' : selectedNode.type === 'io' ? 'unit4' : 'outline')}>{NODE_LABEL[selectedNode.type]}</span></div>
                    <label className="field-label">Label</label>
                    <textarea className="textarea inspector-text" rows={selectedNode.type === 'decision' ? 2 : 2} value={selectedNode.label} onChange={(e) => updateNodeLabel(selectedNode.id, e.target.value)} onBlur={() => { labelEditRef.current = null }} placeholder="Type the shape label…" />
                    {selectedNode.type === 'decision' && <p className="hint-text">Decision wording: e.g. <code>length ≥ 5 AND length ≤ 15?</code>. It needs two outgoing edges labelled <strong>Yes</strong> and <strong>No</strong>.</p>}
                    {selectedNode.type === 'io' && <p className="hint-text">Start the label with INPUT or OUTPUT, e.g. <code>INPUT roofLength</code>.</p>}
                    {selectedNode.type === 'process' && <p className="hint-text">Show the calculation or assignment, e.g. <code>area ← length × width</code>.</p>}
                    <div className="inspector-actions">
                      {selectedNode.type !== 'end' && (
                        <button className={cls('btn btn-secondary btn-sm', linkingFrom?.nodeId === selectedNode.id && 'active-link')} onClick={() => { setLinkingFrom(linkingFrom?.nodeId === selectedNode.id ? null : { nodeId: selectedNode.id, side: 'bottom' }); setHoverSnap(null); setTempPos(null) }}>
                          <Link2 /> {linkingFrom?.nodeId === selectedNode.id ? 'Cancel linking' : 'Link to…'}
                        </button>
                      )}
                      <button className="btn btn-danger btn-sm" onClick={() => deleteNode(selectedNode.id)}><Trash2 /> Delete</button>
                    </div>
                  </div>
                ) : selectedEdge ? (
                  <div className="inspector">
                    <div className="inspector-row"><span className="badge unit4"><Unlink size={12} /> {nodeById[selectedEdge.from]?.label || '?'} → {nodeById[selectedEdge.to]?.label || '?'}</span></div>
                    <label className="field-label">Exit label</label>
                    <input className="input" value={selectedEdge.label} onChange={(e) => updateEdgeLabel(selectedEdge.id, e.target.value)} onBlur={() => { labelEditRef.current = null }} placeholder="e.g. Yes / No" />
                    <div className="quick-label-row">
                      <button className="btn btn-secondary btn-sm" onClick={() => updateEdgeLabel(selectedEdge.id, 'Yes')}>Yes</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => updateEdgeLabel(selectedEdge.id, 'No')}>No</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => updateEdgeLabel(selectedEdge.id, '')}>Blank</button>
                    </div>
                    <label className="field-label">Attach from</label>
                    <div className="side-picker">
                      {(['auto', ...PORT_SIDES] as SidePref[]).map((s) => (
                        <button key={`from-${s}`} className={cls('side-btn', (selectedEdge.fromSide || 'auto') === s && 'active')} onClick={() => updateEdgeSides(selectedEdge.id, { fromSide: s })}>{s}</button>
                      ))}
                    </div>
                    <label className="field-label">Attach to</label>
                    <div className="side-picker">
                      {(['auto', ...PORT_SIDES] as SidePref[]).map((s) => (
                        <button key={`to-${s}`} className={cls('side-btn', (selectedEdge.toSide || 'auto') === s && 'active')} onClick={() => updateEdgeSides(selectedEdge.id, { toSide: s })}>{s}</button>
                      ))}
                    </div>
                    <div className="inspector-actions">
                      <button className="btn btn-danger btn-sm" onClick={() => deleteEdge(selectedEdge.id)}><Trash2 /> Delete connection</button>
                    </div>
                  </div>
                ) : (
                  <div className="inspector-empty">
                    <div className="empty-icon" style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--surface-3)', display: 'grid', placeItems: 'center', marginBottom: 8 }}><MousePointer2 size={18} /></div>
                    <strong>Nothing selected</strong>
                    <p>Tap a shape or line to edit it here, or use the quick editor at the bottom of the sheet. Double-click a shape to open this panel. Drag any of the four blue handles (top, right, bottom, left) onto another shape to connect.</p>
                  </div>
                )
              )}

              {panel === 'checks' && (
                <>
                  <div className="live-check-list">
                    {liveChecks.map((c) => (
                      <div key={c.label} className={cls('live-check', c.ok && 'ok')}>
                        {c.ok ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="hint-text" style={{ marginTop: 10 }}>{allLiveOk ? 'Structure looks clean. Press Check my work for the full scenario rubric.' : 'These are quick structure checks. The full check also tests validation, calculations, scenario requirements and outputs.'}</p>
                </>
              )}

              {panel === 'result' && (
                feedback ? (
                  <>
                    <div className="feedback-head flow-feedback-head">
                      <ScoreRing score={feedback.score} max={10} size={78} subtitle="/ 10" />
                      <div style={{ flex: 1, minWidth: 140 }}>
                        <div className="eyebrow">Check result</div>
                        <h2 style={{ fontSize: 18 }}>{feedback.band}</h2>
                        <p>{feedback.summary}</p>
                      </div>
                    </div>
                    <div className="check-list compact">
                      {feedback.checks.map((c) => (
                        <div key={c.id} className={cls('check-item', c.status)}>
                          <CheckStatusIcon status={c.status} size={15} />
                          <div style={{ flex: 1 }}>
                            <div className="check-label">{c.label}</div>
                            {c.detail && <div className="check-detail">{c.detail}</div>}
                            {c.status !== 'pass' && c.hint && <div className="check-hint">Fix: {c.hint}</div>}
                          </div>
                          <span className={cls('badge', c.status === 'pass' ? 'green' : c.status === 'partial' ? 'orange' : 'red')}>{c.status === 'pass' ? 'Pass' : c.status === 'partial' ? `${Math.round(c.got * 100)}%` : 'Missing'}</span>
                        </div>
                      ))}
                    </div>
                    {reviewMode && (
                      <div className="feedback-review-actions">
                        <button className="btn btn-secondary btn-sm" onClick={backToReview}><ArrowLeft /> Back to review</button>
                        <span className="card-sub">Mark matching cards Fixed when you can rebuild this unaided.</span>
                      </div>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={check} disabled={checking}>{checking ? <Loader2 className="spin" /> : <ShieldCheck />} Re-check my work</button>
                  </>
                ) : (
                  <div className="feedback-empty compact-empty">
                    <div className="feedback-empty-art"><Target /></div>
                    <h2>Check my work</h2>
                    <p>Atlas checks BCS structure, validation decisions, calculations, scenario requirements and outputs — then scores it 1–10 with exact fixes.</p>
                    <button className="btn btn-primary" onClick={check} disabled={checking}>{checking ? <Loader2 className="spin" /> : <ShieldCheck />} Check my work</button>
                  </div>
                )
              )}

              {panel === 'history' && (
                attempts.length === 0 ? <p className="card-sub">No attempts yet. Press Check my work to save this flowchart and its feedback.</p> : (
                  <div className="history-list">
                    {attempts.map((a) => (
                      <button key={a.id} className="history-row" onClick={() => loadAttempt(a)}>
                        <span className={cls('attempt-score small', a.score >= 8 ? 'good' : a.score >= 5 ? 'mid' : 'low')}>{a.score}</span>
                        <span style={{ flex: 1, textAlign: 'left' }}><strong>{formatWhen(a.created_at)}</strong><small>{a.feedback?.passed}/{a.feedback?.total_checks} checks · load attempt</small></span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          </aside>
        )}

        {hintOpen && hints.length > 0 && (
          <aside className="flow-overlay flow-hint-pop" onPointerDown={(e) => e.stopPropagation()} aria-label="Hint">
            <div className="flow-hint-head">
              <span className="flow-hint-icon"><Lightbulb size={15} /></span>
              <strong>Hint</strong>
              <span className="flow-hint-count">{(hintIndex % hints.length) + 1} / {hints.length}</span>
              <button className="icon-btn" onClick={() => setHintOpen(false)} aria-label="Close hint"><X size={15} /></button>
            </div>
            <div className="flow-hint-body">
              <strong>{hints[hintIndex % hints.length].title}</strong>
              <p>{hints[hintIndex % hints.length].text}</p>
            </div>
            <div className="flow-hint-foot">
              <span className="flow-hint-tip">A small nudge — not the answer.</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setHintIndex((i) => i + 1)}><Lightbulb size={13} /> Another hint</button>
            </div>
          </aside>
        )}

        {!panel && selectedNode ? (
          <div className="flow-overlay flow-edit-pill" onPointerDown={(e) => e.stopPropagation()}>
            <span className="edit-pill-badge">{NODE_LABEL[selectedNode.type]}</span>
            <textarea
              className="edit-pill-input" rows={selectedNode.label.includes('\n') ? 2 : 1} value={selectedNode.label}
              onChange={(e) => updateNodeLabel(selectedNode.id, e.target.value)}
              onBlur={() => { labelEditRef.current = null }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() } }}
              placeholder="Type the shape label…" aria-label="Shape label"
            />
            {selectedNode.type !== 'end' && (
              <button className={cls('icon-btn', linkingFrom?.nodeId === selectedNode.id && 'active')} title="Link to another shape" onClick={() => { setLinkingFrom(linkingFrom?.nodeId === selectedNode.id ? null : { nodeId: selectedNode.id, side: 'bottom' }); setHoverSnap(null); setTempPos(null) }}><Link2 /></button>
            )}
            <button className="icon-btn" title="Open inspector" onClick={() => setPanel('inspector')}><Info /></button>
            <button className="icon-btn danger" title="Delete shape (Del)" onClick={() => deleteNode(selectedNode.id)}><Trash2 /></button>
          </div>
        ) : !panel && selectedEdge ? (
          <div className="flow-overlay flow-edit-pill" onPointerDown={(e) => e.stopPropagation()}>
            <span className="edit-pill-badge">Connection</span>
            <input
              className="edit-pill-input" value={selectedEdge.label}
              onChange={(e) => updateEdgeLabel(selectedEdge.id, e.target.value)}
              onBlur={() => { labelEditRef.current = null }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              placeholder="e.g. Yes / No" aria-label="Connection label"
            />
            <button className="chip-btn" onClick={() => updateEdgeLabel(selectedEdge.id, 'Yes')}>Yes</button>
            <button className="chip-btn" onClick={() => updateEdgeLabel(selectedEdge.id, 'No')}>No</button>
            <button className="icon-btn" title="Open inspector" onClick={() => setPanel('inspector')}><Info /></button>
            <button className="icon-btn danger" title="Delete connection (Del)" onClick={() => deleteEdge(selectedEdge.id)}><Trash2 /></button>
          </div>
        ) : null}

        <div className="flow-overlay flow-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button className="icon-btn flow-zoom-btn" onClick={() => zoomBy(1 / 1.2)} title="Zoom out"><Minus /></button>
          <button className="flow-zoom-val" onClick={() => {
            const el = viewportEl; if (!el) return
            zoomAt(1, el.clientWidth / 2, el.clientHeight / 2)
          }} title="Reset zoom to 100%">{Math.round(view.k * 100)}%</button>
          <button className="icon-btn flow-zoom-btn" onClick={() => zoomBy(1.2)} title="Zoom in"><Plus /></button>
          <span className="flow-zoom-sep" />
          <button className="flow-zoom-fit" onClick={() => fitView(nodes)} title="Fit the whole flowchart in view">Fit</button>
        </div>

        <div className="flow-overlay flow-hint" onPointerDown={(e) => e.stopPropagation()}>
          <MousePointer2 size={13} /> <span>Drag sheet to pan · {modifierLabel()}+scroll to zoom · drag any side dot to connect</span>
        </div>
      </div>
    </div>
  )
}
