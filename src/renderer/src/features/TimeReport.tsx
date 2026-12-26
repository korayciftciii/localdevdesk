import { useState, type ReactNode } from 'react'
import { Download, Pencil, Plus, Trash2 } from 'lucide-react'
import type { TimeEntry, TimeInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useRunning } from '@/components/timer'
import { toDay, toLocal } from '@/lib/date'
import { useList } from '@/lib/hooks'
import { locale, tx } from '@/lib/i18n'
import { dayOf, formatMinutes, minutesOf, totalMinutes } from '@/lib/time'
import { attempt, formatDate } from '@/lib/utils'

type Range = 'week' | 'month' | 'lastMonth' | 'all' | 'custom'

function bounds(range: Range, from: string, to: string): [string, string] {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  if (range === 'week') {
    const monday = new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7))
    return [toDay(monday), toDay(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6))]
  }
  if (range === 'month') return [toDay(new Date(y, m, 1)), toDay(new Date(y, m + 1, 0))]
  if (range === 'lastMonth') return [toDay(new Date(y, m - 1, 1)), toDay(new Date(y, m, 0))]
  if (range === 'custom') return [from || '0000', to || '9999']
  return ['0000', '9999']
}

function group(entries: TimeEntry[], key: (e: TimeEntry) => string): [string, number][] {
  const map = new Map<string, number>()
  for (const e of entries) map.set(key(e), (map.get(key(e)) ?? 0) + minutesOf(e))
  return [...map].sort((a, b) => b[1] - a[1])
}

