import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Copy, FileArchive, FileText, Folder, FolderOpen, Loader2, Upload, X } from 'lucide-react'
import { get, post, upload } from '../api'
import { formatBytes, plural } from '../utils'
import { Modal, ModalHeader } from './ui'
import { useToast } from './toast'

interface QueueItem {
  file: File
  relPath: string
  packName: string
  kind: 'upload' | 'folder' | 'zip'
}

interface UploadGroup {
  packName: string
  kind: 'upload' | 'folder' | 'zip'
  items: QueueItem[]
}

function groupItems(items: QueueItem[]): UploadGroup[] {
  const map = new Map<string, UploadGroup>()
  for (const it of items) {
    const key = `${it.kind}::${it.packName}`
    let g = map.get(key)
    if (!g) {
      g = { packName: it.packName, kind: it.kind, items: [] }
      map.set(key, g)
    }
    g.items.push(it)
  }
  return Array.from(map.values())
}

async function traverseEntry(entry: any, prefix: string, out: { file: File; relPath: string }[], rootName: string) {
  if (entry.isFile) {
    await new Promise<void>((resolve) => {
      entry.file((file: File) => {
        let rel = entry.fullPath ? String(entry.fullPath).replace(/^\//, '') : prefix ? `${prefix}/${file.name}` : file.name
        if (!rel.startsWith(rootName + '/') && !rel.includes('/')) rel = `${rootName}/${rel}`
        out.push({ file, relPath: rel })
        resolve()
      }, () => resolve())
    })
  } else if (entry.isDirectory) {
    const reader = entry.createReader()
    const readBatch = (): Promise<any[]> => new Promise((resolve) => reader.readEntries((entries: any[]) => resolve(entries), () => resolve([])))
    let batch: any[]
    do {
      batch = await readBatch()
      for (const child of batch) await traverseEntry(child, prefix, out, rootName)
    } while (batch.length > 0)
  }
}

export default function UploadModal({ open, onClose, onUploaded }: { open: boolean; onClose: () => void; onUploaded?: (summary: any) => void }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [items, setItems] = useState<QueueItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [doneCount, setDoneCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [currentName, setCurrentName] = useState('')
  const [result, setResult] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [inboxPath, setInboxPath] = useState('')
  const [scanning, setScanning] = useState(false)
  const filesRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const zipRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setResult(null)
    setError('')
    setItems([])
    setDoneCount(0)
    setTotalCount(0)
    get('/health').then((h) => setInboxPath(h?.paths?.inbox || '')).catch(() => {})
  }, [open])

  const addFromFiles = (list: FileList | File[], opts: { kind: 'upload' | 'folder' | 'zip'; packName?: string }) => {
    const arr = Array.from(list)
    if (!arr.length) return
    const queued: QueueItem[] = arr.map((file) => {
      const anyF = file as any
      const rel = anyF.webkitRelativePath || file.name
      let packName = opts.packName
      let kind = opts.kind
      if (opts.kind === 'folder' && !packName) {
        packName = rel.includes('/') ? rel.split('/')[0] : 'Folder upload'
      }
      if (opts.kind === 'zip' && !packName) {
        packName = file.name.replace(/\.zip$/i, '')
      }
      if (!packName) {
        packName = arr.length === 1 ? file.name.replace(/\.[^.]+$/, '') : `Upload · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
      }
      return { file, relPath: rel, packName, kind }
    })
    setItems((prev) => [...prev, ...queued])
    setResult(null)
    setError('')
  }

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (busy) return
    const dt = e.dataTransfer
    const entryItems: any[] = []
    for (const item of Array.from(dt.items || [])) {
      const entry = (item as any).webkitGetAsEntry?.()
      if (entry) entryItems.push(entry)
    }
    if (entryItems.length) {
      const out: { file: File; relPath: string }[] = []
      for (const entry of entryItems) {
        if (entry.isDirectory) {
          const rootName = entry.name
          const folderOut: { file: File; relPath: string }[] = []
          await traverseEntry(entry, '', folderOut, rootName)
          out.push(...folderOut)
        } else {
          await traverseEntry(entry, '', out, '')
        }
      }
      if (out.length) {
        const folderRoots = entryItems.filter((e) => e.isDirectory).map((e) => e.name)
        const queued: QueueItem[] = out.map(({ file, relPath }) => {
          const root = folderRoots.find((r) => relPath.startsWith(r + '/'))
          return {
            file,
            relPath: root ? relPath : file.name,
            packName: root || (out.length === 1 ? file.name.replace(/\.[^.]+$/, '') : `Upload · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`),
            kind: root ? 'folder' : 'upload',
          }
        })
        setItems((prev) => [...prev, ...queued])
        setResult(null)
        setError('')
        return
      }
    }
    if (dt.files?.length) addFromFiles(dt.files, { kind: 'upload' })
  }

  const startUpload = useCallback(async () => {
    if (!items.length || busy) return
    const groups = groupItems(items)
    setBusy(true)
    setError('')
    setResult(null)
    setTotalCount(items.length)
    setDoneCount(0)
    const summary = { packs: 0, files_added: 0, pending: 0, duplicates: 0, skipped: 0, notes: [] as string[] }
    try {
      for (const group of groups) {
        const packRes = await post('/library/packs', { name: group.packName, kind: group.kind })
        const packId = packRes.pack.id
        summary.packs += 1
        for (const item of group.items) {
          setCurrentName(item.file.name)
          const fd = new FormData()
          fd.append('file', item.file)
          fd.append('rel_path', item.relPath)
          try {
            const res = await upload(`/library/packs/${packId}/files`, fd)
            summary.files_added += res?.outcome?.added || 0
            summary.duplicates += res?.outcome?.duplicates || 0
            summary.skipped += res?.outcome?.skipped || 0
            if (res?.outcome?.notes) summary.notes.push(...res.outcome.notes)
          } catch (err: any) {
            summary.skipped += 1
            summary.notes.push(`${item.file.name}: ${err?.message || 'upload failed'}`)
          }
          setDoneCount((n) => n + 1)
        }
        try {
          await post(`/library/packs/${packId}/finalize`)
        } catch {}
      }
      setResult(summary)
      toast(`Uploaded ${plural(summary.files_added, 'file')} — review suggestions in Library`)
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
      onUploaded?.(summary)
      setItems([])
    } catch (err: any) {
      setError(err?.message || 'Upload failed')
    } finally {
      setBusy(false)
      setCurrentName('')
    }
  }, [items, busy, toast, onUploaded])

  const scanInbox = async () => {
    setScanning(true)
    setError('')
    try {
      const res = await post('/library/scan-inbox')
      toast(res.files ? `Scanned inbox: ${plural(res.files, 'new file')}` : 'Inbox scanned — no new files found')
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
      setResult({ scanned: true, packs: res.packs, files_added: res.files, duplicates: 0, skipped: res.skipped, notes: res.errors || [] })
    } catch (err: any) {
      setError(err?.message || 'Could not scan inbox')
    } finally {
      setScanning(false)
    }
  }

  const close = () => {
    if (busy) return
    onClose()
  }

  const totalSelected = items.reduce((sum, it) => sum + it.file.size, 0)

  return (
    <Modal open={open} onClose={close} labelledBy="upload-title">
      <ModalHeader
        id="upload-title"
        title="Add to Library"
        sub="Drop anything from your course. Atlas extracts, indexes and suggests where it belongs — you confirm."
        onClose={close}
      />
      <div className="modal-body upload-modal-body">
        {!result && (
          <>
            <div
              className={`dropzone ${dragging ? 'dragging' : ''} ${busy ? 'busy' : ''}`}
              onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <div className="dropzone-icon"><Upload /></div>
              <div className="dropzone-title">{busy ? 'Uploading and extracting…' : 'Drop files or folders here'}</div>
              <div className="dropzone-sub">PDF · DOCX · PPTX · XLSX · RTF · MPP · XML · code · images · ZIP archives (nested ZIPs supported)</div>
              {!busy && (
                <div className="dropzone-actions">
                  <button className="btn btn-primary btn-sm" onClick={() => filesRef.current?.click()}><FileText /> Choose files</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => folderRef.current?.click()}><FolderOpen /> Choose folder</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => zipRef.current?.click()}><FileArchive /> Choose ZIPs</button>
                </div>
              )}
              <input ref={filesRef} type="file" multiple hidden onChange={(e) => { if (e.target.files) addFromFiles(e.target.files, { kind: 'upload' }); e.target.value = '' }} />
              <input
                ref={folderRef} type="file" hidden
                // @ts-expect-error webkitdirectory is non-standard but supported in Chromium/Safari
                webkitdirectory=""
                onChange={(e) => { if (e.target.files) addFromFiles(e.target.files, { kind: 'folder' }); e.target.value = '' }}
              />
              <input ref={zipRef} type="file" accept=".zip,application/zip" multiple hidden onChange={(e) => { if (e.target.files) { Array.from(e.target.files).forEach((f) => addFromFiles([f], { kind: 'zip', packName: f.name.replace(/\.zip$/i, '') })) } e.target.value = '' }} />
            </div>

            {items.length > 0 && (
              <div className="upload-queue">
                <div className="upload-queue-head">
                  <span><strong>{plural(items.length, 'file')}</strong> · {formatBytes(totalSelected)}</span>
                  {!busy && <button className="btn btn-ghost btn-sm" onClick={() => setItems([])}>Clear</button>}
                </div>
                <div className="upload-queue-list">
                  {items.slice(0, 40).map((it, i) => (
                    <div className="upload-queue-item" key={`${it.packName}-${it.relPath}-${i}`}>
                      <FileText />
                      <div className="upload-queue-name">
                        <span>{it.file.name}</span>
                        <small>{it.relPath.includes('/') ? it.relPath : it.packName} · {formatBytes(it.file.size)}</small>
                      </div>
                      {!busy && <button className="icon-btn" onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}><X /></button>}
                    </div>
                  ))}
                  {items.length > 40 && <div className="upload-more">+ {items.length - 40} more files</div>}
                </div>
              </div>
            )}

            {busy && (
              <div className="upload-progress">
                <div className="upload-progress-head">
                  <span><Loader2 className="spin" size={14} /> Uploading {Math.min(doneCount + 1, totalCount)} of {totalCount}</span>
                  <span>{currentName}</span>
                </div>
                <div className="progress"><span style={{ width: `${totalCount ? (doneCount / totalCount) * 100 : 0}%` }} /></div>
                <p className="hint-text">Large ZIPs are extracted and indexed as they arrive — keep this tab open.</p>
              </div>
            )}

            {error && <div className="inline-error"><X size={15} /> {error}</div>}
          </>
        )}

        {result && (
          <div className="upload-result">
            <div className="upload-result-icon"><CheckCircle2 /></div>
            <h3>{result.scanned ? 'Inbox scanned' : 'Upload complete'}</h3>
            <p>
              {result.files_added ? `${plural(result.files_added, 'file')} added and indexed.` : 'No new files were added.'}
              {result.duplicates ? ` ${plural(result.duplicates, 'duplicate')} skipped.` : ''}
              {result.skipped ? ` ${plural(result.skipped, 'item')} skipped.` : ''}
            </p>
            {result.files_added > 0 && <p className="hint-text">Atlas has suggested a Unit, assignment and topic for each pending file. Confirm them in Library.</p>}
            {result.notes?.length > 0 && (
              <div className="upload-notes">
                {result.notes.slice(0, 6).map((n: string, i: number) => <div key={i}>• {n}</div>)}
              </div>
            )}
          </div>
        )}

        <div className="inbox-panel">
          <div className="inbox-panel-icon"><Folder /></div>
          <div className="inbox-panel-body">
            <strong>Bulk upload? Use the inbox folder</strong>
            <p>Drop ZIPs or whole folders straight into <code>{inboxPath || 'atlas/data/materials'}</code>, then let Atlas ingest them. Originals stay untouched.</p>
          </div>
          <div className="inbox-panel-actions">
            <button className="icon-btn" title="Copy inbox path" onClick={() => { navigator.clipboard?.writeText(inboxPath); toast('Inbox path copied') }}><Copy /></button>
            <button className="btn btn-secondary btn-sm" onClick={scanInbox} disabled={scanning || busy}>{scanning ? <Loader2 className="spin" /> : <FolderOpen />} Scan inbox</button>
          </div>
        </div>
      </div>
      <div className="modal-foot">
        {result ? (
          <>
            <button className="btn btn-ghost" onClick={() => { setResult(null); setItems([]) }}>Upload more</button>
            <button className="btn btn-primary" onClick={() => { close(); navigate('/library') }}>Review in Library</button>
          </>
        ) : (
          <>
            <span className="modal-foot-note">Up to 5 GB total · original files stay untouched</span>
            <button className="btn btn-ghost" onClick={close} disabled={busy}>Cancel</button>
            <button className="btn btn-primary" onClick={startUpload} disabled={!items.length || busy}>
              {busy ? <Loader2 className="spin" /> : <Upload />} {busy ? 'Uploading…' : `Upload ${items.length ? plural(items.length, 'file') : ''}`}
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
