import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Loader2, Maximize2, Minus, Plus, RotateCw } from 'lucide-react'
import { cls } from '../utils'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc

interface Props {
  url: string
  fileName?: string
  downloadUrl?: string
  className?: string
  compact?: boolean
}

export default function PdfViewer({ url, fileName, downloadUrl, className, compact = false }: Props) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [scaleMode, setScaleMode] = useState<'fit' | number>('fit')
  const [fitScale, setFitScale] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [containerWidth, setContainerWidth] = useState(0)
  const [loading, setLoading] = useState(true)
  const [rendering, setRendering] = useState(false)
  const [error, setError] = useState('')
  const [pageSize, setPageSize] = useState<{ w: number; h: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderTaskRef = useRef<any>(null)
  const loadingTaskRef = useRef<any>(null)
  const docRef = useRef<PDFDocumentProxy | null>(null)

  // Measure the available width
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => setContainerWidth(Math.max(240, el.clientWidth - (compact ? 16 : 32)))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [compact])

  // Load the document
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(''); setDoc(null); setNumPages(0); setPageNum(1); setPageInput('1'); setRotation(0); setScaleMode('fit'); setPageSize(null)
    try {
      const task = pdfjsLib.getDocument({ url, disableAutoFetch: false, withCredentials: false })
      loadingTaskRef.current = task
      task.promise.then((d) => {
        if (cancelled) { d.destroy(); return }
        docRef.current = d
        setDoc(d)
        setNumPages(d.numPages)
        setLoading(false)
      }).catch((err: any) => {
        if (cancelled) return
        setError(err?.message || 'This PDF could not be opened in the viewer.')
        setLoading(false)
      })
    } catch (err: any) {
      setError(err?.message || 'This PDF could not be opened in the viewer.')
      setLoading(false)
    }
    return () => {
      cancelled = true
      try { renderTaskRef.current?.cancel() } catch {}
      try { loadingTaskRef.current?.destroy() } catch {}
      docRef.current = null
    }
  }, [url])

  // Render current page
  useEffect(() => {
    if (!doc || !containerWidth) return
    let cancelled = false
    setRendering(true)
    doc.getPage(pageNum).then((page) => {
      if (cancelled) return
      const baseViewport = page.getViewport({ scale: 1, rotation })
      const fit = Math.max(0.2, containerWidth / baseViewport.width)
      setFitScale(fit)
      const scale = scaleMode === 'fit' ? fit : scaleMode
      const viewport = page.getViewport({ scale, rotation })
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const cssW = Math.max(1, Math.floor(viewport.width))
      const cssH = Math.max(1, Math.floor(viewport.height))
      canvas.width = Math.floor(cssW * dpr)
      canvas.height = Math.floor(cssH * dpr)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      setPageSize({ w: cssW, h: cssH })
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) return
      ctx.save()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.restore()
      try { renderTaskRef.current?.cancel() } catch {}
      const task = page.render({ canvasContext: ctx, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined })
      renderTaskRef.current = task
      task.promise.then(() => { if (!cancelled) setRendering(false) }).catch((err: any) => {
        if (err?.name === 'RenderingCancelledException') return
        if (!cancelled) { setRendering(false); setError(err?.message || 'Could not render this page.') }
      })
    }).catch((err: any) => {
      if (!cancelled) { setRendering(false); setError(err?.message || 'Could not load this page.') }
    })
    return () => { cancelled = true; try { renderTaskRef.current?.cancel() } catch {} }
  }, [doc, pageNum, scaleMode, rotation, containerWidth])

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0 }, [pageNum])

  const currentScale = scaleMode === 'fit' ? fitScale : scaleMode
  const zoomPct = Math.round(currentScale * 100)

  const zoomBy = (delta: number) => {
    const next = Math.max(0.35, Math.min(3.2, Math.round((currentScale + delta) * 100) / 100))
    setScaleMode(next)
  }
  const fitWidth = () => setScaleMode('fit')
  const goPage = useCallback((p: number) => {
    const next = Math.max(1, Math.min(numPages, p))
    setPageNum(next); setPageInput(String(next))
  }, [numPages])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goPage(pageNum + 1) }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goPage(pageNum - 1) }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(0.15) }
    if (e.key === '-') { e.preventDefault(); zoomBy(-0.15) }
  }

  return (
    <div className={cls('pdf-viewer', compact && 'compact', className)} ref={containerRef} tabIndex={0} onKeyDown={onKeyDown} aria-label={`PDF viewer${fileName ? `: ${fileName}` : ''}`}>
      <div className="pdf-toolbar">
        <div className="pdf-toolbar-group">
          <button className="icon-btn pdf-btn" onClick={() => goPage(pageNum - 1)} disabled={pageNum <= 1 || loading} title="Previous page (←)" aria-label="Previous page"><ChevronLeft /></button>
          <div className="pdf-page-control">
            <input
              aria-label="Page number"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') { const n = parseInt(pageInput, 10); if (!isNaN(n)) goPage(n); e.currentTarget.blur() } }}
              onBlur={() => { const n = parseInt(pageInput, 10); if (!isNaN(n)) goPage(n); else setPageInput(String(pageNum)) }}
              inputMode="numeric"
            />
            <span>/ {numPages || '–'}</span>
          </div>
          <button className="icon-btn pdf-btn" onClick={() => goPage(pageNum + 1)} disabled={pageNum >= numPages || loading} title="Next page (→)" aria-label="Next page"><ChevronRight /></button>
        </div>
        <div className="pdf-toolbar-group">
          <button className="icon-btn pdf-btn" onClick={() => zoomBy(-0.15)} disabled={loading} title="Zoom out (−)" aria-label="Zoom out"><Minus /></button>
          <span className="pdf-zoom-label" title="Zoom level">{zoomPct}%</span>
          <button className="icon-btn pdf-btn" onClick={() => zoomBy(0.15)} disabled={loading} title="Zoom in (+)" aria-label="Zoom in"><Plus /></button>
          <button className={cls('pdf-fit-btn', scaleMode === 'fit' && 'active')} onClick={fitWidth} title="Fit page to width" aria-label="Fit width"><Maximize2 /> Fit</button>
          <button className="icon-btn pdf-btn" onClick={() => setRotation((r) => (r + 90) % 360)} title="Rotate 90°" aria-label="Rotate page"><RotateCw /></button>
        </div>
        <div className="pdf-toolbar-group pdf-toolbar-right">
          {fileName && <span className="pdf-filename" title={fileName}><FileText /> {fileName}</span>}
          {downloadUrl && <a className="icon-btn pdf-btn" href={downloadUrl} title="Download original PDF" aria-label="Download PDF"><Download /></a>}
          {downloadUrl && <a className="icon-btn pdf-btn" href={downloadUrl} target="_blank" rel="noreferrer" title="Open in a new tab" aria-label="Open in new tab"><ExternalLink /></a>}
        </div>
      </div>

      <div className="pdf-stage" ref={scrollRef}>
        {loading && <div className="pdf-loading"><Loader2 className="spin" /> <span>Opening PDF…</span></div>}
        {error && (
          <div className="pdf-error">
            <FileText />
            <strong>Couldn’t display this PDF</strong>
            <span>{error}</span>
            {downloadUrl && <a className="btn btn-secondary btn-sm" href={downloadUrl} target="_blank" rel="noreferrer"><ExternalLink /> Open PDF outside Atlas</a>}
          </div>
        )}
        {!error && (
          <div className={cls('pdf-canvas-wrap', rendering && 'rendering')} style={pageSize ? { width: pageSize.w, height: pageSize.h } : undefined}>
            <canvas ref={canvasRef} aria-label={`Page ${pageNum} of ${numPages || '?'}`} />
            {rendering && !loading && <div className="pdf-rendering"><Loader2 className="spin" /></div>}
          </div>
        )}
      </div>
      {!loading && !error && (
        <div className="pdf-status">
          <span>Page {pageNum} of {numPages}</span>
          <span><kbd>←</kbd> <kbd>→</kbd> pages · <kbd>+</kbd> <kbd>−</kbd> zoom · scroll inside the viewer</span>
        </div>
      )}
    </div>
  )
}
