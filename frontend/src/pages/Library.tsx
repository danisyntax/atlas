import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight, Check, CheckCheck, ChevronDown, ChevronRight, ClipboardCheck, Code2, Download, File,
  FileArchive, FileCode2, FileImage, FileSpreadsheet, FileText, Folder, FolderOpen, HardDrive, Layers,
  Loader2, List, Pencil, Plus, RefreshCw, Search, Sparkles, Trash2, Upload, X, XCircle, MessageCircle, Eye,
} from 'lucide-react'
import { del, get, patch, post } from '../api'
import { useToast } from '../components/toast'
import PdfViewer from '../components/PdfViewer'
import { ErrorState, Modal, ModalHeader, Spinner } from '../components/ui'
import { cls, fileIconKind, formatBytes, formatDateShort, formatWhen, plural, unitLabel } from '../utils'
import type { LibraryFile, SourcePack } from '../types'

const UNIT_OPTIONS = [
  { value: 'unit4', label: 'Unit 4' },
  { value: 'unit3', label: 'Unit 3' },
  { value: 'inbox', label: 'Inbox (leave unsorted)' },
]

function FileTypeIcon({ ext }: { ext: string }) {
  const kind = fileIconKind(ext)
  const map: Record<string, { icon: React.ComponentType<any>; cls: string }> = {
    pdf: { icon: FileText, cls: 'red' }, doc: { icon: FileText, cls: 'blue' }, slides: { icon: Layers, cls: 'orange' },
    sheet: { icon: FileSpreadsheet, cls: 'green' }, archive: { icon: FileArchive, cls: 'purple' }, image: { icon: FileImage, cls: 'blue' },
    code: { icon: FileCode2, cls: 'blue' }, project: { icon: ClipboardCheck, cls: 'orange' }, file: { icon: File, cls: 'gray' },
  }
  const item = map[kind] || map.file
  const Icon = item.icon
  return <div className={cls('file-type-icon', item.cls)}><Icon /></div>
}

