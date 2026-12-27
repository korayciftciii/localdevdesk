import { useState, type ReactNode } from 'react'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import type { Project } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/dialog'
import { PageHeader } from '@/components/page'
import { ProgressBar } from '@/components/progress'
import { TimerButton, useRunning } from '@/components/timer'
import { daysUntil } from '@/lib/date'
import { useList } from '@/lib/hooks'
import { locale, tx } from '@/lib/i18n'
import { dueLabel, isOverdue, progress, withTime } from '@/lib/tasks'
import { dayOf, formatMinutes, totalMinutes } from '@/lib/time'
import { cn, formatDate } from '@/lib/utils'
import { CodeBrowser } from './CodeBrowser'
import { Commands } from './Commands'
import { leave } from '@/lib/docs'
import { Files } from './Files'
import { Notes } from './Notes'
import { Tasks } from './Tasks'
import { TimeReport } from './TimeReport'
import { WorkPlan } from './WorkPlan'

type Tab = 'overview' | 'plan' | 'board' | 'time' | 'docs' | 'code' | 'notes' | 'commands'

export function ProjectDetail({
  project, onBack, onEdit, onRemove
}: {
  project: Project
  onBack: () => void
  onEdit: () => void
  onRemove: () => Promise<void>
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [openTask, setOpenTask] = useState<number>()
  const tabs: [Tab, string][] = [
    ['overview', tx('Genel Bakış')], ['plan', tx('İş Planı')], ['board', tx('Pano')], ['time', tx('Zaman')], ['docs', tx('Dosyalar')], ['code', tx('Kod')], ['notes', tx('Notlar')], ['commands', tx('Komutlar')]
  ]
  // Plan veya genel bakıştan görev açılınca pano sekmesinde detayı gösterilir.
  const open = (taskId: number) => {
    setOpenTask(taskId)
    setTab('board')
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Button variant="ghost" size="icon" title={tx('Geri')} onClick={() => leave(onBack)}><ArrowLeft /></Button>
            {project.name}
          </span>
        }
        subtitle={project.description}
      >
        <Button variant="ghost" size="icon" title={tx('Düzenle')} onClick={onEdit}><Pencil /></Button>
        <ConfirmButton title={tx('"{0}" silinsin mi?', project.name)} description={tx('Projenin dokümanları silinir. Notlar ve sunucular workspace\'te kalır.')} onConfirm={onRemove}>
          <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
        </ConfirmButton>
      </PageHeader>
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b px-4 py-1.5">
        {tabs.map(([id, label]) => (
          <Button key={id} size="sm" variant="ghost" className={cn('shrink-0', tab === id && 'bg-accent')} onClick={() => leave(() => {
            setOpenTask(undefined)
            setTab(id)
          })}>
            {label}
          </Button>
        ))}
      </nav>
      <div className="min-h-0 flex-1">
        {tab === 'overview' ? (
          <Overview project={project} onOpen={open} onTab={setTab} />
        ) : tab === 'plan' ? (
          <WorkPlan project={project} onOpen={open} />
        ) : tab === 'board' ? (
          <Tasks key={openTask ?? 0} workspaceId={project.workspaceId} projectId={project.id} initialTaskId={openTask} />
        ) : tab === 'time' ? (
          <TimeReport workspaceId={project.workspaceId} projectId={project.id} />
        ) : tab === 'docs' ? (
          <Files projectId={project.id} />
        ) : tab === 'code' ? (
          <CodeBrowser projectId={project.id} />
        ) : tab === 'commands' ? (
          <Commands workspaceId={project.workspaceId} projectId={project.id} />
        ) : (
          <Notes workspaceId={project.workspaceId} projectId={project.id} />
        )}
      </div>
    </div>
  )
}

