import React, { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { FileText } from 'lucide-react'
import { cls } from '../utils'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc

interface Props {
  url: string
  className?: string
}

/** Small first-page preview rendered client-side with PDF.js — used on review and past-paper tiles. */
export default function PdfThumb({ url, className }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect() }
    }, { rootMargin: '180px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let task: any = null
    let renderTask: any = null
    setState('loading')
    ;(async () => {
      try {
        task = pdfjsLib.getDocument({ url, disableAutoFetch: false })
        const doc = await task.promise
        if (cancelled) return
        const page = await doc.getPage(1)
        if (cancelled) return
        const canvas = canvasRef.current
        if (!canvas) return
        const base = page.getViewport({ scale: 1 })
        const cssW = Math.max(180, wrapRef.current?.clientWidth || 280)
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const viewport = page.getViewport({ scale: (cssW * dpr) / base.width })
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        const ctx = canvas.getContext('2d', { alpha: false })
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        renderTask = page.render({ canvasContext: ctx, viewport })
        await renderTask.promise
        if (!cancelled) setState('ready')
      } catch (err: any) {
        if (!cancelled) setState('error')
      }
    })()
    return () => {
      cancelled = true
      try { renderTask?.cancel() } catch {}
      try { task?.destroy() } catch {}
    }
  }, [visible, url])

  return (
    <div ref={wrapRef} className={cls('pdf-thumb', state === 'ready' && 'ready', className)} aria-hidden>
      {state !== 'ready' && (
        <div className="pdf-thumb-placeholder">
          <FileText size={22} />
          {state === 'loading' && <span>Loading preview…</span>}
          {state === 'error' && <span>PDF</span>}
        </div>
      )}
      <canvas ref={canvasRef} />
    </div>
  )
}
