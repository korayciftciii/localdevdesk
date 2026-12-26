import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, CreditCard, ListTodo, Plus, Trash2 } from 'lucide-react'
import type { CalendarItem, EventInput, Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PageHeader } from '@/components/page'
import { toDay, toLocal, today } from '@/lib/date'
import { useList } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { tx, locale } from '@/lib/i18n'

const KINDS = {
  event: { icon: CalendarDays, style: 'bg-primary/20 text-primary', get label() { return tx('Etkinlik') } },
  task: { icon: ListTodo, style: 'bg-info/20 text-info', get label() { return tx('Görev son tarihi') } },
  renewal: { icon: CreditCard, style: 'bg-warning/20 text-warning', get label() { return tx('Yenileme') } }
}
const REMINDERS = [
  { value: 'none', get label() { return tx('Hatırlatma yok') } },
  { value: '0', get label() { return tx('Başladığında') } },
  { value: '10', get label() { return tx('10 dakika önce') } },
  { value: '30', get label() { return tx('30 dakika önce') } },
  { value: '60', get label() { return tx('1 saat önce') } },
  { value: '1440', get label() { return tx('1 gün önce') } }
]

const dayOf = (item: CalendarItem) => (item.startAt.includes('T') ? toDay(new Date(item.startAt)) : item.startAt)
const timeOf = (iso: string) =>
  iso.includes('T') ? new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : ''

