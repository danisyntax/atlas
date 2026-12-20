import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BookOpen, ClipboardCheck, Code2, Command, FileQuestion, FileSearch, FlaskConical, GraduationCap, LayoutDashboard, Library,
  Layers, Menu, MessageCircle, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Sparkles, Sun, TrendingUp, Upload, Wifi, WifiOff,
  Wrench, ClipboardList, X, Zap, ArrowRight,
} from 'lucide-react'
import { get, patch } from '../api'
import { useTheme } from '../theme'
import { cls, countdownParts, formatDateWithDay, formatTime, plural } from '../utils'
import { shortcutLabel } from '../platform'
import UploadModal from './UploadModal'
import { Modal } from './ui'
import { useToast } from './toast'
import type { AIInfo } from './ProviderForm'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/library', label: 'Library', icon: Library, badgeKey: 'pending' },
  { to: '/learn', label: 'Learn', icon: GraduationCap },
  { to: '/practice', label: 'Practice', icon: Wrench },
  { to: '/review', label: 'Post-exam review', icon: FileSearch },
  { to: '/tutor', label: 'Tutor', icon: Sparkles },
  { to: '/grades', label: 'Grades', icon: TrendingUp },
]

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard', '/library': 'Library', '/learn': 'Learn', '/practice': 'Practice',
  '/review': 'Post-exam review', '/tutor': 'Tutor', '/grades': 'Grades', '/settings': 'Settings',
}

interface CmdItem { label: string; sub?: string; to: string; icon: React.ComponentType<{ className?: string }>; keywords?: string }

const CMDS: CmdItem[] = [
  { label: 'Dashboard', sub: 'Today’s plan and countdown', to: '/', icon: LayoutDashboard, keywords: 'home today' },
  { label: 'Library', sub: 'Files, ZIPs and source packs', to: '/library', icon: Library, keywords: 'upload files sources' },
  { label: 'Learn', sub: 'Modules and examiner insights', to: '/learn', icon: GraduationCap, keywords: 'lessons revision' },
  { label: 'Practice home', sub: 'Pick a lab or quick quiz', to: '/practice', icon: Wrench, keywords: 'practice labs hub' },
  { label: 'Practice · Flowchart builder', sub: 'Build and check a BCS flowchart', to: '/practice?tab=flowchart', icon: Layers, keywords: 'flowchart unit 4' },
  { label: 'Practice · Test Plan lab', sub: 'Normal, abnormal, extreme tests', to: '/practice?tab=testplan', icon: ClipboardCheck, keywords: 'test plan unit 4' },
  { label: 'Practice · Python lab', sub: 'Mini IDE with scenario checks', to: '/practice?tab=python', icon: Code2, keywords: 'python code ide' },
  { label: 'Practice · Unit 3 workspaces', sub: 'PID, Gantt, checkpoint, email', to: '/practice?tab=unit3', icon: ClipboardList, keywords: 'unit 3 pid gantt email' },
  { label: 'Practice · Exam questions', sub: 'Clean exam sheets + infinite generated papers', to: '/practice?tab=exam', icon: FileQuestion, keywords: 'exam paper scenario generated questions' },
  { label: 'Practice · Traps', sub: 'Examiner-report quick questions', to: '/practice?tab=traps', icon: Zap, keywords: 'quiz traps' },
  { label: 'Practice · Flashcards', sub: 'Active recall with spacing', to: '/practice?tab=flashcards', icon: BookOpen, keywords: 'cards recall' },
  { label: 'Post-exam review', sub: 'Past papers, mistakes and how to fix them', to: '/review', icon: FileSearch, keywords: 'flowchart mistakes past exam upload pdf' },
  { label: 'Tutor', sub: 'Ask across your sources', to: '/tutor', icon: MessageCircle, keywords: 'chat ai ask' },
  { label: 'Grades', sub: 'Units 3 & 4 marks and what-if', to: '/grades', icon: TrendingUp, keywords: 'marks scores targets' },
  { label: 'Settings · AI & mode', sub: 'API key, model, effort, offline/online', to: '/settings#ai', icon: Sparkles, keywords: 'online offline api key effort deepseek model' },
  { label: 'Settings', sub: 'Exam dates, plan, appearance, AI', to: '/settings', icon: Settings, keywords: 'theme api exam dates' },
]

