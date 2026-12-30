import { useState, type DragEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CATEGORIES, type Spec } from './catalog'

export const DRAG = 'application/x-diagram-shape'

export function Palette({ onAdd, onImage }: { onAdd: (spec: Spec) => void; onImage: (file: File) => void }) {
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>(() => JSON.parse(localStorage.getItem('diagramPalette') ?? '[]') as string[])
  const toggle = (name: string) => {
    const next = closed.includes(name) ? closed.filter((n) => n !== name) : [...closed, name]
    localStorage.setItem('diagramPalette', JSON.stringify(next))
    setClosed(next)
  }
  const needle = query.trim().toLocaleLowerCase('tr')
  const tile = 'flex cursor-grab flex-col items-center gap-1 rounded-md border bg-card px-1 py-2 text-center text-[11px] leading-tight hover:bg-accent'

  return (
    <aside aria-label={tx('Bileşenler')} className="flex min-w-0 flex-1 flex-col border-r">
      <div className="p-2">
        <Input className="h-8" placeholder={tx('Bileşen ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {CATEGORIES().map(({ name, items }) => {
          const shown = items.filter((i) => i.label.toLocaleLowerCase('tr').includes(needle))
          if (!shown.length) return null
          const open = !!needle || !closed.includes(name)
          return (
            <section key={name} className="mb-2">
              <button className="flex w-full items-center gap-1 py-1 text-xs font-medium text-muted-foreground" aria-expanded={open} onClick={() => toggle(name)}>
                <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} /> {name}
              </button>
              {open && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1">
                  {shown.map((spec) => {
                    const Icon = spec.icon
                    const body = <><Icon className="size-4 text-muted-foreground" /><span className="w-full break-words">{spec.label}</span></>
                    // Görsel önce dosya ister; sürüklenmez.
                    return spec.shape === 'image' ? (
                      <label key={spec.label} className={cn(tile, 'cursor-pointer')}>
                        {body}
                        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" aria-label={spec.label} className="hidden" onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (file) onImage(file)
                        }} />
                      </label>
                    ) : (
                      <button
                        key={spec.label}
                        draggable
                        title={tx('Sürükle ya da tıkla')}
                        className={tile}
                        onDragStart={(e: DragEvent) => e.dataTransfer.setData(DRAG, spec.label)}
                        onClick={() => onAdd(spec)}
                      >
                        {body}
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </aside>
  )
}
