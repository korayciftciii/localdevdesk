import { useState } from 'react'
import { Popover } from 'radix-ui'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { toDay } from '@/lib/date'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { Select } from './select'
import { tx, locale } from '@/lib/i18n'

const pad = (n: number) => String(n).padStart(2, '0')
const options = (count: number, step = 1) =>
  Array.from({ length: Math.ceil(count / step) }, (_, i) => ({ value: pad(i * step), label: pad(i * step) }))

/** value: 'YYYY-MM-DD' veya withTime ise 'YYYY-MM-DDTHH:mm'; boş dize seçilmemiş demek. */
export function DatePicker({
  value, onChange, withTime = false, clearable = true, label
}: {
  value: string
  onChange: (value: string) => void
  withTime?: boolean
  clearable?: boolean
  label: string
}) {
  const [day = '', time = ''] = value.split('T')
  const [hour = '09', minute = '00'] = time ? time.split(':') : []
  const [month, setMonth] = useState(() => new Date())
  const [open, setOpen] = useState(false)

  const toggle = (next: boolean) => {
    // Açılırken seçili güne (yoksa bugüne) git.
    if (next) setMonth(day ? new Date(`${day}T00:00`) : new Date())
    setOpen(next)
  }
  const emit = (d: string, h = hour, m = minute) => onChange(withTime ? `${d}T${h}:${m}` : d)
  const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7
  const days = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1 - offset))
  const shift = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
  // Listede olmayan dakika (ör. 07) de gösterilebilsin.
  const minutes = options(60, 5)
  if (!minutes.some((m) => m.value === minute)) minutes.push({ value: minute, label: minute })

  const shown = day
    ? new Date(`${day}T${withTime ? `${hour}:${minute}` : '00:00'}`).toLocaleString(locale(), {
        day: 'numeric', month: 'short', year: 'numeric', ...(withTime && { hour: '2-digit', minute: '2-digit' })
      })
    : ''

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <div className="relative">
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={label}
            className="flex h-9 w-full items-center gap-2 rounded-md border bg-transparent px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
            <span className={cn('flex-1 truncate', !shown && 'text-muted-foreground')}>{shown || tx('Tarih seç')}</span>
          </button>
        </Popover.Trigger>
        {clearable && value && (
          <button type="button" title={tx('Tarihi temizle')} className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground" onClick={() => onChange('')}>
            <X className="size-4" />
          </button>
        )}
      </div>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} className="z-50 w-64 rounded-lg border bg-popover p-3 shadow-xl">
          <div className="mb-2 flex items-center">
            <Button variant="ghost" size="icon" className="size-7" title={tx('Önceki ay')} onClick={() => shift(-1)}><ChevronLeft /></Button>
            <span className="flex-1 text-center text-sm font-medium capitalize">{month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</span>
            <Button variant="ghost" size="icon" className="size-7" title={tx('Sonraki ay')} onClick={() => shift(1)}><ChevronRight /></Button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-muted-foreground">
            {days.slice(0, 7).map((d) => <span key={d.getDay()}>{d.toLocaleDateString(locale(), { weekday: 'short' })}</span>)}
            {days.map((d) => {
              const key = toDay(d)
              return (
                <button
                  type="button"
                  key={key}
                  aria-label={key}
                  onClick={() => {
                    emit(key)
                    if (!withTime) setOpen(false)
                  }}
                  className={cn(
                    'h-8 rounded-md text-sm text-foreground hover:bg-accent',
                    d.getMonth() !== month.getMonth() && 'text-muted-foreground/50',
                    key === toDay(new Date()) && 'ring-1 ring-ring',
                    key === day && 'bg-primary text-primary-foreground hover:bg-primary'
                  )}
                >
                  {d.getDate()}
                </button>
              )
            })}
          </div>
          {withTime && (
            <div className="mt-3 flex items-center gap-2 border-t pt-3">
              <span className="flex-1 text-xs text-muted-foreground">{tx('Saat')}</span>
              <Select className="w-20" value={hour} onChange={(h) => emit(day || toDay(new Date()), h)} options={options(24)} />
              <span>:</span>
              <Select className="w-20" value={minute} onChange={(m) => emit(day || toDay(new Date()), hour, m)} options={minutes} />
            </div>
          )}
          <div className="mt-3 flex justify-between">
            <Button variant="ghost" size="sm" onClick={() => {
              setMonth(new Date())
              emit(toDay(new Date()))
              if (!withTime) setOpen(false)
            }}>
              {tx('Bugün')}
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>{tx('Tamam')}</Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
