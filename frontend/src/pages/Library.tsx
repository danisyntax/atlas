import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, ClipboardCheck,
  Code2, Download, Eye, File, FileArchive, FileCode2, FileImage, FileSpreadsheet, FileText,
  Folder, FolderOpen, HardDrive, Inbox, Layers, List, Loader2, MessageCircle, Pencil, Plus,
  RefreshCw, ScrollText, Search, Sparkles, Trash2, Upload, X, XCircle,
} from 'lucide-react'
import { del, get, patch, post } from '../api'
import { useToast } from '../components/toast'
import PdfViewer from '../components/PdfViewer'
import { ErrorState, Modal, ModalHeader, Spinner } from '../components/ui'
import { cls, fileIconKind, formatBytes, formatDateShort, formatWhen, plural, unitColor, unitLabel } from '../utils'
import type { ArchiveEntry, LibraryFile, SourcePack } from '../types'
import './library.css'

const UNIT_OPTIONS = [
  { value: 'unit4', label: 'Unit 4 · Software Design' },
  { value: 'unit3', label: 'Unit 3 · Project Management' },
  { value: 'exams', label: 'Exam papers · Past papers' },
  { value: 'inbox', label: 'Inbox · General IT & Textbooks' },
]

type FilterKey = 'all' | 'pending' | 'exams' | 'unit4' | 'unit3' | 'inbox'
type ViewMode = 'folders' | 'list'
type SortCol = 'name' | 'unit' | 'ext' | 'size' | 'created_at'

const FILTER_META: Record<FilterKey, { label: string; short: string; sub: string; color: string; icon: React.ComponentType<any> }> = {
  all: {
    label: 'All Files',
    short: 'All',
    sub: 'Everything indexed in your study library',
    color: '',
    icon: Folder,
  },
  pending: {
    label: 'Needs Confirmation',
    short: 'Needs Confirm',
    sub: 'Review Atlas’s suggested unit and folder for new uploads',
    color: 'orange',
    icon: Sparkles,
  },
  exams: {
    label: 'Exam papers',
    short: 'Exam papers',
    sub: 'Official past exam papers & task booklets — kept separate from unit materials',
    color: 'exam',
    icon: ScrollText,
  },
  unit4: {
    label: 'Unit 4 · Software Design',
    short: 'Unit 4',
    sub: 'Flowcharts, pseudocode, test plans, Python & evaluation',
    color: 'blue',
    icon: Code2,
  },
  unit3: {
    label: 'Unit 3 · Project Management',
    short: 'Unit 3',
    sub: 'PID, Gantt charts, risks, checkpoint report & sponsor email',
    color: 'purple',
    icon: ClipboardCheck,
  },
  inbox: {
    label: 'Inbox · General & Textbooks',
    short: 'Inbox · General',
    sub: 'Universal IT books & multi-unit references — searchable by Atlas Tutor',
    color: 'teal',
    icon: BookOpen,
  },
}

function FileTypeIcon({ ext }: { ext: string }) {
  const kind = fileIconKind(ext)
  const map: Record<string, { icon: React.ComponentType<any>; cls: string }> = {
    pdf: { icon: FileText, cls: 'red' },
    doc: { icon: FileText, cls: 'blue' },
    slides: { icon: Layers, cls: 'orange' },
    sheet: { icon: FileSpreadsheet, cls: 'green' },
    archive: { icon: FileArchive, cls: 'purple' },
    image: { icon: FileImage, cls: 'green' },
    code: { icon: FileCode2, cls: 'blue' },
    project: { icon: ClipboardCheck, cls: 'purple' },
    file: { icon: File, cls: 'gray' },
  }
  const m = map[kind] || map.file
  const Icon = m.icon
  return <div className={cls('file-type-icon', m.cls)}><Icon /></div>
}

function LocationPill({ unitId, pending }: { unitId?: string | null; pending?: boolean }) {
  if (pending) {
    return (
      <span className="loc-pill orange">
        <span className="loc-dot" /> Confirm
      </span>
    )
  }
  if (!unitId) return null
  const color = unitColor(unitId)
  return (
    <span className={cls('loc-pill', color)}>
      <span className="loc-dot" /> {unitLabel(unitId)}
    </span>
  )
}

