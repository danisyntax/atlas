import React, { useEffect, useRef, useState } from 'react'
import { FileUp, Info, Loader2, Upload } from 'lucide-react'
import { upload } from '../api'
import { useToast } from './toast'
import { Modal, ModalHeader } from './ui'
import { formatBytes } from '../utils'

interface Props {
  open: boolean
  onClose: () => void
  defaultUnit?: 'unit3' | 'unit4'
  onUploaded: (res: { review_id: string; file_id: string; payload: any; title: string }) => void
}

/** Upload a past paper or marked script into Library + Post-exam review. */
export default function UploadReviewModal({ open, onClose, defaultUnit = 'unit4', onUploaded }: Props) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [form, setForm] = useState({ title: '', unit_id: defaultUnit, kind: 'past_paper', file: null as File | null })

  useEffect(() => {
    if (open) setForm((prev) => ({ ...prev, unit_id: defaultUnit }))
  }, [open, defaultUnit])

  const pickFile = (f: File | null) => {
    if (!f) return
    setForm((prev) => ({ ...prev, file: f, title: prev.title || f.name.replace(/\.[^.]+$/, '') }))
  }

  const close = () => { if (!uploading) onClose() }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.file) { toast('Choose a past paper or marked script first', 'error'); return }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', form.file)
      fd.append('title', form.title || form.file.name.replace(/\.[^.]+$/, ''))
      fd.append('unit_id', form.unit_id)
      fd.append('kind', form.kind)
      const res = await upload('/review/upload', fd)
      const title = form.title || form.file.name.replace(/\.[^.]+$/, '')
      onUploaded({ ...res, title })
      toast('Uploaded — your paper is ready to review')
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
      setForm({ title: '', unit_id: defaultUnit, kind: 'past_paper', file: null })
      if (inputRef.current) inputRef.current.value = ''
      onClose()
    } catch (err: any) {
      toast(err.message || 'Upload failed', 'error')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Modal open={open} onClose={close} labelledBy="review-upload-title">
      <ModalHeader id="review-upload-title" title="Upload a past exam or marked script" sub="Saved to your Library and opened with the built-in PDF viewer." onClose={close} />
      <form onSubmit={submit}>
        <div className="modal-body review-upload-form">
          <div
            className="review-upload-drop"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0] || null) }}
          >
            <div className="dropzone-icon"><FileUp /></div>
            <strong>{form.file ? form.file.name : 'Choose a file or drop it here'}</strong>
            <span>{form.file ? `${formatBytes(form.file.size)} · click to replace` : 'PDF, DOCX, PPTX, images, TXT… PDFs get the full built-in viewer'}</span>
            <input ref={inputRef} type="file" hidden accept=".pdf,.docx,.pptx,.txt,.md,.rtf,.xml,.png,.jpg,.jpeg,.webp,.zip" onChange={(e) => pickFile(e.target.files?.[0] || null)} />
          </div>
          <label><span>Review title</span><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Unit 3 mock — January 2027" /></label>
          <div className="review-upload-row">
            <label><span>Unit</span><select className="select" value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value as 'unit3' | 'unit4' })}><option value="unit4">Unit 4 · Software project</option><option value="unit3">Unit 3 · Projects</option></select></label>
            <label><span>What is it?</span><select className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="past_paper">Past exam paper</option><option value="script">My marked script / answers</option></select></label>
          </div>
          <div className="grade-note"><Info size={14} /> Scanned images have no text layer, so automatic AI analysis may be limited — you can still view them and add mistakes manually. Your original file is untouched.</div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={close} disabled={uploading}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={uploading || !form.file}>{uploading ? <Loader2 className="spin" /> : <Upload />} {uploading ? 'Uploading…' : 'Upload & open review'}</button>
        </div>
      </form>
    </Modal>
  )
}