function Overview({ project, onOpen, onTab }: { project: Project; onOpen: (id: number) => void; onTab: (tab: Tab) => void }) {
  const running = useRunning()
  const [boards] = useList(async () => [await window.api.tasks.board(project.workspaceId)], [project.id])
  const [entries] = useList(() => window.api.time.list(project.workspaceId), [project.id, running?.id])
  const tasks = (boards[0]?.tasks ?? []).filter((t) => t.projectId === project.id)
  const done = progress(boards[0]?.tasks ?? [], project.id)
  const mine = entries.filter((e) => e.projectId === project.id)
  const openTasks = tasks.filter((t) => !t.completedAt)
  const overdue = openTasks.filter(isOverdue)
  const next = openTasks.filter((t) => t.dueDate).sort((a, b) => withTime(a.dueDate!).localeCompare(withTime(b.dueDate!))).slice(0, 6)
  const estimate = tasks.filter((t) => t.parentId === null).reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
  const firstWork = mine.map(dayOf).sort()[0]
  const day = (value: string) => new Date(`${value}T00:00`).toLocaleDateString(locale(), { dateStyle: 'medium' })
  const left = project.targetDate ? daysUntil(project.targetDate) : null

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="grid grid-cols-4 gap-3">
          <Tile label={tx('İlerleme')} value={`%${done.percent}`} detail={done.total ? tx('{0}/{1} görev', done.done, done.total) : tx('görev yok')}>
            <ProgressBar label={tx('{0} ilerlemesi', project.name)} percent={done.percent} />
          </Tile>
          <Tile label={tx('Harcanan süre')} value={formatMinutes(totalMinutes(mine))} detail={estimate ? `${tx('Tahmin')}: ${formatMinutes(estimate)}` : ''} />
          <Tile label={tx('Başlangıç')} value={project.startDate ? day(project.startDate) : '—'} detail={firstWork ? `${tx('İlk çalışma')}: ${day(firstWork)}` : ''} />
          <Tile
            label={tx('Hedef tarihi')}
            value={project.targetDate ? day(project.targetDate) : '—'}
            detail={left === null || done.percent === 100 ? '' : left < 0 ? tx('{0} gün geçti', -left) : tx('{0} gün kaldı', left)}
            alert={left !== null && left < 0 && done.percent < 100}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Card title={tx('Sıradaki işler')} action={<Button size="sm" variant="ghost" onClick={() => onTab('plan')}>{tx('İş Planı')}</Button>}>
            {overdue.length > 0 && <p className="text-destructive">{tx('{0} görev gecikmiş', overdue.length)}</p>}
            {next.length === 0 && <p className="text-muted-foreground">{tx('Yaklaşan son tarih yok.')}</p>}
            {next.map((t) => (
              <div key={t.id} className="flex items-center gap-2">
                <button className="min-w-0 flex-1 text-left hover:text-primary" onClick={() => onOpen(t.id)}>
                  <span className="block truncate">{t.title}</span>
                  <span className={cn('block text-xs', isOverdue(t) ? 'text-destructive' : 'text-muted-foreground')}>{dueLabel(t.dueDate!)}</span>
                </button>
                <TimerButton taskId={t.id} />
              </div>
            ))}
          </Card>
          <Card title={tx('Son çalışmalar')} action={<Button size="sm" variant="ghost" onClick={() => onTab('time')}>{tx('Rapor')}</Button>}>
            {mine.length === 0 && <p className="text-muted-foreground">{tx('Henüz çalışma kaydı yok.')}</p>}
            {mine.slice(0, 6).map((e) => (
              <div key={e.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{e.title}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(e.startedAt)}</p>
                </div>
                <span className="text-xs font-medium">{e.endedAt ? formatMinutes(totalMinutes([e])) : tx('sürüyor')}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}

function Tile({ label, value, detail, alert, children }: { label: string; value: string; detail: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div aria-label={`${label}: ${value}`} className="flex flex-col gap-1 rounded-lg border bg-card p-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-2xl font-semibold">{value}</span>
      <span className={cn('text-xs', alert ? 'text-destructive' : 'text-muted-foreground')}>{detail}</span>
      {children}
    </div>
  )
}
const Card = ({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
    <header className="flex items-center">
      <h3 className="flex-1 font-semibold">{title}</h3>
      {action}
    </header>
    {children}
  </section>
)