export default function Library() {
  const { openUpload } = useOutletContext<{ openUpload: () => void }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [overview, setOverview] = useState<any | null>(null)
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<FilterKey>((searchParams.get('filter') as FilterKey) || 'all')
  const [packId, setPackId] = useState<string>(searchParams.get('pack') || '')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('folders')
  const [sortCol, setSortCol] = useState<SortCol>('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({})
  const [packsExpanded, setPacksExpanded] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [previewStack, setPreviewStack] = useState<string[]>([])
  const [confirmingAll, setConfirmingAll] = useState(false)
  const [reclassifying, setReclassifying] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<LibraryFile | null>(null)
  const searchTimer = useRef<number | null>(null)

  const previewId = previewStack.length ? previewStack[previewStack.length - 1] : null

  const openPreview = useCallback((id: string) => {
    setPreviewStack([id])
  }, [])

  const pushPreview = useCallback((id: string) => {
    setPreviewStack((prev) => (prev[prev.length - 1] === id ? prev : [...prev, id]))
  }, [])

  const popPreview = useCallback(() => {
    setPreviewStack((prev) => prev.slice(0, -1))
  }, [])

  const closePreview = useCallback(() => {
    setPreviewStack([])
  }, [])

  const loadOverview = useCallback(async () => {
    try {
      const d = await get('/library/overview')
      setOverview(d)
    } catch (e: any) {
      setError(e.message || 'Could not load library')
    }
  }, [])

  const loadFiles = useCallback(async () => {
    setLoading(true)
    setError('')
    const params = new URLSearchParams()
    if (filter === 'pending') params.set('status', 'pending')
    else if (filter === 'unit3' || filter === 'unit4' || filter === 'inbox' || filter === 'exams') params.set('unit', filter)
    if (packId) params.set('pack_id', packId)
    if (debouncedSearch) params.set('q', debouncedSearch)
    try {
      const d = await get(`/library/files?${params.toString()}`)
      setFiles(d.files || [])
    } catch (e: any) {
      setError(e.message || 'Could not load files')
    } finally {
      setLoading(false)
    }
  }, [filter, packId, debouncedSearch])

  useEffect(() => {
    loadOverview()
    const onUpdated = () => { loadOverview(); loadFiles() }
    window.addEventListener('atlas:library-updated', onUpdated)
    return () => window.removeEventListener('atlas:library-updated', onUpdated)
  }, [loadOverview, loadFiles])

  useEffect(() => { loadFiles() }, [loadFiles])

  useEffect(() => {
    const fp = searchParams.get('filter')
    if (fp && ['all', 'pending', 'exams', 'unit4', 'unit3', 'inbox'].includes(fp)) {
      setFilter(fp as FilterKey)
      setPackId('')
    }
  }, [searchParams])

  useEffect(() => {
    const f = searchParams.get('file')
    if (f) {
      setPreviewStack([f])
      const next = new URLSearchParams(searchParams)
      next.delete('file')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(() => setDebouncedSearch(search.trim()), 200)
    return () => { if (searchTimer.current) window.clearTimeout(searchTimer.current) }
  }, [search])

  const unitCounts = overview?.unit_counts || {}
  const totalCount = overview?.total_files ?? Object.values(unitCounts).reduce((s: number, v: any) => s + (v?.count || 0), 0)
  const pendingCount = overview?.pending_total ?? Object.values(unitCounts).reduce((s: number, v: any) => s + (v?.pending || 0), 0)
  const packs: SourcePack[] = (overview?.packs || []).filter((p: SourcePack) => p.file_count > 0 || p.id === packId)
  const storage = overview?.storage
  const activePack = packs.find((p) => p.id === packId) || null
  const activeMeta = FILTER_META[filter]
  const ActiveIcon = activePack ? FileArchive : activeMeta.icon

  const sortedFiles = useMemo(() => {
    const arr = [...files]
    const dir = sortDir === 'asc' ? 1 : -1
    arr.sort((a, b) => {
      if (sortCol === 'name') return a.name.localeCompare(b.name) * dir
      if (sortCol === 'unit') return (a.unit_id || '').localeCompare(b.unit_id || '') * dir
      if (sortCol === 'ext') return (a.ext || '').localeCompare(b.ext || '') * dir
      if (sortCol === 'size') return ((a.size || 0) - (b.size || 0)) * dir
      return (a.created_at || '').localeCompare(b.created_at || '') * dir
    })
    return arr
  }, [files, sortCol, sortDir])

  const grouped = useMemo(() => {
    const map = new Map<string, { key: string; unit: string; assignment: string; files: LibraryFile[] }>()
    for (const f of sortedFiles) {
      const assignment = f.assignment || (
        f.unit_id === 'inbox' ? 'General IT & reference'
          : f.unit_id === 'exams' ? 'Past exam papers'
            : `${unitLabel(f.unit_id)} materials`
      )
      const key = `${f.unit_id}::${assignment}`
      if (!map.has(key)) map.set(key, { key, unit: f.unit_id, assignment, files: [] })
      map.get(key)!.files.push(f)
    }
    const order = (u: string) => (u === 'exams' ? 0 : u === 'unit4' ? 1 : u === 'unit3' ? 2 : 3)
    return Array.from(map.values()).sort((a, b) => order(a.unit) - order(b.unit) || a.assignment.localeCompare(b.assignment))
  }, [sortedFiles])

  const visibleBytes = useMemo(() => files.reduce((s, f) => s + (f.size || 0), 0), [files])
  const allCollapsed = grouped.length > 0 && grouped.every((g) => collapsedFolders[g.key])

  const toggleFolder = (key: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const toggleAllFolders = () => {
    if (allCollapsed) setCollapsedFolders({})
    else {
      const next: Record<string, boolean> = {}
      grouped.forEach((g) => { next[g.key] = true })
      setCollapsedFolders(next)
    }
  }

  const handleSort = (col: SortCol) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortCol(col)
      setSortDir(col === 'size' || col === 'created_at' ? 'desc' : 'asc')
    }
  }

  const confirmAll = async () => {
    setConfirmingAll(true)
    try {
      const r = await post('/library/confirm', {})
      toast(`Confirmed ${plural(r.confirmed || 0, 'file')}`)
      loadOverview(); loadFiles()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) { toast(e.message || 'Could not confirm', 'error') } finally { setConfirmingAll(false) }
  }

  const reclassify = async () => {
    setReclassifying(true)
    try {
      const r = await post('/library/reclassify', {})
      toast(`Re-sorted ${plural(r.reclassified || 0, 'file')}${r.ai_updated ? ` · AI refined ${r.ai_updated}` : ''}`)
      loadOverview(); loadFiles()
    } catch (e: any) { toast(e.message || 'Could not re-sort', 'error') } finally { setReclassifying(false) }
  }

  const scanInbox = async () => {
    setScanning(true)
    try {
      const r = await post('/library/scan-inbox')
      toast(r.files ? `Imported ${plural(r.files, 'new file')} from drop folder` : 'Drop folder scanned — nothing new')
      loadOverview(); loadFiles()
    } catch (e: any) { toast(e.message || 'Scan failed', 'error') } finally { setScanning(false) }
  }

  const saveFile = async (file: LibraryFile, payload: Partial<LibraryFile> & { confirm?: boolean }) => {
    try {
      await patch(`/library/files/${file.id}`, payload)
      toast(
        payload.unit_id === 'inbox'
          ? 'Saved in Inbox (General · searchable by Tutor)'
          : payload.unit_id === 'exams'
            ? 'Saved in Exam papers'
            : payload.confirm
              ? `Confirmed into ${unitLabel(payload.unit_id || file.unit_id)}`
              : 'Saved changes'
      )
      setEditingId(null)
      loadOverview(); loadFiles()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) { toast(e.message || 'Could not save', 'error') }
  }

  const deleteFile = async (file: LibraryFile) => {
    try {
      await del(`/library/files/${file.id}`)
      toast(`Deleted ${file.name}`)
      setConfirmDelete(null)
      if (previewStack.includes(file.id)) closePreview()
      loadOverview(); loadFiles()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) { toast(e.message || 'Delete failed', 'error') }
  }

  const locationItems: { key: FilterKey; label: string; sub?: string; count: number; color: string; icon: React.ComponentType<any>; pill?: boolean }[] = [
    { key: 'all', label: 'All Files', count: totalCount, color: '', icon: Folder },
    ...(pendingCount > 0 || filter === 'pending'
      ? [{ key: 'pending' as FilterKey, label: 'Needs Confirm', count: pendingCount, color: 'orange', icon: Sparkles, pill: pendingCount > 0 }]
      : []),
    { key: 'exams', label: 'Exam papers', sub: 'Past papers & booklets', count: unitCounts.exams?.count || 0, color: 'exam', icon: ScrollText },
    { key: 'unit4', label: 'Unit 4', sub: 'Software Design', count: unitCounts.unit4?.count || 0, color: 'blue', icon: Code2 },
    { key: 'unit3', label: 'Unit 3', sub: 'Project Mgmt', count: unitCounts.unit3?.count || 0, color: 'purple', icon: ClipboardCheck },
    { key: 'inbox', label: 'Inbox · General', sub: 'Textbooks & AI ready', count: unitCounts.inbox?.count || 0, color: 'teal', icon: BookOpen },
  ]

  const selectFilter = (key: FilterKey) => {
    setFilter(key)
    setPackId('')
  }

  const togglePack = (id: string) => {
    setPackId((prev) => (prev === id ? '' : id))
  }

  return (
    <div className="page wide finder-page">
      <div className="finder-page-head">
        <div>
          <h1>Library</h1>
          <p>Browse course packs, ZIP archives, and universal textbooks indexed for Atlas Tutor.</p>
        </div>
        <div className="finder-head-actions">
          <button className="btn btn-secondary btn-sm" onClick={scanInbox} disabled={scanning}>
            {scanning ? <Loader2 className="spin" /> : <FolderOpen />} Scan drop folder
          </button>
          <button className="btn btn-primary btn-sm" onClick={openUpload}>
            <Plus /> Upload
          </button>
        </div>
      </div>

      <div className="finder-shell">
        {/* Left Finder Source Sidebar (desktop) */}
        <aside className="finder-sidebar" aria-label="Library locations">
          <div className="finder-side-section">
            <div className="finder-side-label">Locations</div>
            {locationItems.map((loc) => {
              const Icon = loc.icon
              const active = filter === loc.key && !packId
              return (
                <button
                  key={loc.key}
                  className={cls('finder-loc-btn', active && 'active')}
                  onClick={() => selectFilter(loc.key)}
                >
                  <span className={cls('finder-loc-icon', loc.color)}><Icon /></span>
                  <span className="finder-loc-text">
                    <span className="finder-loc-title">{loc.label}</span>
                    {loc.sub && <span className="finder-loc-sub">{loc.sub}</span>}
                  </span>
                  <span className={cls('finder-loc-count', loc.pill && 'pending-pill')}>{loc.count}</span>
                </button>
              )
            })}
          </div>

          {packs.length > 0 && (
            <div className="finder-side-section">
              <button className="finder-side-label" onClick={() => setPacksExpanded((v) => !v)}>
                <span>Archives &amp; Packs</span>
                {packsExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              {packsExpanded && (
                <div className="finder-packs-list">
                  {packs.map((p) => (
                    <button
                      key={p.id}
                      className={cls('finder-pack-btn', packId === p.id && 'active')}
                      onClick={() => togglePack(p.id)}
                      title={`${p.name} · ${plural(p.file_count, 'file')}${p.duplicate_count ? ` · ${p.duplicate_count} duplicate(s) skipped` : ''}`}
                    >
                      {p.kind === 'zip' ? <FileArchive /> : p.kind === 'folder' ? <FolderOpen /> : <Inbox />}
                      <span className="finder-pack-name">{p.name}</span>
                      <span className="finder-loc-count">{p.file_count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {storage && (
            <div className="finder-storage-card">
              <div className="finder-storage-top">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <HardDrive size={13} /> Storage
                </strong>
                <span>
                  {formatBytes(storage.library_bytes || 0)} / {formatBytes(storage.limit_bytes || 5 * 1024 * 1024 * 1024)}
                </span>
              </div>
              <div className="progress">
                <span style={{ width: `${Math.min(100, Math.max(2, ((storage.library_bytes || 0) / (storage.limit_bytes || 5 * 1024 * 1024 * 1024)) * 100))}%` }} />
              </div>
              <div className="finder-storage-actions">
                <span className="finder-drop-hint" title={overview?.inbox_path || 'atlas/data/materials'}>
                  {plural(storage.file_count ?? totalCount, 'file')} indexed
                </span>
                <button className="finder-text-btn" onClick={openUpload}>Add…</button>
              </div>
            </div>
          )}
        </aside>

        {/* Main Finder Content Pane */}
        <section className="finder-main">
          {/* Mobile / Tablet color-coded quick filter rails */}
          <div className="finder-mobile-rails">
            <div className="finder-rail-row" role="tablist" aria-label="Filter by location">
              {locationItems.map((loc) => (
                <button
                  key={loc.key}
                  className={cls('finder-rail-pill', loc.color, filter === loc.key && !packId && 'active')}
                  onClick={() => selectFilter(loc.key)}
                >
                  <span className="loc-dot" />
                  <span>{loc.label}</span>
                  <span style={{ opacity: 0.7 }}>{loc.count}</span>
                </button>
              ))}
            </div>
            {packs.length > 0 && (
              <div className="finder-rail-row" aria-label="Filter by archive pack">
                {packs.map((p) => (
                  <button
                    key={p.id}
                    className={cls('finder-rail-pill', packId === p.id && 'active')}
                    onClick={() => togglePack(p.id)}
                  >
                    {p.kind === 'zip' ? <FileArchive size={12} /> : <Folder size={12} />}
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Finder Toolbar */}
          <div className="finder-toolbar">
            <div className="finder-toolbar-title">
              <div className={cls('finder-toolbar-badge', activePack ? 'slate' : activeMeta.color)}>
                <ActiveIcon />
              </div>
              <div style={{ minWidth: 0 }}>
                <h2>{activePack ? activePack.name : activeMeta.label}</h2>
                <p>
                  {activePack
                    ? `${plural(activePack.file_count, 'file')} in archive pack${activePack.duplicate_count ? ` · ${plural(activePack.duplicate_count, 'duplicate')} skipped` : ''}`
                    : activeMeta.sub}
                </p>
              </div>
            </div>

            <div className="finder-toolbar-controls">
              <div className="finder-search">
                <Search />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search files & text…"
                  aria-label="Search library"
                />
                {search && <button className="icon-btn" onClick={() => setSearch('')} aria-label="Clear search"><X size={13} /></button>}
              </div>

              <div className="finder-view-switch" role="group" aria-label="View mode">
                <button className={cls(viewMode === 'folders' && 'active')} onClick={() => setViewMode('folders')} title="Folder groups view">
                  <Folder /> <span>Folders</span>
                </button>
                <button className={cls(viewMode === 'list' && 'active')} onClick={() => setViewMode('list')} title="Finder list view">
                  <List /> <span>List</span>
                </button>
              </div>
            </div>
          </div>

          {/* Context Banners */}
          {pendingCount > 0 && filter !== 'inbox' && (
            <div className="finder-banner pending">
              <div className="finder-banner-left">
                <Sparkles size={15} />
                <span><strong>{plural(pendingCount, 'file')}</strong> awaiting confirmation before locking into Unit 3 or Unit 4.</span>
              </div>
              <div className="finder-banner-actions">
                <button className="btn btn-secondary btn-sm" onClick={reclassify} disabled={reclassifying}>
                  {reclassifying ? <Loader2 className="spin" /> : <RefreshCw />} Re-sort
                </button>
                <button className="btn btn-primary btn-sm" onClick={confirmAll} disabled={confirmingAll}>
                  {confirmingAll ? <Loader2 className="spin" /> : <CheckCheck />} Confirm all Unit 3/4
                </button>
              </div>
            </div>
          )}

          {filter === 'inbox' && !packId && (
            <div className="finder-banner inbox">
              <div className="finder-banner-left">
                <BookOpen size={15} />
                <span><strong>Universal reference shelf:</strong> Full textbooks and general IT files stay here and are automatically searched by <strong>Atlas Tutor</strong> across every unit.</span>
              </div>
              <div className="finder-banner-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => navigate('/tutor')}>
                  <MessageCircle size={13} /> Ask Tutor
                </button>
              </div>
            </div>
          )}

          {filter === 'exams' && !packId && (
            <div className="finder-banner exam">
              <div className="finder-banner-left">
                <ScrollText size={15} />
                <span><strong>Past exam papers:</strong> Official Pearson question booklets stay here as complete papers — never mixed into Unit 4 or Unit 3 materials.</span>
              </div>
              <div className="finder-banner-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => navigate('/practice?tab=exam')}>
                  <FileText size={13} /> Open exam questions
                </button>
              </div>
            </div>
          )}

          {(activePack || debouncedSearch) && (
            <div className="finder-filter-bar">
              <span style={{ color: 'var(--text-3)' }}>Filtered by:</span>
              {activePack && (
                <span className="finder-filter-chip">
                  <FileArchive size={12} /> Archive: {activePack.name}
                  <button onClick={() => setPackId('')} aria-label="Clear archive filter"><X size={10} /></button>
                </span>
              )}
              {debouncedSearch && (
                <span className="finder-filter-chip">
                  <Search size={11} /> “{debouncedSearch}”
                  <button onClick={() => setSearch('')} aria-label="Clear search filter"><X size={10} /></button>
                </span>
              )}
            </div>
          )}

          {error && <div style={{ padding: 14 }}><ErrorState message={error} onRetry={() => { loadOverview(); loadFiles() }} /></div>}

          {/* Main Browser Content */}
          <div className="finder-content">
            {loading && <div className="file-list-loading" style={{ padding: 28, display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center', color: 'var(--text-3)' }}><Spinner /> <span>Loading library…</span></div>}

            {!loading && files.length === 0 && (
              <div className="empty-state" style={{ padding: '56px 20px' }}>
                <div className="empty-icon"><FolderOpen /></div>
                <h3>No files here yet</h3>
                <p>
                  {debouncedSearch
                    ? 'Try a shorter search term, or clear the archive filter.'
                    : filter === 'inbox'
                      ? 'Drop full textbooks, specifications, or general IT notes here so Atlas Tutor can search them across all units.'
                      : filter === 'exams'
                        ? 'Upload a Pearson past-paper PDF — Atlas detects the cover, supervised window and paper reference and files it here automatically.'
                        : 'Upload PDFs, Word docs, slides, spreadsheets, code, or ZIP archives — Atlas checks SHA-256 checksums so duplicates are never re-uploaded.'}
                </p>
                <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {(packId || debouncedSearch || filter !== 'all') && (
                    <button className="btn btn-secondary btn-sm" onClick={() => { setPackId(''); setSearch(''); setFilter('all') }}>Show all files</button>
                  )}
                  <button className="btn btn-primary btn-sm" onClick={openUpload}><Upload /> Upload files</button>
                </div>
              </div>
            )}

            {!loading && files.length > 0 && viewMode === 'folders' && (
              <>
                {grouped.length > 1 && (
                  <div className="finder-folders-bar">
                    <span>{plural(grouped.length, 'folder')}</span>
                    <button className="finder-text-btn" onClick={toggleAllFolders}>
                      {allCollapsed ? 'Expand all' : 'Collapse all'}
                    </button>
                  </div>
                )}
                {grouped.map((g) => {
                  const isCollapsed = !!collapsedFolders[g.key]
                  const color = unitColor(g.unit)
                  return (
                    <div key={g.key} className="folder-group">
                      <button
                        type="button"
                        className="finder-folder-head"
                        onClick={() => toggleFolder(g.key)}
                        aria-expanded={!isCollapsed}
                      >
                        {isCollapsed ? <ChevronRight className="finder-folder-chevron" /> : <ChevronDown className="finder-folder-chevron" />}
                        <span className={cls('finder-folder-dot', color)} />
                        {isCollapsed ? <Folder size={14} /> : <FolderOpen size={14} />}
                        <span className={cls('finder-folder-unit', color)}>{unitLabel(g.unit)}</span>
                        <span className="folder-sep">›</span>
                        <strong>{g.assignment}</strong>
                        <span className="finder-folder-count">{g.files.length}</span>
                      </button>
                      {!isCollapsed && g.files.map((f) => (
                        <FileRow
                          key={f.id}
                          file={f}
                          editing={editingId === f.id}
                          onEdit={() => setEditingId(editingId === f.id ? null : f.id)}
                          onPreview={() => openPreview(f.id)}
                          onSave={(payload) => saveFile(f, payload)}
                          onDelete={() => setConfirmDelete(f)}
                        />
                      ))}
                    </div>
                  )
                })}
              </>
            )}

            {!loading && files.length > 0 && viewMode === 'list' && (
              <div className="finder-table-wrap">
                <table className="finder-table">
                  <thead>
                    <tr>
                      <th><button onClick={() => handleSort('name')}>Name {sortCol === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</button></th>
                      <th><button onClick={() => handleSort('unit')}>Location {sortCol === 'unit' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</button></th>
                      <th><button onClick={() => handleSort('ext')}>Kind {sortCol === 'ext' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</button></th>
                      <th><button onClick={() => handleSort('size')}>Size {sortCol === 'size' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</button></th>
                      <th><button onClick={() => handleSort('created_at')}>Added {sortCol === 'created_at' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</button></th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedFiles.map((f) => (
                      <tr key={f.id} className={cls(f.sort_status === 'pending' && 'pending')} onClick={() => openPreview(f.id)}>
                        <td>
                          <div className="finder-table-name">
                            <FileTypeIcon ext={f.ext} />
                            <div className="finder-table-name-text">
                              <strong title={f.name}>{f.name}</strong>
                              <span>{f.assignment || f.topic || f.rel_path}</span>
                            </div>
                          </div>
                        </td>
                        <td><LocationPill unitId={f.unit_id} pending={f.sort_status === 'pending'} /></td>
                        <td className="finder-table-num">{f.doc_type || (f.ext || '').toUpperCase()}</td>
                        <td className="finder-table-num">{formatBytes(f.size)}</td>
                        <td className="finder-table-num">{formatDateShort(f.created_at)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="finder-table-actions">
                            <button className="icon-btn" title="Quick Look" onClick={() => openPreview(f.id)}><Eye size={15} /></button>
                            <a className="icon-btn" title="Download" href={`/api/library/files/${f.id}/download`}><Download size={15} /></a>
                            <button className="icon-btn" title="Delete" onClick={() => setConfirmDelete(f)}><Trash2 size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* macOS Finder Bottom Path Bar */}
          <div className="finder-pathbar">
            <div className="finder-breadcrumb" aria-label="Library path">
              <button className={cls('finder-crumb-btn', filter === 'all' && !activePack && 'current')} onClick={() => selectFilter('all')}>
                <HardDrive size={12} /> Atlas Library
              </button>
              {filter !== 'all' && !activePack && (
                <>
                  <ChevronRight size={12} style={{ opacity: 0.45 }} />
                  <span className="finder-crumb-btn current">{activeMeta.label}</span>
                </>
              )}
              {activePack && (
                <>
                  <ChevronRight size={12} style={{ opacity: 0.45 }} />
                  <span className="finder-crumb-btn current"><FileArchive size={12} /> {activePack.name}</span>
                </>
              )}
            </div>
            <div className="finder-status-stats">
              {plural(files.length, 'item')} · {formatBytes(visibleBytes)}
            </div>
          </div>
        </section>
      </div>

      {/* Quick Look / Preview & ZIP Archive Explorer */}
      <FilePreview
        fileId={previewId}
        hasBack={previewStack.length > 1}
        onBack={popPreview}
        onOpenFile={pushPreview}
        onClose={closePreview}
        onSaved={() => { loadOverview(); loadFiles() }}
        onDelete={(f) => setConfirmDelete(f)}
        onFilterPack={(id) => { setPackId(id); setFilter('all'); closePreview() }}
      />

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} className="modal-sm" labelledBy="del-file-title">
        <ModalHeader id="del-file-title" title="Delete file?" sub="Removes it from your Atlas library and Tutor search. Original files in your drop folder are never touched." onClose={() => setConfirmDelete(null)} />
        <div className="modal-body">
          <p className="confirm-copy">Delete <strong>{confirmDelete?.name}</strong>?</p>
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => confirmDelete && deleteFile(confirmDelete)}><Trash2 /> Delete</button>
        </div>
      </Modal>
    </div>
  )
}

function FileRow({ file, editing, onEdit, onPreview, onSave, onDelete }: {
  file: LibraryFile
  editing: boolean
  onEdit: () => void
  onPreview: () => void
  onSave: (p: Partial<LibraryFile> & { confirm?: boolean }) => void
  onDelete: () => void
}) {
  const [unit, setUnit] = useState(file.unit_id)
  const [assignment, setAssignment] = useState(file.assignment)
  const [topic, setTopic] = useState(file.topic)
  const [docType, setDocType] = useState(file.doc_type)

  useEffect(() => {
    setUnit(file.unit_id)
    setAssignment(file.assignment)
    setTopic(file.topic)
    setDocType(file.doc_type)
  }, [file.id, file.unit_id, file.assignment, file.topic, file.doc_type])

  const isPending = file.sort_status === 'pending'
  const isInbox = file.sort_status === 'inbox' || file.unit_id === 'inbox'
  const metaParts = [
    (file.ext || 'file').toUpperCase(),
    formatBytes(file.size),
    formatDateShort(file.created_at),
    file.unit_id === 'exams' ? file.topic : '',
    file.meta?.from_archive_name ? `from ${file.meta.from_archive_name}` : '',
  ].filter(Boolean)

  return (
    <div className={cls('file-row', isPending && 'pending', isInbox && !isPending && 'inbox')}>
      <div className="file-row-main">
        <FileTypeIcon ext={file.ext} />
        <button className="file-row-info" onClick={onPreview}>
          <div className="file-row-name" title={file.name}>{file.name}</div>
          <div className="file-row-sub" title={file.rel_path}>{metaParts.join(' · ')}</div>
        </button>
        <div className="file-row-badges">
          <LocationPill unitId={file.unit_id} pending={isPending} />
          {file.ext === 'zip' && <span className="badge outline">ZIP Archive</span>}
          {file.doc_type === 'Textbook / Reference' && <span className="badge outline">AI Tutor Ready</span>}
          {file.assignment && file.doc_type !== 'Textbook / Reference' && (
            <span className="badge outline" title={file.assignment}>{file.assignment}</span>
          )}
        </div>
        <div className="file-row-actions">
          {isPending && (
            <button className="icon-btn" title="Confirm suggestion" onClick={() => onSave({ unit_id: unit, assignment, topic, doc_type: docType, confirm: true })}>
              <Check style={{ color: 'var(--green)' }} />
            </button>
          )}
          <button className="icon-btn" title="Quick Look" onClick={onPreview}><Eye /></button>
          <button className="icon-btn" title="Edit location & tags" onClick={onEdit}><Pencil /></button>
          <a className="icon-btn" title="Download" href={`/api/library/files/${file.id}/download`} onClick={(e) => e.stopPropagation()}><Download /></a>
          <button className="icon-btn" title="Delete" onClick={onDelete}><Trash2 /></button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {(editing || isPending) && (
          <motion.div
            className="file-sort-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sort-reason">
              <Sparkles />
              <span>
                <strong>{isPending ? 'Suggested: ' : 'Location note: '}</strong>
                {file.sort_reason || 'Review or adjust where this file belongs.'}
                {isPending && <em> · {Math.round((file.confidence || 0) * 100)}% match</em>}
              </span>
            </div>
            <div className="sort-grid">
              <label>
                <span>Location</span>
                <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as any)}>
                  {UNIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label>
                <span>Folder / assignment</span>
                <input className="input" value={assignment} onChange={(e) => setAssignment(e.target.value)} placeholder={unit === 'inbox' ? 'Textbooks & general reference' : 'e.g. Activity 3 · Test plan'} />
              </label>
              <label>
                <span>Topic</span>
                <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={unit === 'inbox' ? 'All units · General IT' : 'e.g. Flowcharts'} />
              </label>
              <label>
                <span>Kind</span>
                <input className="input" value={docType} onChange={(e) => setDocType(e.target.value)} placeholder="PDF document" />
              </label>
            </div>
            <div className="sort-actions">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => onSave({ unit_id: unit, assignment, topic, doc_type: docType, confirm: unit !== 'inbox' })}
              >
                <Check /> {unit === 'inbox' ? 'Save in Inbox (General)' : isPending ? `Confirm into ${unitLabel(unit)}` : 'Save changes'}
              </button>
              {editing && <button className="btn btn-ghost btn-sm" onClick={onEdit}><XCircle /> Close</button>}
              <span className="sort-hint">
                {unit === 'inbox'
                  ? 'General IT & textbooks in Inbox stay searchable by Atlas Tutor across all units.'
                  : 'Confirmed files are indexed and cited by Atlas Tutor.'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ZipEntryRow({ entry, onOpen }: { entry: ArchiveEntry; onOpen: (id: string) => void }) {
  const canOpen = !!entry.file_id
  const folder = entry.rel_path && entry.rel_path.includes('/') ? entry.rel_path.slice(0, entry.rel_path.lastIndexOf('/')) : ''
  const meta = [folder || 'Archive root', (entry.ext || 'file').toUpperCase(), formatBytes(entry.size), entry.note].filter(Boolean).join(' · ')
  const statusPill = entry.status === 'in_library'
    ? <span className="badge green">Indexed</span>
    : entry.status === 'duplicate'
      ? <span className="badge orange">Duplicate</span>
      : <span className="badge outline">{entry.status === 'skipped' ? 'Skipped' : 'Not indexed'}</span>

  const body = (
    <>
      <FileTypeIcon ext={entry.ext} />
      <div className="zip-entry-info">
        <div className="zip-entry-name" title={entry.rel_path || entry.name}>{entry.name}</div>
        <div className="zip-entry-meta" title={meta}>{meta}</div>
      </div>
      <div className="zip-entry-badges">
        {entry.unit_id && <LocationPill unitId={entry.unit_id} pending={entry.sort_status === 'pending'} />}
        {statusPill}
        {canOpen && <ChevronRight size={15} style={{ color: 'var(--text-3)' }} />}
      </div>
    </>
  )

  if (canOpen) {
    return (
      <button type="button" className="zip-entry-row" onClick={() => onOpen(entry.file_id!)}>
        {body}
      </button>
    )
  }
  return <div className="zip-entry-row">{body}</div>
}

function FilePreview({ fileId, hasBack, onBack, onOpenFile, onClose, onSaved, onDelete, onFilterPack }: {
  fileId: string | null
  hasBack: boolean
  onBack: () => void
  onOpenFile: (id: string) => void
  onClose: () => void
  onSaved: () => void
  onDelete: (f: LibraryFile) => void
  onFilterPack: (packId: string) => void
}) {
  const { toast } = useToast()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<LibraryFile | null>(null)
  const [loading, setLoading] = useState(false)
  const [reindexing, setReindexing] = useState(false)
  const [unit, setUnit] = useState('unit4')
  const [assignment, setAssignment] = useState('')
  const [topic, setTopic] = useState('')
  const [docType, setDocType] = useState('')
  const [showText, setShowText] = useState(false)

  useEffect(() => {
    if (!fileId) { setDetail(null); return }
    setLoading(true)
    setShowText(false)
    get(`/library/files/${fileId}`).then((d) => {
      const f = d.file as LibraryFile
      setDetail(f)
      setUnit(f.unit_id)
      setAssignment(f.assignment)
      setTopic(f.topic)
      setDocType(f.doc_type)
    }).catch((e: any) => toast(e.message || 'Could not open file', 'error')).finally(() => setLoading(false))
  }, [fileId, toast])

  const save = async (confirm = false) => {
    if (!detail) return
    try {
      const r = await patch(`/library/files/${detail.id}`, {
        unit_id: unit,
        assignment,
        topic,
        doc_type: docType,
        confirm: confirm && unit !== 'inbox',
      })
      setDetail((prev) => prev ? { ...prev, ...r.file } : r.file)
      toast(unit === 'inbox' ? 'Saved in Inbox (General)' : unit === 'exams' ? 'Saved in Exam papers' : confirm ? 'Confirmed' : 'Saved')
      onSaved()
    } catch (e: any) { toast(e.message || 'Could not save', 'error') }
  }

  const reindex = async () => {
    if (!detail || reindexing) return
    setReindexing(true)
    try {
      const res = await post(`/library/files/${detail.id}/reindex`)
      setDetail((prev) => prev ? { ...prev, text_length: res.text_length, chunk_count: res.chunk_count } : prev)
      toast(`Re-indexed ${plural(res.chunk_count, 'search chunk')}`)
    } catch (e: any) {
      toast(e.message || 'Could not re-index file', 'error')
    } finally {
      setReindexing(false)
    }
  }

  const isArchive = !!detail && (detail.preview_type === 'archive' || (detail.ext || '').toLowerCase() === 'zip')
  const archiveEntries = detail?.archive_files || []
  const archiveSummary = detail?.archive_summary

  return (
    <Modal open={!!fileId} onClose={onClose} className="modal-lg" labelledBy="preview-title">
      <ModalHeader
        id="preview-title"
        title={detail?.name || 'Quick Look'}
        sub={detail ? `${detail.doc_type} · ${formatBytes(detail.size)} · added ${formatWhen(detail.created_at)}` : 'Loading…'}
        onClose={onClose}
      />
      <div className="modal-body preview-body">
        {loading && <div style={{ padding: 28, display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center', color: 'var(--text-3)' }}><Spinner /> <span>Opening preview…</span></div>}
        {!loading && detail && (
          <>
            {hasBack && (
              <button type="button" className="preview-archive-back" onClick={onBack}>
                <ArrowLeft size={14} /> Back to archive
              </button>
            )}

            <div className="preview-meta">
              <LocationPill unitId={detail.unit_id} pending={detail.sort_status === 'pending'} />
              {detail.doc_type === 'Textbook / Reference' && <span className="badge green">Universal · AI Tutor ready</span>}
              {detail.chunk_count ? <span className="badge outline">{plural(detail.chunk_count, 'search chunk')}</span> : null}
              {detail.pack?.name && (
                <button
                  type="button"
                  className="badge outline"
                  style={{ cursor: 'pointer', border: '1px solid var(--border-strong)' }}
                  onClick={() => onFilterPack(detail.pack.id)}
                  title="Filter Library to this archive pack"
                >
                  Pack: {detail.pack.name}
                </button>
              )}
              {detail.parent_archive?.id && !isArchive && (
                <button
                  type="button"
                  className="badge outline"
                  style={{ cursor: 'pointer', border: '1px solid var(--border-strong)' }}
                  onClick={() => onOpenFile(detail.parent_archive!.id!)}
                >
                  <FileArchive size={11} /> Inside {detail.parent_archive.name}
                </button>
              )}
            </div>

            {isArchive ? (
              <div className="zip-explorer">
                <div className="zip-explorer-head">
                  <div className="zip-explorer-title">
                    <FileTypeIcon ext="zip" />
                    <div>
                      <h4>Contents of {detail.name}</h4>
                      <div className="zip-summary-pills">
                        <span className="badge outline">{plural(archiveSummary?.total ?? archiveEntries.length, 'file')} inside</span>
                        {archiveSummary && archiveSummary.in_library > 0 && <span className="badge green">{archiveSummary.in_library} indexed</span>}
                        {archiveSummary && archiveSummary.duplicates > 0 && <span className="badge orange">{archiveSummary.duplicates} duplicate{archiveSummary.duplicates === 1 ? '' : 's'}</span>}
                        {archiveSummary && archiveSummary.skipped > 0 && <span className="badge outline">{archiveSummary.skipped} skipped</span>}
                      </div>
                    </div>
                  </div>
                  {detail.pack_id && (
                    <button className="btn btn-secondary btn-sm" onClick={() => onFilterPack(detail.pack_id!)}>
                      Filter Library to this ZIP <ArrowRight size={13} />
                    </button>
                  )}
                </div>

                {archiveEntries.length > 0 ? (
                  <div className="zip-entries-list">
                    {archiveEntries.map((entry, idx) => (
                      <ZipEntryRow key={`${entry.rel_path}-${idx}`} entry={entry} onOpen={onOpenFile} />
                    ))}
                  </div>
                ) : (
                  <div className="preview-placeholder">
                    <FileArchive size={28} />
                    <p>This archive didn’t list any readable files (it may be empty or corrupted).</p>
                  </div>
                )}
              </div>
            ) : detail.ext === 'pdf' ? (
              <>
                <div className="preview-view-bar">
                  <div className="seg seg-sm">
                    <button className={!showText ? 'active' : ''} onClick={() => setShowText(false)}>Original PDF</button>
                    <button className={showText ? 'active' : ''} onClick={() => setShowText(true)}>Extracted text</button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={reindex} disabled={reindexing} title="Re-extract full text with extended textbook limit">
                      {reindexing ? <Loader2 className="spin" size={13} /> : <RefreshCw size={13} />} Re-index text
                    </button>
                    <a className="btn btn-ghost btn-sm" href={`/api/library/files/${detail.id}/raw`} target="_blank" rel="noreferrer">Open in tab</a>
                  </div>
                </div>
                {showText ? (
                  detail.preview_text ? (
                    <div className="preview-text-wrap">
                      <pre className="preview-text">{detail.preview_text}</pre>
                      {detail.truncated_preview && (
                        <div className="preview-trunc">
                          Showing first 7,000 of {(detail.text_length || 0).toLocaleString()} indexed characters.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="preview-placeholder">
                      <FileText size={28} />
                      <p>No selectable text was found in this PDF (it looks scanned/image-based). Use <strong>Original PDF</strong> to read it.</p>
                    </div>
                  )
                ) : (
                  <PdfViewer
                    url={`/api/library/files/${detail.id}/raw`}
                    fileName={detail.name}
                    downloadUrl={`/api/library/files/${detail.id}/download`}
                  />
                )}
              </>
            ) : detail.preview_type === 'image' ? (
              <div className="preview-image"><img src={`/api/library/files/${detail.id}/raw`} alt={detail.name} /></div>
            ) : detail.preview_type === 'text' && detail.preview_text ? (
              <div className="preview-text-wrap">
                <pre className="preview-text">{detail.preview_text}</pre>
                {detail.truncated_preview && (
                  <div className="preview-trunc">
                    Showing first 7,000 of {(detail.text_length || 0).toLocaleString()} characters. Download for the full file.
                  </div>
                )}
              </div>
            ) : (
              <div className="preview-placeholder">
                <FileTypeIcon ext={detail.ext} />
                <p>No inline preview for this file type. Download it to open on your computer.</p>
                {detail.meta?.note && <p className="card-sub">{detail.meta.note}</p>}
              </div>
            )}

            {detail.meta?.note && !isArchive && detail.preview_type === 'text' && (
              <div className="preview-note">{detail.meta.note}</div>
            )}

            <div className="preview-index-bar">
              <span>
                <strong>AI Tutor status:</strong>{' '}
                {detail.chunk_count
                  ? `Searchable (${plural(detail.chunk_count, 'chunk')} · ${(detail.text_length || 0).toLocaleString()} chars)${detail.unit_id === 'inbox' ? ' across all units' : ''}`
                  : isArchive
                    ? 'Click any indexed file above to view or search its contents.'
                    : 'No extracted text chunks yet.'}
              </span>
              {!isArchive && detail.ext !== 'pdf' && detail.preview_type === 'text' && (
                <button className="finder-text-btn" onClick={reindex} disabled={reindexing}>
                  {reindexing ? 'Re-indexing…' : 'Re-index'}
                </button>
              )}
            </div>

            <div className="preview-fields">
              <div className="sort-grid">
                <label>
                  <span>Location</span>
                  <select className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                    {UNIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label>
                  <span>Folder / assignment</span>
                  <input className="input" value={assignment} onChange={(e) => setAssignment(e.target.value)} />
                </label>
                <label>
                  <span>Topic</span>
                  <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} />
                </label>
                <label>
                  <span>Kind</span>
                  <input className="input" value={docType} onChange={(e) => setDocType(e.target.value)} />
                </label>
              </div>
            </div>
          </>
        )}
      </div>
      {detail && (
        <div className="modal-foot">
          <button className="btn btn-ghost" style={{ color: 'var(--red)', marginRight: 'auto' }} onClick={() => onDelete(detail)}><Trash2 /> Delete</button>
          <a className="btn btn-secondary" href={`/api/library/files/${detail.id}/download`}><Download /> Download</a>
          <button className="btn btn-secondary" onClick={() => { onClose(); navigate(`/tutor?q=${encodeURIComponent(`Summarise ${detail.name}`)}`) }}>
            <MessageCircle /> Ask Tutor
          </button>
          <button className="btn btn-primary" onClick={() => save(detail.sort_status === 'pending' && unit !== 'inbox')}>
            <Check /> {unit === 'inbox' ? 'Save in Inbox' : detail.sort_status === 'pending' ? 'Confirm' : 'Save'}
          </button>
        </div>
      )}
    </Modal>
  )
}
