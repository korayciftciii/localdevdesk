import { useEffect, useState, type KeyboardEvent } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { toast } from 'sonner'
import { accelerator, SHORTCUTS, type ShortcutId, type Shortcuts } from '@shared/shortcuts'
import { Button } from '@/components/ui/button'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

export function ShortcutSettings({ value, onChange }: { value: Shortcuts; onChange: (next: Shortcuts) => Promise<void> }) {
  const [recording, setRecording] = useState<ShortcutId>()
  const [failed, setFailed] = useState<ShortcutId[]>([])
  const refresh = () => void window.api.shortcuts.failed().then(setFailed, () => {})
  useEffect(refresh, [value])

  const record = (id: ShortcutId) => {
    setRecording(id)
    void window.api.shortcuts.suspend(true)
  }
  const stop = () => {
    setRecording(undefined)
    void window.api.shortcuts.suspend(false).then(refresh)
  }
  // Kayıt sırasında sayfadan çıkılırsa kısayollar geri gelsin.
  useEffect(() => () => void window.api.shortcuts.suspend(false).catch(() => {}), [])

  const set = (id: ShortcutId, keys: string) =>
    void attempt(async () => {
      const taken = SHORTCUTS.find((s) => s.id !== id && keys && value[s.id] === keys)
      if (taken) throw new Error(tx('Bu kısayol "{0}" için kullanılıyor', tx(taken.label)))
      await onChange({ ...value, [id]: keys })
    })

  const onKeyDown = (e: KeyboardEvent, id: ShortcutId) => {
    if (recording !== id) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return stop()
    if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return
    const keys = accelerator(e)
    if (!keys) return void toast.error(tx('Kısayolda Ctrl veya Alt ile bir harf, rakam ya da F tuşu olmalı'))
    stop()
    set(id, keys)
  }

  return (
    <div className="flex flex-col gap-2">
      {SHORTCUTS.map((s) => (
        <div key={s.id} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p>{tx(s.label)}</p>
            <p className="text-xs text-muted-foreground">{s.global ? tx('Uygulama arka plandayken de çalışır') : tx('Yalnızca uygulama içinde')}</p>
            {failed.includes(s.id) && <p className="text-xs text-destructive">{tx('Başka bir program kullanıyor; farklı bir birleşim seç.')}</p>}
          </div>
          <Button variant="outline" aria-label={`${tx(s.label)}: ${tx('kısayolu değiştir')}`} className={cn('w-48 font-mono', recording === s.id && 'border-primary')}
            onClick={() => record(s.id)} onBlur={() => recording === s.id && stop()} onKeyDown={(e) => onKeyDown(e, s.id)}>
            {recording === s.id ? tx('Tuşlara bas... (Esc)') : value[s.id] || tx('Kapalı')}
          </Button>
          <Button variant="ghost" size="icon" title={tx('Kısayolu kapat')} disabled={!value[s.id]} onClick={() => set(s.id, '')}><X /></Button>
          <Button variant="ghost" size="icon" title={tx('Varsayılana döndür')} disabled={value[s.id] === s.default} onClick={() => set(s.id, s.default)}><RotateCcw /></Button>
        </div>
      ))}
    </div>
  )
}
