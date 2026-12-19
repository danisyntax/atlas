import React, { useEffect, useState } from 'react'
import { Download, ExternalLink, FileQuestion, FileText } from 'lucide-react'
import { get } from '../api'
import PdfViewer from './PdfViewer'
import { Modal, ModalHeader, Spinner } from './ui'
import { cls, formatBytes, unitLabel } from '../utils'

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']

export function paperUrls(file: any) {
  return {
    rawUrl: `/api/library/files/${file.id}/raw`,
    downloadUrl: `/api/library/files/${file.id}/download`,
  }
}

/** Inline paper reader used on the review detail "Your paper" tab. */
export function PaperPanel({ file }: { file: any }) {
  const ext = (file.ext || '').toLowerCase()
  const isPdf = ext === 'pdf'
  const isImage = IMAGE_EXTS.includes(ext)
  const [detail, setDetail] = useState<any | null>(null)
  const [loading, setLoading] = useState(!isPdf && !isImage)

  useEffect(() => {
    if (isPdf || isImage) { setLoading(false); return }
    setLoading(true)
    get(`/library/files/${file.id}`).then((d) => setDetail(d.file)).catch(() => setDetail(null)).finally(() => setLoading(false))
  }, [file.id, isPdf, isImage])

  return (
    <div className="paper-panel">
      {isPdf ? (
        <PdfViewer url={`/api/library/files/${file.id}/raw`} fileName={file.name} downloadUrl={`/api/library/files/${file.id}/download`} />
      ) : isImage ? (
        <div className="file-image-wrap"><img src={`/api/library/files/${file.id}/raw`} alt={file.name} /></div>
      ) : loading ? (
        <div className="empty-state"><Spinner size={22} /><p>Opening file…</p></div>
      ) : detail?.preview_text ? (
        <div className="preview-text" style={{ maxHeight: '66vh' }}>{detail.preview_text}</div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon"><FileQuestion /></div>
          <h3>No in-app preview for this file</h3>
          <p>{ext === 'zip' ? 'This is a ZIP archive — its extracted files are in Library. Download the original if you need the archive itself.' : 'This format is stored for download only. You can still record mistakes from it in the Mistakes tab.'}</p>
          <a className="btn btn-secondary btn-sm" href={`/api/library/files/${file.id}/download`}><Download /> Download original</a>
        </div>
      )}
      {!isPdf && (
        <div className="paper-panel-foot">
          <a className="btn btn-secondary btn-sm" href={`/api/library/files/${file.id}/download`}><Download /> Download original</a>
          <a className="btn btn-ghost btn-sm" href={`/api/library/files/${file.id}/raw`} target="_blank" rel="noreferrer"><ExternalLink /> Open in new tab</a>
        </div>
      )}
    </div>
  )
}

/** Modal viewer for past papers, scripts and examiner reports on the review home grid. */
export default function PaperViewer({ file, onClose }: { file: any; onClose: () => void }) {
  const ext = (file.ext || '').toLowerCase()
  const isPdf = ext === 'pdf'
  const isImage = IMAGE_EXTS.includes(ext)
  const [detail, setDetail] = useState<any | null>(null)
  const [loading, setLoading] = useState(!isPdf && !isImage)

  useEffect(() => {
    if (isPdf || isImage) { setLoading(false); return }
    setLoading(true)
    get(`/library/files/${file.id}`).then((d) => setDetail(d.file)).catch(() => setDetail(null)).finally(() => setLoading(false))
  }, [file.id, isPdf, isImage])

  return (
    <Modal open onClose={onClose} className={cls('wide', isPdf && 'pdf-modal')} labelledBy="paper-viewer-title">
      <ModalHeader id="paper-viewer-title" title={file.name} sub={`${unitLabel(file.unit_id)} · ${file.doc_type || file.assignment || 'Document'} · ${formatBytes(file.size)}`} onClose={onClose} />
      <div className="modal-body paper-viewer-body">
        {isPdf ? (
          <PdfViewer url={`/api/library/files/${file.id}/raw`} fileName={file.name} downloadUrl={`/api/library/files/${file.id}/download`} />
        ) : isImage ? (
          <div className="file-image-wrap"><img src={`/api/library/files/${file.id}/raw`} alt={file.name} /></div>
        ) : loading ? (
          <div className="empty-state"><Spinner size={22} /><p>Opening file…</p></div>
        ) : detail?.preview_text ? (
          <div className="preview-text" style={{ maxHeight: '64vh' }}>{detail.preview_text}</div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon"><FileQuestion /></div>
            <h3>No in-app preview for this file</h3>
            <p>{file.ext === 'zip' ? 'This is a ZIP archive — its extracted files are in Library. Download the original if you need the archive itself.' : 'This format is stored for download. Download the original to read it.'}</p>
            <a className="btn btn-secondary btn-sm" href={`/api/library/files/${file.id}/download`}><Download /> Download original</a>
          </div>
        )}
      </div>
      <div className="modal-foot">
        <a className="btn btn-secondary btn-sm" href={`/api/library/files/${file.id}/download`}><Download /> Download original</a>
        <a className="btn btn-ghost btn-sm" href={`/api/library/files/${file.id}/raw`} target="_blank" rel="noreferrer"><ExternalLink /> Open in new tab</a>
        <button className="btn btn-primary btn-sm" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
