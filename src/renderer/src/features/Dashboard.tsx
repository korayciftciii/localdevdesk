import { useState, type ReactNode } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, CreditCard, ListTodo, MessageSquare } from 'lucide-react'
import type { AppView, Workspace } from '@shared/types'
import { Select } from '@/components/ui/select'
import { PageHeader } from '@/components/page'
import { ProgressBar } from '@/components/progress'
import { daysUntil, toDay } from '@/lib/date'
import { useList } from '@/lib/hooks'
import { dueLabel, isOverdue, progress, withTime } from '@/lib/tasks'
import { cn, formatDate } from '@/lib/utils'
import { tx, locale } from '@/lib/i18n'

async function load(workspaces: Workspace[], scope: string) {
  const chosen = scope === 'all' ? workspaces : workspaces.filter((w) => String(w.id) === scope)
  const id = scope === 'all' ? null : Number(scope)
  const perWorkspace = await Promise.all(
    chosen.map(async (w) => ({
      workspace: w,
      ...(await window.api.tasks.board(w.id)),
      projects: await window.api.projects.list(w.id),
      subscriptions: await window.api.subscriptions.list(w.id)
    }))
  )
  const [calendar, files, extra] = await Promise.all([
    window.api.calendar.list(id), window.api.files.all(id), window.api.dashboard.extra(id)
  ])
  return { perWorkspace, calendar, files, extra }
}

