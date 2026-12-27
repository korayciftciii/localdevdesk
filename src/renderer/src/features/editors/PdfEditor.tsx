import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { EventBus, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs'
import 'pdfjs-dist/web/pdf_viewer.css'
import { Highlighter, ImagePlus, MousePointer2, PenLine, Type, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'
import type { EditorProps } from './types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export default function PdfEditor({ data, onDirty, register }: EditorProps) {
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<PDFViewer>(null)
  const bus = useRef<EventBus>(null)
  const [mode, setMode] = useState<number>(pdfjs.AnnotationEditorType.NONE)
  const [color, setColor] = useState('#000000')

  useEffect(() => {
    const eventBus = new EventBus()
    const linkService = new PDFLinkService({ eventBus })
    const pdfViewer = new PDFViewer({
      container: container.current!,
      eventBus,
      linkService,
      annotationEditorMode: pdfjs.AnnotationEditorType.NONE,
      annotationEditorHighlightColors: 'yellow=#FFFF98,green=#53FFBC,blue=#80EBFF,pink=#FFCBE6,red=#FF4F5F'
    })
    linkService.setViewer(pdfViewer)
    viewer.current = pdfViewer
    bus.current = eventBus
    eventBus.on('pagesinit', () => (pdfViewer.currentScaleValue = 'page-width'))

    // pdf.js verilen diziyi worker'a devreder; kopyası verilir.
    const task = pdfjs.getDocument({ data: data.slice() })
    void attempt(async () => {
      const document = await task.promise
      pdfViewer.setDocument(document)
      linkService.setDocument(document)
      // Form doldurma ve eklenen notlar burada izlenir.
      const storage = document.annotationStorage as unknown as { onSetModified: () => void }
      storage.onSetModified = onDirty
      register(() => document.saveDocument())
    })
    return () => void task.destroy()
  }, [])

  const choose = (next: number) => {
    viewer.current!.annotationEditorMode = { mode: next }
    setMode(next)
  }
  const paint = (value: string) => {
    setColor(value)
    for (const type of [pdfjs.AnnotationEditorParamsType.FREETEXT_COLOR, pdfjs.AnnotationEditorParamsType.INK_COLOR]) {
      bus.current!.dispatch('switchannotationeditorparams', { source: window, type, value })
    }
  }
  const zoom = (factor: number) => (viewer.current!.currentScale *= factor)

  const tools = [
    [pdfjs.AnnotationEditorType.NONE, tx('Seç / form doldur'), MousePointer2],
    [pdfjs.AnnotationEditorType.FREETEXT, tx('Yazı ekle'), Type],
    [pdfjs.AnnotationEditorType.HIGHLIGHT, tx('Vurgula'), Highlighter],
    [pdfjs.AnnotationEditorType.INK, tx('Çiz'), PenLine],
    [pdfjs.AnnotationEditorType.STAMP, tx('Görsel / imza ekle'), ImagePlus]
  ] as const

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b px-4 py-1.5">
        {tools.map(([type, label, Icon]) => (
          <Button key={type} size="sm" variant="ghost" aria-pressed={mode === type} className={cn(mode === type && 'bg-accent')} onClick={() => choose(type)}>
            <Icon /> {label}
          </Button>
        ))}
        <input type="color" aria-label={tx('Renk')} title={tx('Renk')} className="ml-2 h-7 w-9 cursor-pointer bg-transparent" value={color} onChange={(e) => paint(e.target.value)} />
        <span className="flex-1" />
        <Button variant="ghost" size="icon" title={tx('Uzaklaştır')} onClick={() => zoom(1 / 1.15)}><ZoomOut /></Button>
        <Button variant="ghost" size="icon" title={tx('Yakınlaştır')} onClick={() => zoom(1.15)}><ZoomIn /></Button>
      </div>
      <div className="relative min-h-0 flex-1 bg-secondary/40">
        <div ref={container} className="absolute inset-0 overflow-auto">
          <div className="pdfViewer" />
        </div>
      </div>
    </div>
  )
}