export function Calendar({
  workspaces, currentId, onGo
}: {
  workspaces: Workspace[]
  currentId: number
  onGo: (view: 'tasks' | 'subscriptions', workspaceId: number, itemId?: number) => void
}) {
  const [scope, setScope] = useState(String(currentId))
  const [items, reload] = useList(() => window.api.calendar.list(scope === 'all' ? null : Number(scope)), [scope])
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selected, setSelected] = useState(today)
  const [draft, setDraft] = useState<EventInput | null>(null)
  const set = (patch: Partial<EventInput>) => setDraft((d) => d && { ...d, ...patch })

  // Pazartesiyle başlayan 6 haftalık görünüm.
  const offset = (month.getDay() + 6) % 7
  const days = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1 - offset))
  const itemsOn = (day: string) => items.filter((i) => dayOf(i) === day).sort((a, b) => a.startAt.localeCompare(b.startAt))
  const shift = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))

  const create = (day: string) =>
    setDraft({
      workspaceId: scope === 'all' ? currentId : Number(scope),
      title: '', notes: '', startAt: new Date(`${day}T09:00`).toISOString(), endAt: null, remindMinutes: 30
    })

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Takvim')} subtitle={tx('Etkinlikler, görev son tarihleri ve yenilemeler')}>
        <Select
          className="w-52"
          value={scope}
          onChange={setScope}
          options={[{ value: 'all', label: tx('Tüm workspace\'ler') }, ...workspaces.map((w) => ({ value: String(w.id), label: w.name, color: w.color }))]}
        />
        <Button onClick={() => create(selected)}><Plus /> {tx('Etkinlik')}</Button>
      </PageHeader>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col p-4">
          <div className="mb-2 flex items-center gap-2">
            <Button variant="ghost" size="icon" title={tx('Önceki ay')} onClick={() => shift(-1)}><ChevronLeft /></Button>
            <h2 className="w-40 text-center font-semibold capitalize">{month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</h2>
            <Button variant="ghost" size="icon" title={tx('Sonraki ay')} onClick={() => shift(1)}><ChevronRight /></Button>
            <Button variant="outline" size="sm" onClick={() => {
              setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
              setSelected(today())
            }}>
              {tx('Bugün')}
            </Button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">
            {[tx('Pzt'), tx('Sal'), tx('Çar'), tx('Per'), tx('Cum'), tx('Cmt'), tx('Paz')].map((d) => <span key={d} className="py-1">{d}</span>)}
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded-lg border bg-border">
            {days.map((date) => {
              const day = toDay(date)
              const list = itemsOn(day)
              return (
                <button
                  key={day}
                  aria-label={day}
                  onClick={() => setSelected(day)}
                  onDoubleClick={() => create(day)}
                  className={cn(
                    'flex min-h-0 min-w-0 flex-col gap-0.5 overflow-hidden bg-background p-1 text-left hover:bg-card',
                    date.getMonth() !== month.getMonth() && 'text-muted-foreground/50',
                    day === selected && 'bg-accent hover:bg-accent'
                  )}
                >
                  <span className={cn('flex size-5 items-center justify-center rounded-full text-xs', day === today() && 'bg-primary font-semibold text-primary-foreground')}>
                    {date.getDate()}
                  </span>
                  {list.slice(0, 3).map((i) => (
                    <span key={`${i.kind}-${i.id}-${i.startAt}`} className={cn('truncate rounded px-1 text-[11px]', KINDS[i.kind].style, i.done && 'line-through opacity-60')}>{i.title}</span>
                  ))}
                  {list.length > 3 && <span className="text-[11px] text-muted-foreground">+{list.length - 3} {tx('daha')}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <aside aria-label={tx('Seçili gün')} className="flex w-72 shrink-0 flex-col gap-2 overflow-y-auto border-l p-4">
          <h2 className="font-semibold">
            {new Date(selected + 'T00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'long', weekday: 'long' })}
          </h2>
          {itemsOn(selected).length === 0 && <p className="text-muted-foreground">{tx('Bu gün boş.')}</p>}
          {itemsOn(selected).map((i) => {
            const { icon: Icon, label } = KINDS[i.kind]
            return (
              <button
                key={`${i.kind}-${i.id}-${i.startAt}`}
                onClick={() =>
                  i.kind === 'event'
                    ? setDraft({ id: i.id, workspaceId: i.workspaceId, title: i.title, notes: i.notes, startAt: i.startAt, endAt: i.endAt, remindMinutes: i.remindMinutes })
                    : onGo(i.kind === 'task' ? 'tasks' : 'subscriptions', i.workspaceId, i.kind === 'task' ? i.id : undefined)
                }
                className="flex gap-2 rounded-md border bg-card p-3 text-left hover:border-primary/60"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className={cn('block truncate font-medium', i.done && 'text-muted-foreground line-through')}>{i.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[timeOf(i.startAt), i.endAt && timeOf(i.endAt)].filter(Boolean).join(' - ')} {label}
                  </span>
                </span>
              </button>
            )
          })}
        </aside>
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('Etkinliği düzenle') : tx('Yeni etkinlik')}
        onSubmit={async () => {
          await window.api.calendar.save(draft!)
          setSelected(toDay(new Date(draft!.startAt)))
          await reload()
        }}
      >
        {draft && (
          <>
            <Field label={tx('Başlık')}>
              <Input autoFocus value={draft.title} placeholder={tx('Müşteri toplantısı')} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field group label={tx('Başlangıç')}>
                <DatePicker withTime clearable={false} label={tx('Başlangıç')} value={draft.startAt ? toLocal(draft.startAt) : ''} onChange={(v) => set({ startAt: new Date(v).toISOString() })} />
              </Field>
              <Field group label={tx('Bitiş (isteğe bağlı)')}>
                <DatePicker withTime label={tx('Bitiş')} value={draft.endAt ? toLocal(draft.endAt) : ''} onChange={(v) => set({ endAt: v ? new Date(v).toISOString() : null })} />
              </Field>
            </div>
            <Field label={tx('Hatırlatma')}>
              <Select value={draft.remindMinutes === null ? 'none' : String(draft.remindMinutes)} onChange={(v) => set({ remindMinutes: v === 'none' ? null : Number(v) })} options={REMINDERS} />
            </Field>
            <Field label={tx('Not / toplantı bağlantısı')}>
              <Textarea value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
            {draft.id && (
              <ConfirmButton
                title={tx('Etkinlik silinsin mi?')}
                description={draft.title}
                onConfirm={async () => {
                  await window.api.calendar.remove(draft.id!)
                  setDraft(null)
                  await reload()
                }}
              >
                <Button variant="ghost" size="sm" className="self-start text-destructive"><Trash2 /> {tx('Etkinliği sil')}</Button>
              </ConfirmButton>
            )}
          </>
        )}
      </FormDialog>
    </div>
  )
}
