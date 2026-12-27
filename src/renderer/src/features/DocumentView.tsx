import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Download, ExternalLink, FolderOpen, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { leave, registerSaver, resolvePending, setDirty, targetKey, useDocument, type DocTarget } from '@/lib/docs'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

// Editörler büyük; yalnızca gerektiğinde yüklenir.
const PdfEditor = lazy(() => import('./editors/PdfEditor'))
const DocxEditorView = lazy(() => import('./editors/DocxEditorView'))
const SheetEditor = lazy(() => import('./editors/SheetEditor'))
const TextEditor = lazy(() => import('./editors/TextEditor'))
const MarkdownEditor = lazy(() => import('./editors/MarkdownEditor'))

type Media = { kind: 'image' | 'audio' | 'video'; mime: string }
const MEDIA: Record<string, Media> = Object.fromEntries(
  (
    [['image', 'png jpg:jpeg jpeg gif webp bmp svg:svg+xml'], ['audio', 'mp3:mpeg wav ogg'], ['video', 'mp4 webm']] as const
  ).flatMap(([kind, list]) => list.split(' ').map((entry) => {
    const [ext, sub = ext] = entry.split(':')
    return [ext, { kind, mime: `${kind}/${sub}` }]
  }))
)
type Kind = 'pdf' | 'docx' | 'xlsx' | 'md' | 'text' | 'none' | Media['kind']

function kindOf(name: string, data: Uint8Array): Kind {
  const ext = name.split('.').pop()!.toLowerCase()
  if (ext === 'pdf' || ext === 'docx' || ext === 'xlsx') return ext
  if (MEDIA[ext]) return MEDIA[ext].kind
  if (ext === 'md' || ext === 'markdown') return 'md'
  // Sıfır baytı içermeyen dosya metin sayılır (not, kod, ayar, log dosyaları).
  return data.subarray(0, 8000).includes(0) ? 'none' : 'text'
}

export function DocumentView() {
  const { target, pending, slot } = useDocument()
  const page = target && <Page key={targetKey(target)} target={target} />
  return (
    <>
      {page && slot ? createPortal(page, slot) : page}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setTimeout(() => resolvePending(false))}
        title={tx('Kaydedilmemiş değişiklikler var')}
        description={tx('Çıkarsan bu belgede yaptığın değişiklikler kaybolur.')}
        confirmLabel={tx('Kaydetmeden çık')}
        onConfirm={async () => resolvePending(true)}
      />
    </>
  )
}