export function Dashboard({
  workspaces, currentId, onGo
}: {
  workspaces: Workspace[]
  currentId: number
  onGo: (view: AppView | 'projects' | 'files' | 'servers' | 'notes' | 'links', workspaceId: number, itemId?: number) => void
}) {
  const [scope, setScope] = useState(String(currentId))
  const [loaded] = useList(async () => [await load(workspaces, scope)], [scope, workspaces.length])
  const data = loaded[0]
  const home = scope === 'all' ? currentId : Number(scope)

  const header = (
    <PageHeader title="Dashboard" subtitle={tx('Ne oluyor, ne bitiyor')}>
      <Select className="w-52" value={scope} onChange={setScope}
        options={[{ value: 'all', label: tx('Tüm workspace\'ler') }, ...workspaces.map((w) => ({ value: String(w.id), label: w.name, color: w.color }))]} />
    </PageHeader>
  )
  if (!data) return header

  const { perWorkspace, calendar, files, extra } = data
  const tasks = perWorkspace.flatMap((w) => w.tasks)
  const openTasks = tasks.filter((t) => !t.completedAt)
  const overdue = openTasks.filter(isOverdue)
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const doneThisWeek = tasks.filter((t) => t.completedAt && t.completedAt >= weekAgo)
  const dueSoon = openTasks
    .filter((t) => t.dueDate && new Date(withTime(t.dueDate)).getTime() < Date.now() + 7 * 86_400_000)
    .sort((a, b) => withTime(a.dueDate!).localeCompare(withTime(b.dueDate!)))

  const today = toDay(new Date())
  const events = calendar
    .filter((c) => c.kind === 'event' && toDay(new Date(c.startAt)) >= today)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, 5)

  const subscriptions = perWorkspace.flatMap((w) => w.subscriptions)
  const renewals = subscriptions.filter((s) => daysUntil(s.renewsOn) <= 30).sort((a, b) => a.renewsOn.localeCompare(b.renewsOn))
  const monthly = new Map<string, number>()
  for (const s of subscriptions) {
    if (s.cycle !== 'once') monthly.set(s.currency, (monthly.get(s.currency) ?? 0) + (s.cycle === 'yearly' ? s.amount / 12 : s.amount))
  }

  // Aynı adlı sütunlar (farklı workspace'lerde) tek satırda toplanır.
  const byColumn = new Map<string, number>()
  for (const w of perWorkspace) {
    for (const c of w.columns) byColumn.set(c.name, (byColumn.get(c.name) ?? 0) + w.tasks.filter((t) => t.columnId === c.id).length)
  }
  const most = Math.max(1, ...byColumn.values())

  const projects = perWorkspace.flatMap((w) =>
    w.projects.map((p) => ({ ...p, workspace: w.workspace.name, ...progress(w.tasks, p.id) }))
  )

  const counts: [string, number, Parameters<typeof onGo>[0]][] = [
    [tx('Proje'), extra.counts.projects, 'projects'], [tx('Dosya'), files.length, 'files'], [tx('Sunucu'), extra.counts.servers, 'servers'],
    [tx('Not'), extra.counts.notes, 'notes'], [tx('Web sitesi'), extra.counts.links, 'links']
  ]

  return (
    <div className="flex h-full flex-col">
      {header}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4">
          <div className="grid grid-cols-4 gap-3">
            <Stat label={tx('Açık görev')} value={openTasks.length} icon={<ListTodo />} onClick={() => onGo('tasks', home)} />
            <Stat label={tx('Geciken görev')} value={overdue.length} icon={<AlertTriangle />} alert={overdue.length > 0} onClick={() => onGo('tasks', home)} />
            <Stat label={tx('Son 7 günde biten')} value={doneThisWeek.length} icon={<CheckCircle2 />} onClick={() => onGo('tasks', home)} />
            <Stat
              label={tx('Aylık abonelik')}
              value={[...monthly].map(([currency, v]) => v.toLocaleString(locale(), { style: 'currency', currency, maximumFractionDigits: 0 })).join(' + ') || '—'}
              icon={<CreditCard />}
              onClick={() => onGo('subscriptions', home)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Card title={tx('Proje ilerlemesi')}>
              {projects.length === 0 && <Muted>{tx('Henüz proje yok.')}</Muted>}
              {projects.map((p) => (
                <button key={p.id} className="flex flex-col gap-1 text-left" onClick={() => onGo('projects', p.workspaceId)}>
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate">{p.name}{scope === 'all' && <span className="text-muted-foreground">  · {p.workspace}</span>}</span>
                    <span className="text-xs text-muted-foreground">{p.total ? tx('{0}/{1} görev', p.done, p.total) : tx('görev yok')}</span>
                    <span className="w-10 text-right font-medium">%{p.percent}</span>
                  </span>
                  <ProgressBar label={tx('{0} ilerlemesi', p.name)} percent={p.percent} />
                </button>
              ))}
            </Card>

            <Card title={tx('Görev dağılımı')}>
              {[...byColumn].map(([name, count]) => (
                <div key={name} className="flex items-center gap-3" title={tx('{0}: {1} görev', name, count)}>
                  <span className="w-28 truncate text-muted-foreground">{name}</span>
                  <span className="h-4 flex-1">
                    <span className="block h-full rounded-r bg-primary" style={{ width: `${(count / most) * 100}%` }} />
                  </span>
                  <span className="w-8 text-right font-medium">{count}</span>
                </div>
              ))}
              <Muted>{tx('Alt görevler dahil.')}</Muted>
            </Card>

            <Card title={tx('Geciken ve bu hafta bitmesi gerekenler')}>
              {dueSoon.length === 0 && <Muted>{tx('Yaklaşan son tarih yok.')}</Muted>}
              {dueSoon.slice(0, 8).map((t) => (
                <Row key={t.id} title={t.title} detail={dueLabel(t.dueDate!) + (isOverdue(t) ? ' · ' + tx('gecikti') : '')} alert={isOverdue(t)}
                  onClick={() => onGo('tasks', t.workspaceId, t.id)} />
              ))}
            </Card>

            <Card title={tx('Son hareketler')}>
              {extra.activity.length === 0 && <Muted>{tx('Henüz hareket yok.')}</Muted>}
              {extra.activity.map((a, i) => (
                <Row
                  key={i}
                  icon={a.kind === 'completed' ? <CheckCircle2 className="text-primary" /> : <MessageSquare />}
                  title={a.title}
                  detail={`${a.kind === 'completed' ? tx('Tamamlandı') : a.text} · ${formatDate(a.at)}`}
                  onClick={() => onGo('tasks', a.workspaceId, a.taskId)}
                />
              ))}
            </Card>

            <Card title={tx('Yaklaşan etkinlikler')}>
              {events.length === 0 && <Muted>{tx('Yaklaşan etkinlik yok.')}</Muted>}
              {events.map((e) => (
                <Row key={e.id} icon={<CalendarClock />} title={e.title} detail={formatDate(e.startAt)} onClick={() => onGo('calendar', e.workspaceId)} />
              ))}
            </Card>

            <Card title={tx('30 gün içindeki yenilemeler')}>
              {renewals.length === 0 && <Muted>{tx('Yaklaşan yenileme yok.')}</Muted>}
              {renewals.map((s) => {
                const days = daysUntil(s.renewsOn)
                return (
                  <Row key={s.id} icon={<CreditCard />} title={s.name} alert={days < 0}
                    detail={days < 0 ? tx('{0} gün geçti', -days) : days === 0 ? tx('Bugün') : tx('{0} gün kaldı', days)}
                    onClick={() => onGo('subscriptions', s.workspaceId)} />
                )
              })}
            </Card>
          </div>

          <div className="grid grid-cols-5 gap-3">
            {counts.map(([label, value, view]) => (
              <Stat key={label} label={label} value={value} onClick={() => onGo(view, home)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, icon, alert, onClick }: { label: string; value: ReactNode; icon?: ReactNode; alert?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={`${label}: ${value}`} className="rounded-lg border bg-card p-4 text-left hover:border-primary/60">
      <span className="flex items-center gap-2 text-muted-foreground [&_svg]:size-4">
        <span className="flex-1">{label}</span>
        <span className={cn(alert && 'text-destructive')}>{icon}</span>
      </span>
      <span className="mt-1 block truncate text-2xl font-semibold">{value}</span>
    </button>
  )
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
    <h2 className="font-semibold">{title}</h2>
    {children}
  </section>
)
const Muted = ({ children }: { children: ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>

function Row({ icon, title, detail, alert, onClick }: { icon?: ReactNode; title: string; detail: string; alert?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-start gap-2 text-left hover:text-primary [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">
      {alert ? <AlertTriangle className="text-destructive" /> : icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{title}</span>
        <span className={cn('block truncate text-xs', alert ? 'text-destructive' : 'text-muted-foreground')}>{detail}</span>
      </span>
    </button>
  )
}
