import React, { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowRight, CheckCircle2, FileCheck2, FileText, FileUp, FolderOpen, Image as ImageIcon, Plus, Target, Upload, Workflow,
} from 'lucide-react'
import { get } from '../api'
import PdfThumb from '../components/PdfThumb'
import PaperViewer from '../components/PaperViewer'
import UploadReviewModal from '../components/UploadReviewModal'
import { ErrorState, Spinner } from '../components/ui'
import { cls, formatBytes, unitLabel } from '../utils'

const UNITS = [
  { id: 'unit4', code: 'Unit 4 · 31771H', name: 'Software Design and Development Project' },
  { id: 'unit3', code: 'Unit 3 · 31770H', name: 'Planning & Management of Computing Projects' },
]

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']

export default function ReviewHome() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadUnit, setUploadUnit] = useState<'unit4' | 'unit3'>('unit4')
  const [viewerFile, setViewerFile] = useState<any | null>(null)

  const load = useCallback(() => {
    setError('')
    get('/review').then(setData).catch((e) => setError(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  // Legacy /review?review=rev-… links go straight to the review detail page.
  const legacy = searchParams.get('review')
  if (legacy) return <Navigate to={`/review/${legacy}`} replace />

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Opening your reviews…</p></div></div></div>

  const reviews: any[] = data.reviews || []
  const papers: any[] = data.papers || []
  const paperGroups = Array.from(new Set<string>(papers.map((p: any) => String(p.group))))

  const openUpload = (unit: 'unit4' | 'unit3') => { setUploadUnit(unit); setUploadOpen(true) }

  return (
    <div className="page wide review-home">
      <div className="page-header">
        <div>
          <h1 className="page-title">Post-exam review</h1>
          <p className="page-sub">Pick a question or paper to go through what cost you marks — and fix it. Upload any past paper or marked script and it opens right here.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={() => openUpload('unit4')}><Upload /> Upload paper or script</button>
        </div>
      </div>

      {UNITS.map((unit) => {
        const unitReviews = reviews.filter((r: any) => r.unit_id === unit.id)
        return (
          <section className="review-unit-section" key={unit.id}>
            <div className="review-unit-head">
              <span className={cls('dot', unit.id === 'unit3' ? 'unit3' : 'unit4')} />
              <div>
                <div className="eyebrow">{unit.code}</div>
                <h2>{unit.name}</h2>
              </div>
            </div>
            <div className="review-tile-grid">
              {unitReviews.map((r: any, i: number) => {
                const ext = (r.file?.ext || '').toLowerCase()
                const isPdf = ext === 'pdf'
                const isImage = IMAGE_EXTS.includes(ext)
                const pct = r.stats.total ? Math.round((r.stats.fixed / r.stats.total) * 100) : 0
                return (
                  <motion.button
                    key={r.id}
                    className="card review-tile"
                    onClick={() => navigate(`/review/${r.id}`)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.04, 0.2), duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="review-tile-media">
                      {r.file && isPdf ? (
                        <PdfThumb url={`/api/library/files/${r.file.id}/raw`} />
                      ) : r.file && isImage ? (
                        <img src={`/api/library/files/${r.file.id}/raw`} alt="" loading="lazy" />
                      ) : (
                        <div className="review-tile-fallback"><FileText /></div>
                      )}
                      <span className={cls('badge', r.kind === 'upload' ? 'purple' : 'outline', 'review-tile-kind')}>
                        {r.kind === 'upload' ? <><FileUp size={11} /> Uploaded</> : <><FileCheck2 size={11} /> From your marks</>}
                      </span>
                      {r.editor && <span className="badge outline review-tile-kind right"><Workflow size={11} /> Editable flowchart</span>}
                    </div>
                    <div className="review-tile-body">
                      <h3>{r.title}</h3>
                      <div className="review-tile-meta">
                        <span><CheckCircle2 size={13} /> {r.stats.fixed}/{r.stats.total} fixed</span>
                        {r.stats.marks_targeted > 0 && <span><Target size={13} /> {r.stats.marks_targeted} mark{r.stats.marks_targeted === 1 ? '' : 's'}</span>}
                      </div>
                      <div className="progress review-tile-bar"><span style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--green)' : undefined }} /></div>
                      <span className="review-tile-cta">Open review <ArrowRight size={15} /></span>
                    </div>
                  </motion.button>
                )
              })}
              <button className="card review-tile review-tile-add" onClick={() => openUpload(unit.id === 'unit3' ? 'unit3' : 'unit4')}>
                <div className="review-tile-add-inner">
                  <span className={cls('stat-icon', unit.id === 'unit3' ? 'purple' : 'blue')}><Plus /></span>
                  <strong>Upload a {unitLabel(unit.id)} paper or marked script</strong>
                  <small>PDF, images and documents — viewed in the built-in PDF viewer.</small>
                </div>
              </button>
            </div>
          </section>
        )
      })}

      <section className="review-library-section">
        <div className="review-library-head">
          <div>
            <div className="eyebrow">Open in the built-in viewer</div>
            <h2>Past papers, scripts &amp; examiner reports</h2>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => openUpload('unit4')}><Upload /> Upload</button>
        </div>
        {paperGroups.map((group) => (
          <div className="paper-group" key={group}>
            <div className="paper-group-title">{group}</div>
            <div className="paper-thumb-grid">
              {papers.filter((p: any) => p.group === group).map((p: any) => {
                const ext = (p.ext || '').toLowerCase()
                const isPdf = ext === 'pdf'
                const isImage = IMAGE_EXTS.includes(ext)
                return (
                  <button key={p.id} className="card paper-tile" onClick={() => setViewerFile(p)} title={`Open ${p.name}`}>
                    <div className="paper-tile-media">
                      {isPdf ? <PdfThumb url={`/api/library/files/${p.id}/raw`} /> : isImage ? (
                        <img src={`/api/library/files/${p.id}/raw`} alt="" loading="lazy" />
                      ) : (
                        <div className="paper-tile-fallback">{ext === 'zip' ? <FolderOpen /> : <ImageIcon />}</div>
                      )}
                    </div>
                    <div className="paper-tile-body">
                      <strong>{p.name}</strong>
                      <small>{unitLabel(p.unit_id)} · {p.doc_type || p.assignment} · {formatBytes(p.size)}</small>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>

      <UploadReviewModal
        open={uploadOpen}
        defaultUnit={uploadUnit}
        onClose={() => setUploadOpen(false)}
        onUploaded={(res) => navigate(`/review/${res.review_id}`)}
      />
      {viewerFile && <PaperViewer file={viewerFile} onClose={() => setViewerFile(null)} />}
    </div>
  )
}