function Page({ target }: { target: DocTarget }) {
  const [file, setFile] = useState<{ data: Uint8Array | null; kind: Kind; url?: string }>()
  const [changed, setChanged] = useState(false)
  const [saving, setSaving] = useState(false)
  const serialize = useRef<() => Promise<Uint8Array>>(null)
  const disk = target.path !== undefined
  // Diskteki dosyanın okunduğu andaki zamanı: dışarıda değiştiyse üzerine yazılmaz.
  const mtime = useRef(0)
  const [ready, setReady] = useState(false)
  // Kaydetme sürerken yapılan değişiklik "kaydedildi" sayılmasın.
  const revision = useRef(0)
  const autosave = useRef<number>(undefined)

  const mark = (value: boolean) => {
    setChanged(value)
    setDirty(value)
  }

  useEffect(() => {
    let url: string | undefined
    let closed = false
    void attempt(async () => {
      let loaded: { name: string; data: Uint8Array | null }
      if (disk) {
        const read = await window.api.code.read(target.id, target.path!)
        mtime.current = read.mtime
        loaded = read
      } else loaded = await window.api.preview(target.id, !!target.attachment)
      const { name, data } = loaded
      if (closed) return
      const kind = data ? kindOf(name, data) : 'none'
      const media = data && MEDIA[name.split('.').pop()!.toLowerCase()]
      if (media) url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: media.mime }))
      setFile({ data, kind, url })
    })
    return () => {
      closed = true
      setDirty(false)
      if (url) URL.revokeObjectURL(url)
    }
  }, [])

  const save = async (quiet = false): Promise<boolean> => {
    if (!serialize.current) return false
    setSaving(true)
    const ok = await attempt(async () => {
      const at = revision.current
      const content = await serialize.current!()
      let backup: string | null
      if (disk) {
        const result = await window.api.code.save(target.id, target.path!, content, mtime.current)
        mtime.current = result.mtime
        backup = result.backup
      } else backup = await window.api.saveDocument(target.id, !!target.attachment, content, !!target.fresh)
      if (revision.current === at) mark(false)
      if (backup) toast.success(tx('Kaydedildi. Orijinali "{0}" adıyla saklandı.', backup))
      else if (!quiet) toast.success(tx('Kaydedildi'))
    })
    setSaving(false)
    return ok
  }
  const saveRef = useRef(save)
  saveRef.current = save

  useEffect(() => {
    registerSaver(() => saveRef.current(true))
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.key.toLowerCase() !== 's') return
      e.preventDefault()
      void saveRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(autosave.current)
      registerSaver(null)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const editable = file && ['pdf', 'docx', 'xlsx', 'md', 'text'].includes(file.kind)
  const props = file?.data && {
    name: target.name,
    data: file.data,
    onDirty: () => {
      revision.current++
      mark(true)
      // Markdown notları yazdıkça kaydedilir.
      if (file.kind !== 'md') return
      window.clearTimeout(autosave.current)
      autosave.current = window.setTimeout(() => void saveRef.current(true), 800)
    },
    register: (fn: () => Promise<Uint8Array>) => {
      serialize.current = fn
      setReady(true)
    }
  }

  return (
    <div role="region" aria-label={target.name} data-document className="absolute inset-0 z-30 flex flex-col bg-background">
      <header className="flex items-center gap-2 border-b px-4 py-2">
        <Button variant="ghost" size="icon" title={tx('Geri')} onClick={() => leave(() => {})}><ArrowLeft /></Button>
        <h1 className="min-w-0 flex-1 truncate font-semibold" title={target.name}>{target.name}</h1>
        {changed && <span className="text-xs text-amber-500">{tx('Kaydedilmedi')}</span>}
        {editable && (
          <Button size="sm" disabled={!ready || !changed || saving} onClick={() => void save()}><Save /> {tx('Kaydet')}</Button>
        )}
        {disk ? (
          <Button variant="ghost" size="icon" title={tx('Klasörde göster')} onClick={() => void attempt(() => window.api.code.reveal(target.id, target.path!))}><FolderOpen /></Button>
        ) : (
          <>
            <Button variant="ghost" size="icon" title={tx('Başka programda aç')} onClick={() => void attempt(() => (target.attachment ? window.api.tasks.openFile(target.id) : window.api.docs.open(target.id)))}><ExternalLink /></Button>
            <Button variant="ghost" size="icon" title={tx('İndir')} onClick={() => void attempt(() => (target.attachment ? window.api.tasks.exportFile(target.id) : window.api.docs.export(target.id)))}><Download /></Button>
          </>
        )}
      </header>
      {(file?.kind === 'docx' || file?.kind === 'xlsx') && (
        <p className="border-b px-4 py-1 text-xs text-muted-foreground">{tx('Grafik, makro gibi bazı gelişmiş biçimler kaydederken korunmayabilir; ilk kaydetmede orijinalin kopyası saklanır.')}</p>
      )}
      <div className={cn('min-h-0 flex-1', (!file || file.kind === 'none' || file.url) && 'flex items-center justify-center overflow-auto')}>
        <Suspense fallback={<p className="p-6 text-muted-foreground">{tx('Yükleniyor...')}</p>}>
          {!file ? (
            <p className="text-muted-foreground">{tx('Yükleniyor...')}</p>
          ) : file.kind === 'image' ? (
            <img src={file.url} alt={target.name} className="max-h-full max-w-full object-contain p-4" />
          ) : file.kind === 'audio' ? (
            <audio src={file.url} controls />
          ) : file.kind === 'video' ? (
            <video src={file.url} controls className="max-h-full max-w-full" />
          ) : file.kind === 'pdf' ? (
            <PdfEditor {...props!} />
          ) : file.kind === 'docx' ? (
            <DocxEditorView {...props!} />
          ) : file.kind === 'xlsx' ? (
            <SheetEditor {...props!} />
          ) : file.kind === 'md' ? (
            <MarkdownEditor {...props!} />
          ) : file.kind === 'text' ? (
            <TextEditor {...props!} />
          ) : (
            <p className="text-muted-foreground">{file.data ? tx('Bu dosya türü uygulama içinde açılamıyor. Sağ üstten başka programda açabilirsin.') : tx('Dosya uygulama içinde açmak için çok büyük.')}</p>
          )}
        </Suspense>
      </div>
    </div>
  )
}