export default function Library() {
  const { openUpload } = useOutletContext<{ openUpload: () => void }>()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialFilter = searchParams.get('filter') || 'all'
  const [filter, setFilter] = useState<string>(initialFilter)
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [packFilter, setPackFilter] = useState<string>('')
  const [overview, setOverview] = useState<any | null>(null)
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(searchParams.get('file'))
  const [confirmingAll, setConfirmingAll] = useState(false)
  const [view, setView] = useState<'folders' | 'flat'>('folders')

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q.trim()), 220)
    return () => window.clearTimeout(t)
  }, [q])

  const loadOverview = useCallback(() => get('/library/overview').then(setOverview).catch((e) => setError(e.message)), [])

  const loadFiles = useCallback(() => {
    setLoading(true)
    const params = new URLSearchParams()
    if (filter === 'pending') params.set('status', 'pending')
    else if (filter === 'confirmed') params.set('status', 'confirmed')
    else if (filter === 'unit4' || filter === 'unit3' || filter === 'inbox') params.set('unit', filter)
    if (packFilter) params.set('pack_id', packFilter)
    if (debouncedQ) params.set('q', debouncedQ)
    get(`/library/files?${params.toString()}`)
      .then((d) => { setFiles(d.files || []); setError('') })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [filter, packFilter, debouncedQ])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  useEffect(() => {
    const reload = () => { loadOverview(); loadFiles() }
    window.addEventListener('atlas:library-updated', reload)
    return () => window.removeEventListener('atlas:library-updated', reload)
  }, [loadOverview, loadFiles])

  // keep filter in the URL so Dashboard deep links work
  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    if (filter === 'all') next.delete('filter')
    else next.set('filter', filter)
    if (previewId) next.set('file', previewId)
    else next.delete('file')
    setSearchParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, previewId])

  const scanInbox = async () => {
    setScanning(true)
    try {
      const r = await post('/library/scan-inbox')
      toast(r.files ? `Inbox scanned: ${plural(r.files, 'new file')}` : 'Inbox scanned — nothing new')
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) {
      toast(e.message || 'Could not scan inbox', 'error')
    } finally {
      setScanning(false)
    }
  }

  const confirmAll = async () => {
    setConfirmingAll(true)
    try {
      const r = await post('/library/confirm', {})
      toast(`Confirmed ${plural(r.confirmed, 'file')} into Units 3 & 4`)
      loadOverview(); loadFiles()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) {
      toast(e.message || 'Could not confirm files', 'error')
    } finally {
      setConfirmingAll(false)
    }
  }

  const canGroup = !['pending', 'inbox'].includes(filter)
  const groupedFiles = useMemo(() => {
    if (!canGroup || view !== 'folders') return null
    const unitOrder: Record<string, number> = { unit4: 0, unit3: 1, inbox: 2 }
    const sorted = [...files].sort((a, b) => {
      const ua = unitOrder[a.unit_id] ?? 3, ub = unitOrder[b.unit_id] ?? 3
      if (ua !== ub) return ua - ub
      const aa = a.assignment || 'Unsorted', ab = b.assignment || 'Unsorted'
      if (aa !== ab) return aa.localeCompare(ab)
      return a.name.localeCompare(b.name)
    })
    const groups: { key: string; unit_id: string; assignment: string; files: LibraryFile[] }[] = []
    for (const f of sorted) {
      const key = `${f.unit_id}::${f.assignment || 'Unsorted'}`
      let g = groups.find((x) => x.key === key)
      if (!g) { g = { key, unit_id: f.unit_id, assignment: f.assignment || 'Unsorted', files: [] }; groups.push(g) }
      g.files.push(f)
    }
    return groups
  }, [files, canGroup, view])

  const counts = overview?.unit_counts || {}
  const pendingCount = overview?.storage?.pending_sort ?? 0
  const inboxCount = counts?.inbox?.count ?? 0
  const storage = overview?.storage
  const packs: SourcePack[] = overview?.packs || []

  const tabs = [
    { key: 'all', label: 'All files' },
    { key: 'pending', label: 'Needs confirmation', count: pendingCount, highlight: true },
    { key: 'unit4', label: 'Unit 4', count: counts?.unit4?.count || 0 },
    { key: 'unit3', label: 'Unit 3', count: counts?.unit3?.count || 0 },
    { key: 'inbox', label: 'Inbox', count: inboxCount },
  ]

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Library</h1>
          <p className="page-sub">Every file, ZIP and lesson pack you add is extracted, indexed and suggested into Unit 3 or Unit 4. You stay in control of the sort.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={scanInbox} disabled={scanning}>{scanning ? <Loader2 className="spin" /> : <RefreshCw />} Scan inbox</button>
          <button className="btn btn-primary" onClick={openUpload}><Upload /> Upload files</button>
        </div>
      </div>

      {storage && (
        <div className="library-storage card">
          <div className="library-storage-main">
            <div className="stat-icon blue"><HardDrive /></div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div className="library-storage-row">
                <strong>{storage.file_count} files indexed</strong>
                <span>{formatBytes(storage.library_bytes)} of {formatBytes(storage.limit_bytes)} material limit</span>
              </div>
              <div className="progress"><span style={{ width: `${Math.min(100, (storage.library_bytes / storage.limit_bytes) * 100)}%` }} /></div>
            </div>
          </div>
          <div className="library-inbox-hint">
            <Folder size={15} />
            <span>Bulk drop folder: <code>{overview.inbox_path}</code></span>
          </div>
        </div>
      )}

      {pendingCount > 0 && (
        <motion.div className="confirm-banner" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <div className="confirm-banner-icon"><Sparkles /></div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <strong>{plural(pendingCount, 'file')} waiting for your confirmation</strong>
            <p>Atlas suggested a unit, assignment and topic for each new file. Confirm the suggestions or tweak them below.</p>
          </div>
          <div className="confirm-banner-actions">
            <button className="btn btn-secondary btn-sm" onClick={() => setFilter('pending')}>Review one by one</button>
            <button className="btn btn-primary btn-sm" onClick={confirmAll} disabled={confirmingAll}>{confirmingAll ? <Loader2 className="spin" /> : <CheckCheck />} Confirm all</button>
          </div>
        </motion.div>
      )}

      <div className="library-toolbar">
        <div className="seg library-tabs">
          {tabs.map((t) => (
            <button key={t.key} className={cls(filter === t.key && 'active')} onClick={() => setFilter(t.key)}>
              {t.label}
              {t.count !== undefined && <span className={cls('seg-count', t.highlight && t.count > 0 && 'hot')}>{t.count}</span>}
            </button>
          ))}
        </div>
        <div className="library-toolbar-right">
          <div className="library-search">
            <Search />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names, topics, content…" />
            {q && <button className="icon-btn" onClick={() => setQ('')}><X /></button>}
          </div>
          {canGroup && (
            <div className="seg seg-sm" title="Folder view groups files by Unit → Assignment">
              <button className={cls(view === 'folders' && 'active')} onClick={() => setView('folders')}><FolderOpen /> Folders</button>
              <button className={cls(view === 'flat' && 'active')} onClick={() => setView('flat')}><List /> Flat</button>
            </div>
          )}
        </div>
      </div>

      {(packs.length > 0 || packFilter) && (
        <div className="pack-strip">
          <button className={cls('pack-chip', !packFilter && 'active')} onClick={() => setPackFilter('')}><Layers /> All packs</button>
          {packs.map((p) => (
            <button key={p.id} className={cls('pack-chip', packFilter === p.id && 'active')} onClick={() => setPackFilter(packFilter === p.id ? '' : p.id)} title={p.note}>
              {p.kind === 'seed' ? <Sparkles /> : p.kind === 'folder' ? <FolderOpen /> : <FileArchive />}
              <span className="pack-chip-name">{p.name}</span>
              <span className="pack-chip-count">{p.file_count}</span>
            </button>
          ))}
        </div>
      )}

      {error && <div className="card"><ErrorState message={error} onRetry={() => { loadOverview(); loadFiles() }} /></div>}

      {!error && (
        <div className="file-list card">
          {loading && (
            <div className="file-list-loading">
              {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 68, margin: '10px 14px', borderRadius: 14 }} />)}
            </div>
          )}
          {!loading && files.length === 0 && (
            <div className="empty-state">
              <div className="empty-icon">{filter === 'pending' ? <CheckCheck /> : <FolderOpen />}</div>
              <h3>{filter === 'pending' ? 'You’re all sorted' : debouncedQ ? 'No matching files' : 'Nothing here yet'}</h3>
              <p>{filter === 'pending' ? 'Every new file has been confirmed into Unit 3 or Unit 4.' : debouncedQ ? 'Try a different search or clear the filters.' : 'Upload files, folders or ZIPs — or drop them into the inbox folder and scan.'}</p>
              {!debouncedQ && filter !== 'pending' && <button className="btn btn-primary btn-sm" onClick={openUpload}><Upload /> Upload files</button>}
            </div>
          )}
          <AnimatePresence initial={false}>
            {!loading && groupedFiles && groupedFiles.map((g) => (
              <div key={g.key} className="folder-group">
                <div className="folder-group-head">
                  <FolderOpen size={15} />
                  <span className={cls('badge', g.unit_id === 'inbox' ? 'inbox' : g.unit_id)}>{unitLabel(g.unit_id)}</span>
                  <span className="folder-sep">/</span>
                  <strong>{g.assignment}</strong>
                  <span className="folder-count">{g.files.length}</span>
                </div>
                {g.files.map((f) => (
                  <FileRow
                    key={f.id}
                    file={f}
                    onOpen={() => setPreviewId(f.id)}
                    onChanged={() => { loadFiles(); loadOverview() }}
                  />
                ))}
              </div>
            ))}
            {!loading && !groupedFiles && files.map((f) => (
              <FileRow
                key={f.id}
                file={f}
                onOpen={() => setPreviewId(f.id)}
                onChanged={() => { loadFiles(); loadOverview() }}
              />
            ))}
          </AnimatePresence>
          {!loading && files.length > 0 && (
            <div className="file-list-foot">{plural(files.length, 'file')} shown{packFilter ? ' in this source pack' : ''}</div>
          )}
        </div>
      )}

      {previewId && (
        <FilePreview
          fileId={previewId}
          onClose={() => setPreviewId(null)}
          onChanged={() => { loadFiles(); loadOverview() }}
          onAsk={(f) => { setPreviewId(null); navigate(`/tutor?q=${encodeURIComponent(`Explain how this relates to Units 3 & 4: ${f.name}`)}`) }}
        />
      )}
    </div>
  )
}