export default function Layout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { resolved, toggle } = useTheme()
  const { toast } = useToast()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('atlas-sidebar-collapsed') === '1' } catch { return false }
  })
  const [uploadOpen, setUploadOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const [session, setSession] = useState<any | null>(null)
  const [ai, setAi] = useState<AIInfo | null>(null)
  const [switchingMode, setSwitchingMode] = useState(false)
  const mainRef = useRef<HTMLDivElement>(null)

  const pageKey = '/' + (location.pathname.split('/')[1] || '')
  const pageTitle = PAGE_TITLES[pageKey] || 'Atlas'

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname, location.search])

  useEffect(() => {
    try { localStorage.setItem('atlas-sidebar-collapsed', collapsed ? '1' : '0') } catch {}
  }, [collapsed])

  const refreshSidebar = useCallback(() => {
    get('/library/overview').then((d) => setPending(d?.storage?.pending_sort || 0)).catch(() => {})
    get('/settings').then((s) => {
      const now = Date.now()
      const next = (s.sessions || []).filter((x: any) => new Date(x.end_iso).getTime() >= now)
        .sort((a: any, b: any) => a.start_iso.localeCompare(b.start_iso))[0]
      setSession(next || null)
      setAi(s.ai || null)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    refreshSidebar()
    const onLib = () => refreshSidebar()
    const onAi = ({ detail }: CustomEvent<AIInfo>) => setAi(detail)
    const onUpload = () => setUploadOpen(true)
    window.addEventListener('atlas:library-updated', onLib)
    window.addEventListener('atlas:ai-updated', onAi)
    window.addEventListener('atlas:open-upload', onUpload)
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('atlas:library-updated', onLib)
      window.removeEventListener('atlas:ai-updated', onAi)
      window.removeEventListener('atlas:open-upload', onUpload)
      window.removeEventListener('keydown', onKey)
    }
  }, [refreshSidebar])

  const toggleMode = async () => {
    if (!ai || switchingMode) return
    const next = ai.mode === 'offline' ? 'online' : 'offline'
    setSwitchingMode(true)
    try {
      const s = await patch('/settings', { ai_mode: next })
      window.dispatchEvent(new CustomEvent('atlas:ai-updated', { detail: s.ai }))
      if (next === 'offline') toast('Offline mode on — no AI or web requests')
      else if (s.ai.configured) toast('Online mode on — AI and web are available')
      else toast('Online mode on — add your API key in Settings → AI', 'info')
    } catch (e: any) {
      toast(e.message || 'Could not switch mode', 'error')
    } finally {
      setSwitchingMode(false)
    }
  }

  const modeLabel = !ai ? 'Mode' : ai.mode === 'offline' ? 'Offline' : ai.configured ? 'Online' : 'Online · no key'
  const modeTitle = !ai ? 'AI mode'
    : ai.mode === 'offline' ? 'Offline mode is on — click to switch to Online (AI + web)'
      : ai.configured ? `Online · ${ai.model_label} · effort ${ai.effort}. Click for Offline mode.`
        : 'Online mode needs an API key — click to switch to Offline, or add a key in Settings → AI'

  return (
    <div className={cls('app-shell', collapsed && 'sidebar-collapsed')}>
      <div className="ambient" aria-hidden />
      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}
      <aside className={cls('sidebar', mobileOpen && 'open')}>
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 3.2 4.2 20.2h3.5l1.5-3.6h5.6l1.5 3.6h3.5L12 3.2Zm-1.7 10.5L12 9.6l1.7 4.1h-3.4Z" fill="currentColor" />
              <circle cx="18.6" cy="5.6" r="2.1" fill="currentColor" opacity=".65" />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-name">Atlas</div>
            <div className="brand-sub">Units 3 &amp; 4 · BTEC Computing</div>
          </div>
        </div>

        <div className="sidebar-label">Workspace</div>
        <nav className="nav-list" aria-label="Main">
          {NAV.map((item) => {
            const Icon = item.icon
            const badge = item.badgeKey === 'pending' && pending > 0 ? pending : null
            return (
              <NavLink key={item.to} to={item.to} end={item.end as boolean | undefined} title={item.label} className={({ isActive }) => cls('nav-item', isActive && 'active')}>
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="nav-active" className="nav-active-bg" transition={{ type: 'spring', bounce: 0.12, duration: 0.42 }} />}
                    <Icon className="nav-icon" />
                    <span className="label">{item.label}</span>
                    {badge && <span className="nav-count">{badge}</span>}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar-spacer" />

        {session && (
          <button className="sidebar-exam" onClick={() => navigate('/grades')} style={{ textAlign: 'left' }} title={`${session.label} · ${session.date}`}>
            <div className="sidebar-exam-top">
              <span className="sidebar-exam-label">Next session</span>
              <span className="sidebar-exam-days">
                {(() => {
                  const c = countdownParts(session.start_iso)
                  return c.days > 0 ? `${c.days}d ${c.hours}h` : c.hours > 0 ? `${c.hours}h ${c.mins}m` : 'Now'
                })()}
              </span>
            </div>
            <div className="sidebar-exam-title">{session.label}</div>
            <div className="sidebar-exam-meta">{formatDateWithDay(session.date)} · {formatTime(session.start_time)}{session.room && ' · ' + session.room}</div>
          </button>
        )}

        <div className="sidebar-footer">
          <NavLink to="/settings" className={({ isActive }) => cls('icon-btn', isActive && 'active')} title="Settings" aria-label="Settings">
            <Settings />
          </NavLink>
          <button className="icon-btn" onClick={toggle} title={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Toggle theme">
            {resolved === 'dark' ? <Sun /> : <Moon />}
          </button>
          <div style={{ flex: 1 }} className="sidebar-footer-spacer" />
          <button className="btn btn-primary btn-sm sidebar-upload-btn" onClick={() => setUploadOpen(true)} title="Upload to Library">
            <Upload /> <span className="sidebar-upload-label">Upload</span>
          </button>
        </div>
      </aside>

      <div className="main-area" ref={mainRef}>
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu /></button>
            <button
              className="icon-btn sidebar-collapse-btn"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? 'Expand sidebar' : 'Minimise sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Minimise sidebar'}
              aria-pressed={collapsed}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
            <div className="topbar-crumb">
              Atlas <span style={{ opacity: 0.35 }}>/</span> <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <button className="cmdk-btn" onClick={() => setCmdOpen(true)} title={`Command menu (${shortcutLabel('K')})`}>
              <Search style={{ width: 14, height: 14 }} />
              <span className="cmdk-label">Jump to…</span>
              <kbd>{shortcutLabel('K')}</kbd>
            </button>
            <button className={cls('mode-chip', ai?.mode === 'offline' ? 'offline' : ai?.configured ? 'online' : 'needs-key')} onClick={toggleMode} title={modeTitle} disabled={!ai || switchingMode} aria-label={modeTitle}>
              {ai?.mode === 'offline' ? <WifiOff /> : <Wifi />}
              <span>{modeLabel}</span>
            </button>
            <button className="icon-btn" onClick={() => setUploadOpen(true)} title="Upload to Library" aria-label="Upload"><Upload /></button>
            <button className="icon-btn" onClick={toggle} title="Toggle light/dark" aria-label="Toggle theme">{resolved === 'dark' ? <Sun /> : <Moon />}</button>
          </div>
        </header>

        <motion.main
          key={location.pathname}
          className="page-transition"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        >
          <Outlet context={{ openUpload: () => setUploadOpen(true) }} />
        </motion.main>
      </div>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={refreshSidebar} />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  )
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setIdx(0)
      window.setTimeout(() => inputRef.current?.focus(), 60)
    }
  }, [open])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return CMDS
    return CMDS.filter((c) => `${c.label} ${c.sub || ''} ${c.keywords || ''}`.toLowerCase().includes(needle))
  }, [q])

  useEffect(() => { setIdx(0) }, [q])

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  return (
    <Modal open={open} onClose={onClose} className="cmdk-modal">
      <div className="cmdk-search">
        <Search />
        <input
          ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to a page or tool…"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(list.length - 1, i + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) }
            if (e.key === 'Enter' && list[idx]) { e.preventDefault(); go(list[idx].to) }
            if (e.key === 'Escape') onClose()
          }}
        />
        <button className="icon-btn" onClick={onClose}><X /></button>
      </div>
      <div className="cmdk-list">
        {list.length === 0 && <div className="cmdk-empty">No matches for “{q}”</div>}
        {list.map((c, i) => {
          const Icon = c.icon
          return (
            <button key={c.label} className={cls('cmdk-item', i === idx && 'active')} onMouseEnter={() => setIdx(i)} onClick={() => go(c.to)}>
              <span className="cmdk-icon"><Icon /></span>
              <span className="cmdk-text"><strong>{c.label}</strong>{c.sub && <small>{c.sub}</small>}</span>
              <ArrowRight className="cmdk-arrow" />
            </button>
          )
        })}
      </div>
      <div className="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>
    </Modal>
  )
}
