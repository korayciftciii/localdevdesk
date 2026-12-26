import { useEffect, useRef, useState } from 'react'
import { Copy, Download, FolderOpen, Pause, Play, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { LogEntry, LogLevel } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PageHeader } from '@/components/page'
import { locale, tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

const RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }
const STYLE: Record<LogLevel, string> = { debug: 'text-muted-foreground', info: 'text-info', warn: 'text-warning', error: 'text-destructive' }
const line = (e: LogEntry) => `${e.at} ${e.level.toUpperCase()} [${e.source}] ${e.message}${e.detail ? ` — ${e.detail}` : ''}`

export function Logs() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [level, setLevel] = useState<LogLevel>('info')
  const [source, setSource] = useState('all')
  const [query, setQuery] = useState('')
  const [paused, setPaused] = useState(false)
  const [follow, setFollow] = useState(true)
  const [clearedAt, setClearedAt] = useState(0)
  const frozen = useRef(paused)
  frozen.current = paused
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Önce abone ol, sonra geçmişi al: arada gelen kayıt kaybolmasın.
    const merge = (more: LogEntry[]) =>
      setEntries((current) => {
        const byId = new Map(current.map((e) => [e.id, e]))
        for (const e of more) byId.set(e.id, e)
        return [...byId.values()].sort((a, b) => a.id - b.id).slice(-2000)
      })
    const reload = () => void attempt(async () => merge(await window.api.logs.list()))
    const off = window.api.logs.onEntry((entry) => !frozen.current && merge([entry]))
    reload()
    return off
  }, [])

  const needle = query.toLocaleLowerCase('tr')
  const shown = entries.filter(
    (e) => e.id > clearedAt && RANK[e.level] >= RANK[level] && (source === 'all' || e.source === source) && line(e).toLocaleLowerCase('tr').includes(needle)
  )
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [shown.length, follow])

  const resume = () => {
    setPaused(false)
    // Duraklatılmışken gelenler de eklenir.
    void attempt(async () => setEntries(await window.api.logs.list()))
  }
  const text = () => shown.map(line).join('\n')
  const sources = [...new Set(entries.map((e) => e.source))].sort()

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Loglar')} subtitle={tx('Uygulamanın yaptıkları, canlı')}>
        <Button variant="outline" onClick={() => (paused ? resume() : setPaused(true))}>
          {paused ? <Play /> : <Pause />} {paused ? tx('Devam et') : tx('Duraklat')}
        </Button>
        <Button variant="ghost" size="icon" title={tx('Kopyala')} onClick={() => void attempt(async () => {
          await window.api.clipboard.write(text())
          toast.success(tx('Kopyalandı'))
        })}><Copy /></Button>
        <Button variant="ghost" size="icon" title={tx('Dosyaya kaydet')} onClick={() => void attempt(() => window.api.saveText('localdevdesk.log', text()))}><Download /></Button>
        <Button variant="ghost" size="icon" title={tx('Log klasörünü aç')} onClick={() => void attempt(() => window.api.logs.openFolder())}><FolderOpen /></Button>
        <Button variant="ghost" size="icon" title={tx('Ekranı temizle')} onClick={() => setClearedAt(entries.at(-1)?.id ?? 0)}><Trash2 /></Button>
      </PageHeader>
      <div className="flex items-center gap-2 px-4 py-2">
        <Select className="w-40" value={level} onChange={(v) => setLevel(v as LogLevel)}
          options={[{ value: 'debug', label: tx('Hepsi (ayrıntılı)') }, { value: 'info', label: tx('Bilgi ve üstü') }, { value: 'warn', label: tx('Uyarı ve hata') }, { value: 'error', label: tx('Yalnızca hata') }]} />
        <Select className="w-40" value={source} onChange={setSource}
          options={[{ value: 'all', label: tx('Tüm kaynaklar') }, ...sources.map((s) => ({ value: s, label: s }))]} />
        <Input className="max-w-64" placeholder={tx('Ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs">
          <Checkbox checked={follow} onCheckedChange={(v) => setFollow(v === true)} /> {tx('Sona kaydır')}
        </label>
      </div>
      <div ref={box} role="log" className="mx-4 mb-4 min-h-0 flex-1 select-text overflow-auto rounded-md border bg-card p-3 font-mono text-xs leading-5">
        {shown.length === 0 && <p className="text-muted-foreground">{tx('Bu filtreyle log yok.')}</p>}
        {shown.map((e) => (
          <div key={e.id} className="flex gap-2 whitespace-pre-wrap break-all">
            <span className="shrink-0 text-muted-foreground">{new Date(e.at).toLocaleTimeString(locale())}</span>
            <span className={cn('w-12 shrink-0 font-semibold', STYLE[e.level])}>{e.level.toUpperCase()}</span>
            <span className="w-16 shrink-0 text-muted-foreground">{e.source}</span>
            <span className="min-w-0 flex-1">{e.message}{e.detail && <span className="text-muted-foreground"> — {e.detail}</span>}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