function FileRow({ file, onOpen, onChanged }: { file: LibraryFile; onOpen: () => void; onChanged: () => void }) {
  const { toast } = useToast()
  const needsSort = file.sort_status !== 'confirmed'
  const [editing, setEditing] = useState(needsSort)
  const [draft, setDraft] = useState({ unit_id: file.unit_id, assignment: file.assignment, topic: file.topic, doc_type: file.doc_type })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDraft({ unit_id: file.unit_id, assignment: file.assignment, topic: file.topic, doc_type: file.doc_type })
    setEditing(file.sort_status !== 'confirmed')
  }, [file.unit_id, file.assignment, file.topic, file.doc_type, file.sort_status])

  const save = async (confirm: boolean) => {
    setSaving(true)
    try {
      await patch(`/library/files/${file.id}`, { ...draft, confirm })
      toast(confirm ? `Confirmed into ${unitLabel(draft.unit_id)}` : 'File details saved')
      setEditing(false)
      onChanged()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) {
      toast(e.message || 'Could not save', 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Remove “${file.name}” from the library?`)) return
    try {
      await del(`/library/files/${file.id}`)
      toast('File removed from library')
      onChanged()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) {
      toast(e.message || 'Could not delete', 'error')
    }
  }

  const isPending = file.sort_status === 'pending'

  return (
    <motion.div className={cls('file-row', isPending && 'pending', file.sort_status === 'inbox' && 'inbox')} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}>
      <div className="file-row-main">
        <FileTypeIcon ext={file.ext} />
        <button className="file-row-info" onClick={onOpen}>
          <div className="file-row-name">{file.name}</div>
          <div className="file-row-sub">
            {file.rel_path && file.rel_path.includes('/') ? file.rel_path.split('/').slice(0, -1).join('/') + ' · ' : ''}
            {formatBytes(file.size)} · {formatDateShort(file.created_at)}
            {file.source_kind === 'seed' && ' · preloaded'}
          </div>
        </button>
        <div className="file-row-badges">
          <span className={cls('badge', file.unit_id === 'inbox' ? 'inbox' : file.unit_id)}>{unitLabel(file.unit_id)}</span>
          {!editing && file.assignment && <span className="badge outline">{file.assignment}</span>}
          {isPending && <span className="badge orange"><Sparkles /> Needs confirm</span>}
          {file.sort_status === 'confirmed' && <span className="badge green"><Check size={12} /> Sorted</span>}
          {file.sort_status === 'inbox' && <span className="badge inbox">Inbox</span>}
        </div>
        <div className="file-row-actions">
          {!editing && <button className="icon-btn" title="Preview" onClick={onOpen}><Eye /></button>}
          {!editing && <button className="icon-btn" title="Edit sorting" onClick={() => setEditing(true)}><Pencil /></button>}
          <a className="icon-btn" title="Download" href={`/api/library/files/${file.id}/download`} onClick={(e) => e.stopPropagation()}><Download /></a>
          <button className="icon-btn danger" title="Delete" onClick={remove}><Trash2 /></button>
        </div>
      </div>

      {editing && (
        <div className="file-sort-panel">
          <div className="sort-reason">
            <Sparkles size={14} />
            <span><strong>{file.sort_reason?.startsWith('Atlas AI') ? 'Atlas AI suggests' : 'Atlas suggests'}</strong> · {file.sort_reason?.replace(/^Atlas AI:\s*/, '')} <em>{Math.round((file.confidence || 0) * 100)}% confidence</em></span>
          </div>
          <div className="sort-grid">
            <label>
              <span>Unit</span>
              <select className="select select-sm" value={draft.unit_id} onChange={(e) => setDraft({ ...draft, unit_id: e.target.value as any })}>
                {UNIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label>
              <span>Assignment</span>
              <input className="input input-sm" value={draft.assignment} onChange={(e) => setDraft({ ...draft, assignment: e.target.value })} placeholder="e.g. Activity 3 · Test plan" />
            </label>
            <label>
              <span>Topic</span>
              <input className="input input-sm" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} placeholder="e.g. Test plans" />
            </label>
            <label>
              <span>Document type</span>
              <input className="input input-sm" value={draft.doc_type} onChange={(e) => setDraft({ ...draft, doc_type: e.target.value })} placeholder="e.g. PDF document" />
            </label>
          </div>
          <div className="sort-actions">
            <button className="btn btn-ghost btn-sm" onClick={onOpen}><Eye /> Preview</button>
            <div style={{ flex: 1 }} />
            {file.sort_status === 'confirmed' && <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>}
            {file.sort_status === 'confirmed' && <button className="btn btn-secondary btn-sm" onClick={() => save(false)} disabled={saving}>{saving ? <Loader2 className="spin" /> : <Check />} Save</button>}
            {file.sort_status !== 'confirmed' && (
              <button className="btn btn-primary btn-sm" onClick={() => save(true)} disabled={saving || draft.unit_id === 'inbox'}>
                {saving ? <Loader2 className="spin" /> : <Check />} {draft.unit_id === 'inbox' ? 'Choose a unit to confirm' : `Confirm into ${unitLabel(draft.unit_id)}`}
              </button>
            )}
          </div>
        </div>
      )}
    </motion.div>
  )
}

function FilePreview({ fileId, onClose, onChanged, onAsk }: { fileId: string; onClose: () => void; onChanged: () => void; onAsk: (f: LibraryFile) => void }) {
  const { toast } = useToast()
  const [file, setFile] = useState<LibraryFile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState({ unit_id: 'inbox', assignment: '', topic: '', doc_type: '' })
  const [saving, setSaving] = useState(false)
  const [viewerTab, setViewerTab] = useState<'viewer' | 'text'>('text')

  useEffect(() => {
    setLoading(true)
    get(`/library/files/${fileId}`)
      .then((d) => {
        setFile(d.file)
        setDraft({ unit_id: d.file.unit_id, assignment: d.file.assignment, topic: d.file.topic, doc_type: d.file.doc_type })
        setViewerTab(d.file.ext === 'pdf' ? 'viewer' : 'text')
        setError('')
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [fileId])

  const save = async (confirm: boolean) => {
    if (!file) return
    setSaving(true)
    try {
      const d = await patch(`/library/files/${file.id}`, { ...draft, confirm })
      setFile((prev) => prev ? { ...prev, ...d.file, preview_text: prev.preview_text, text_length: prev.text_length, chunk_count: prev.chunk_count, meta: prev.meta, pack: prev.pack } : prev)
      toast(confirm ? 'Confirmed and saved' : 'Changes saved')
      onChanged()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) {
      toast(e.message || 'Could not save', 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!file || !window.confirm(`Remove “${file.name}” from the library?`)) return
    try {
      await del(`/library/files/${file.id}`)
      toast('File removed')
      onChanged()
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
      onClose()
    } catch (e: any) {
      toast(e.message || 'Could not delete', 'error')
    }
  }

  const isPdf = file?.ext === 'pdf'
  const rawUrl = file ? `/api/library/files/${file.id}/raw` : ''
  const downloadUrl = file ? `/api/library/files/${file.id}/download` : undefined

  return (
    <Modal open onClose={onClose} className={cls('wide', isPdf && 'pdf-modal')} labelledBy="file-preview-title">
      <ModalHeader id="file-preview-title" title={file?.name || 'File preview'} sub={file ? `${file.doc_type} · ${formatBytes(file.size)} · ${plural(file.chunk_count || 0, 'indexed chunk')}` : 'Loading…'} onClose={onClose} />
      <div className="modal-body file-preview-body">
        {loading && <div className="empty-state"><Spinner size={22} /><p>Opening file…</p></div>}
        {error && <ErrorState message={error} />}
        {file && !loading && (
          <div className="file-preview-grid">
            <div className="file-preview-main">
              {isPdf && (
                <div className="preview-view-tabs">
                  <div className="seg seg-sm">
                    <button className={cls(viewerTab === 'viewer' && 'active')} onClick={() => setViewerTab('viewer')}><Eye /> PDF viewer</button>
                    <button className={cls(viewerTab === 'text' && 'active')} onClick={() => setViewerTab('text')}><FileText /> Extracted text</button>
                  </div>
                  {file.meta?.pages && <span className="card-sub">{file.meta.pages} page{file.meta.pages === 1 ? '' : 's'} · rendered locally with PDF.js</span>}
                </div>
              )}
              {isPdf && viewerTab === 'viewer' ? (
                <PdfViewer url={rawUrl} fileName={file.name} downloadUrl={downloadUrl} />
              ) : file.preview_type === 'image' ? (
                <div className="file-image-wrap"><img src={rawUrl} alt={file.name} /></div>
              ) : file.preview_type === 'archive' ? (
                <div className="file-archive-info">
                  <div className="file-type-icon purple" style={{ width: 54, height: 54 }}><FileArchive /></div>
                  <h3>ZIP archive — extracted into the library</h3>
                  <p>Atlas unpacked this archive recursively and indexed each supported file inside it. Use the pack filter in Library to see everything from this archive.</p>
                  {file.pack && <div className="archive-stats"><span><strong>{file.pack.file_count}</strong> files</span><span><strong>{file.pack.duplicate_count}</strong> duplicates skipped</span><span><strong>{file.pack.skipped_count}</strong> skipped</span></div>}
                </div>
              ) : file.preview_text ? (
                <>
                  <div className="preview-text">{file.preview_text}</div>
                  {file.truncated_preview && <div className="preview-truncated">Preview shows the first 7,000 characters of {file.text_length?.toLocaleString()} indexed characters. Download for the full document.</div>}
                </>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon"><FileText /></div>
                  <h3>No text preview available</h3>
                  <p>{file.meta?.note || file.meta?.parse_error || (file.meta?.scanned ? 'This PDF looks scanned or image-only, so no text could be extracted. It is still stored and downloadable.' : 'This file format is stored for download and sorted by name/layout.')}</p>
                  <a className="btn btn-secondary btn-sm" href={downloadUrl}><Download /> Download original</a>
                </div>
              )}
            </div>
            <aside className="file-preview-side">
              <div className="preview-meta-block">
                <div className="eyebrow">Atlas suggestion</div>
                <div className="sort-reason" style={{ marginTop: 8 }}>
                  <Sparkles size={14} />
                  <span>{file.sort_reason?.replace(/^Atlas AI:\s*/, '')} <em>{Math.round((file.confidence || 0) * 100)}%</em></span>
                </div>
                <div className="preview-fields">
                  <label><span>Unit</span>
                    <select className="select select-sm" value={draft.unit_id} onChange={(e) => setDraft({ ...draft, unit_id: e.target.value as any })}>
                      {UNIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                  <label><span>Assignment</span><input className="input input-sm" value={draft.assignment} onChange={(e) => setDraft({ ...draft, assignment: e.target.value })} /></label>
                  <label><span>Topic</span><input className="input input-sm" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} /></label>
                  <label><span>Document type</span><input className="input input-sm" value={draft.doc_type} onChange={(e) => setDraft({ ...draft, doc_type: e.target.value })} /></label>
                </div>
                <div className="preview-sort-actions">
                  {file.sort_status !== 'confirmed' ? (
                    <button className="btn btn-primary btn-sm btn-block" onClick={() => save(true)} disabled={saving || draft.unit_id === 'inbox'}>{saving ? <Loader2 className="spin" /> : <Check />} Confirm suggestion</button>
                  ) : (
                    <button className="btn btn-secondary btn-sm btn-block" onClick={() => save(false)} disabled={saving}>{saving ? <Loader2 className="spin" /> : <Check />} Save changes</button>
                  )}
                  <button className="btn btn-secondary btn-sm btn-block" onClick={() => onAsk(file)}><MessageCircle /> Ask Tutor about this file</button>
                </div>
              </div>
              <div className="preview-meta-block">
                <div className="eyebrow">Details</div>
                <dl className="meta-list">
                  <div><dt>Pack</dt><dd>{file.pack?.name || '—'}</dd></div>
                  <div><dt>Path</dt><dd title={file.rel_path}>{file.rel_path}</dd></div>
                  <div><dt>Status</dt><dd>{file.sort_status === 'confirmed' ? 'Sorted & confirmed' : file.sort_status === 'pending' ? 'Waiting for confirmation' : 'In inbox'}</dd></div>
                  {file.meta?.pages && <div><dt>Pages</dt><dd>{file.meta.pages}</dd></div>}
                  {file.meta?.slides && <div><dt>Slides</dt><dd>{file.meta.slides}</dd></div>}
                  {file.meta?.tasks !== undefined && <div><dt>Project tasks</dt><dd>{file.meta.tasks} tasks · {file.meta.resources || 0} resources</dd></div>}
                  {file.meta?.format && <div><dt>Format</dt><dd>{file.meta.format}</dd></div>}
                  <div><dt>Indexed</dt><dd>{file.chunk_count || 0} chunks for Tutor & search</dd></div>
                </dl>
              </div>
              <div className="preview-danger">
                <a className="btn btn-secondary btn-sm" href={`/api/library/files/${file.id}/download`}><Download /> Download</a>
                <button className="btn btn-danger btn-sm" onClick={remove}><Trash2 /> Remove</button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </Modal>
  )
}