/** projectId verilirse yalnızca o projenin zamanı; workspaceId ile proje listesi ve elle ekleme. */
export function TimeReport({ workspaceId, projectId }: { workspaceId: number; projectId?: number }) {
  const running = useRunning()
  const [all, reload] = useList(() => window.api.time.list(workspaceId), [workspaceId, running?.id])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [boards] = useList(async () => [await window.api.tasks.board(workspaceId)], [workspaceId])
  const [phases] = useList(async () => (projectId ? window.api.phases.list(projectId) : []), [projectId])
  const [range, setRange] = useState<Range>('week')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [draft, setDraft] = useState<TimeInput | null>(null)
  const set = (patch: Partial<TimeInput>) => setDraft((d) => d && { ...d, ...patch })

  const tasks = boards[0]?.tasks ?? []
  const scoped = all.filter((e) => projectId === undefined || e.projectId === projectId)
  const [start, end] = bounds(range, from, to)
  const entries = scoped.filter((e) => dayOf(e) >= start && dayOf(e) <= end)
  const total = totalMinutes(entries)
  const days = group(entries, dayOf).sort((a, b) => a[0].localeCompare(b[0]))
  const firstStart = scoped.map((e) => e.startedAt).sort()[0]

  const projectName = (id: number | null) => projects.find((p) => p.id === id)?.name ?? tx('Projesiz')
  const taskOf = (e: TimeEntry) => tasks.find((t) => t.id === e.taskId)
  // Alt görevin iş paketi üst görevinden gelir.
  const phaseName = (e: TimeEntry) => {
    const task = taskOf(e)
    const owner = task?.parentId ? tasks.find((t) => t.id === task.parentId) : task
    return phases.find((p) => p.id === owner?.phaseId)?.name ?? tx('İş paketsiz')
  }

  // Tahmin karşılaştırması görevin tüm zamanlardaki süresiyle yapılır.
  const estimates = tasks
    .filter((t) => t.estimateMinutes && (projectId === undefined || t.projectId === projectId))
    .map((t) => ({ task: t, spent: totalMinutes(scoped.filter((e) => e.taskId === t.id)) }))

  const exportCsv = () => {
    const cell = (v: string) => `"${v.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`
    const rows = [
      [tx('Tarih'), tx('Başlangıç'), tx('Bitiş'), tx('Süre (saat)'), tx('Proje'), tx('Görev'), tx('Not')],
      ...[...entries].reverse().map((e) => [
        dayOf(e), toLocal(e.startedAt).slice(11), e.endedAt ? toLocal(e.endedAt).slice(11) : '',
        (minutesOf(e) / 60).toLocaleString(locale(), { maximumFractionDigits: 2 }), projectName(e.projectId), e.title, e.note
      ])
    ]
    void attempt(() => window.api.saveText(`${tx('zaman-raporu')}-${toDay(new Date())}.csv`, rows.map((r) => r.map(cell).join(';')).join('\r\n')))
  }

  const blank = (): TimeInput => {
    const now = new Date()
    return {
      workspaceId, projectId: projectId ?? null, taskId: null, title: '', note: '',
      startedAt: new Date(now.getTime() - 3600_000).toISOString(), endedAt: now.toISOString()
    }
  }
  const taskChoices = tasks.filter((t) => draft && (draft.projectId === null || t.projectId === draft.projectId))

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-44"
            value={range}
            onChange={(v) => setRange(v as Range)}
            options={[
              { value: 'week', label: tx('Bu hafta') }, { value: 'month', label: tx('Bu ay') }, { value: 'lastMonth', label: tx('Geçen ay') },
              { value: 'all', label: tx('Tüm zamanlar') }, { value: 'custom', label: tx('Tarih aralığı') }
            ]}
          />
          {range === 'custom' && (
            <>
              <div className="w-40"><DatePicker label={tx('Başlangıç')} value={from} onChange={setFrom} /></div>
              <div className="w-40"><DatePicker label={tx('Bitiş')} value={to} onChange={setTo} /></div>
            </>
          )}
          <span className="flex-1" />
          <Button variant="outline" disabled={!entries.length} onClick={exportCsv}><Download /> {tx('CSV indir')}</Button>
          <Button onClick={() => setDraft(blank())}><Plus /> {tx('Süre ekle')}</Button>
        </div>

        <div className="grid grid-cols-4 gap-3">
          <Tile label={tx('Toplam süre')} value={formatMinutes(total)} />
          <Tile label={tx('Çalışılan gün')} value={days.length} />
          <Tile label={tx('Günlük ortalama')} value={days.length ? formatMinutes(total / days.length) : '—'} />
          <Tile label={tx('İlk çalışma')} value={firstStart ? new Date(firstStart).toLocaleDateString(locale()) : '—'} />
        </div>

        {days.length > 0 && (
          <Card title={tx('Günlere göre')}>
            <div className="flex h-36 items-end gap-0.5 overflow-x-auto">
              {days.map(([day, minutes]) => (
                <div key={day} className="flex h-full min-w-6 max-w-10 flex-1 flex-col items-center justify-end gap-1" title={`${day}: ${formatMinutes(minutes)}`}>
                  <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(2, (minutes / Math.max(...days.map((d) => d[1]))) * 80)}%` }} />
                  <span className="text-[10px] text-muted-foreground">{day.slice(8)}.{day.slice(5, 7)}</span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {entries.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            <Bars title={projectId === undefined ? tx('Projelere göre') : tx('İş paketlerine göre')}
              data={group(entries, projectId === undefined ? (e) => projectName(e.projectId) : phaseName)} />
            <Bars title={tx('Ne üzerinde çalışıldı')} data={group(entries, (e) => e.title).slice(0, 8)} />
          </div>
        )}

        {estimates.length > 0 && (
          <Card title={tx('Tahmin ve gerçekleşen')}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="font-medium">{tx('Görev')}</th><th className="font-medium">{tx('Tahmin')}</th><th className="font-medium">{tx('Gerçekleşen')}</th><th className="font-medium">{tx('Fark')}</th></tr>
              </thead>
              <tbody>
                {estimates.map(({ task, spent }) => {
                  const diff = spent - task.estimateMinutes!
                  return (
                    <tr key={task.id} className="border-t">
                      <td className="max-w-0 truncate py-1.5 pr-2">{task.title}</td>
                      <td>{formatMinutes(task.estimateMinutes!)}</td>
                      <td>{formatMinutes(spent)}</td>
                      <td className={diff > 0 ? 'text-destructive' : ''}>{diff > 0 ? `+${formatMinutes(diff)} ${tx('aşıldı')}` : `${formatMinutes(-diff)} ${tx('kaldı')}`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
        )}

        <Card title={tx('Kayıtlar')}>
          {entries.length === 0 && <p className="text-muted-foreground">{tx('Bu aralıkta kayıt yok. Bir görevde sayacı başlat veya süre ekle.')}</p>}
          <ul aria-label={tx('Kayıtlar')} className="flex flex-col divide-y">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{e.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(e.startedAt)} · {projectName(e.projectId)}{e.note && ` · ${e.note}`}
                  </p>
                </div>
                <span className="font-medium">{e.endedAt ? formatMinutes(minutesOf(e)) : tx('sürüyor')}</span>
                <Button variant="ghost" size="icon" className="size-7" title={tx('Düzenle')} disabled={!e.endedAt} onClick={() => setDraft(e)}><Pencil /></Button>
                <ConfirmButton title={tx('Kayıt silinsin mi?')} description={e.title} onConfirm={async () => {
                  await window.api.time.remove(e.id)
                  await reload()
                }}>
                  <Button variant="ghost" size="icon" className="size-7" title={tx('Sil')}><Trash2 /></Button>
                </ConfirmButton>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('Kaydı düzenle') : tx('Süre ekle')}
        onSubmit={async () => {
          await window.api.time.save(draft!)
          await reload()
        }}
      >
        {draft && (
          <>
            <Field label={tx('Görev')}>
              <Select
                value={String(draft.taskId ?? 0)}
                onChange={(v) => {
                  const task = tasks.find((t) => t.id === Number(v))
                  set(task ? { taskId: task.id, title: task.title, projectId: task.projectId } : { taskId: null })
                }}
                options={[{ value: '0', label: tx('Görevsiz') }, ...taskChoices.map((t) => ({ value: String(t.id), label: t.title }))]}
              />
            </Field>
            <Field label={tx('Ne üzerinde çalıştın')}>
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field group label={tx('Başlangıç')}>
                <DatePicker withTime clearable={false} label={tx('Başlangıç')} value={toLocal(draft.startedAt)} onChange={(v) => set({ startedAt: new Date(v).toISOString() })} />
              </Field>
              <Field group label={tx('Bitiş')}>
                <DatePicker withTime clearable={false} label={tx('Bitiş')} value={draft.endedAt ? toLocal(draft.endedAt) : ''} onChange={(v) => set({ endedAt: new Date(v).toISOString() })} />
              </Field>
            </div>
            <Field label={tx('Not')}>
              <Input value={draft.note} onChange={(e) => set({ note: e.target.value })} />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}

const Tile = ({ label, value }: { label: string; value: ReactNode }) => (
  <div aria-label={`${label}: ${value}`} className="rounded-lg border bg-card p-4">
    <p className="text-muted-foreground">{label}</p>
    <p className="mt-1 truncate text-2xl font-semibold">{value}</p>
  </div>
)
const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
    <h3 className="font-semibold">{title}</h3>
    {children}
  </section>
)
function Bars({ title, data }: { title: string; data: [string, number][] }) {
  const most = Math.max(1, ...data.map((d) => d[1]))
  return (
    <Card title={title}>
      {data.map(([name, minutes]) => (
        <div key={name} className="flex flex-col gap-1" title={`${name}: ${formatMinutes(minutes)}`}>
          <span className="flex gap-2"><span className="min-w-0 flex-1 truncate">{name}</span><span className="font-medium">{formatMinutes(minutes)}</span></span>
          <span className="block h-2 rounded-r bg-primary" style={{ width: `${(minutes / most) * 100}%` }} />
        </div>
      ))}
    </Card>
  )
}
