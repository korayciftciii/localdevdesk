import { useState } from 'react'
import { ArrowDown, ArrowUp, CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Project, Task, WorkPackage } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { TimerButton, useRunning } from '@/components/timer'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { dueLabel } from '@/lib/tasks'
import { formatMinutes, totalMinutes } from '@/lib/time'
import { attempt, cn } from '@/lib/utils'

/** WBS: iş paketi → görev → alt görev, 1.2.3 numaralarıyla. */
export function WorkPlan({ project, onOpen }: { project: Project; onOpen: (taskId: number) => void }) {
  const running = useRunning()
  const [boards, reload] = useList(async () => [await window.api.tasks.board(project.workspaceId)], [project.id])
  const [phases, reloadPhases] = useList(() => window.api.phases.list(project.id), [project.id])
  const [entries] = useList(() => window.api.time.list(project.workspaceId), [project.id, running?.id])
  const [draft, setDraft] = useState<{ id?: number; name: string } | null>(null)

  const board = boards[0]
  if (!board) return null
  const { columns, tasks } = board
  const mine = tasks.filter((t) => t.projectId === project.id && t.parentId === null).sort((a, b) => a.id - b.id)
  const childrenOf = (id: number) => tasks.filter((t) => t.parentId === id).sort((a, b) => a.id - b.id)
  const spentOf = (ids: number[]) => totalMinutes(entries.filter((e) => e.taskId !== null && ids.includes(e.taskId)))
  const withChildren = (t: Task) => [t.id, ...childrenOf(t.id).map((c) => c.id)]

  const add = async (title: string, phaseId: number | null) => {
    await attempt(() => window.api.tasks.save({
      workspaceId: project.workspaceId, projectId: project.id, parentId: null, columnId: columns[0].id, phaseId,
      title, notes: '', priority: 1, dueDate: null, remindAt: null, estimateMinutes: null
    }))
    await reload()
  }

  const row = (task: Task, number: string, depth: number) => {
    const done = task.completedAt !== null
    const spent = spentOf(depth ? [task.id] : withChildren(task))
    return (
      <li key={task.id} className="flex items-center gap-2 border-t py-1.5 pr-2" style={{ paddingLeft: 12 + depth * 28 }}>
        <span className="w-12 shrink-0 text-xs text-muted-foreground">{number}</span>
        {done ? <CheckCircle2 className="size-4 shrink-0 text-primary" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
        <button className={cn('min-w-0 flex-1 truncate text-left hover:text-primary', done && 'text-muted-foreground line-through')} onClick={() => onOpen(task.id)}>
          {task.title}
        </button>
        <span className="w-28 truncate text-xs text-muted-foreground">{columns.find((c) => c.id === task.columnId)?.name}</span>
        <span className="w-28 truncate text-xs text-muted-foreground">{task.dueDate && dueLabel(task.dueDate)}</span>
        <span className="w-36 text-right text-xs" title={tx('Gerçekleşen / tahmin')}>
          {spent ? formatMinutes(spent) : '—'}{task.estimateMinutes ? ` / ${formatMinutes(task.estimateMinutes)}` : ''}
        </span>
        <TimerButton taskId={task.id} />
      </li>
    )
  }

  const section = (phase: WorkPackage | null, index: number) => {
    const items = mine.filter((t) => (phase ? t.phaseId === phase.id : !phases.some((p) => p.id === t.phaseId)))
    // "İş paketsiz" bölümü yalnızca pakete bağlı olmayan görev varsa görünür.
    if (!phase && !items.length) return null
    const number = phase ? String(index + 1) : String(phases.length + 1)
    const done = items.filter((t) => t.completedAt).length
    const spent = spentOf(items.flatMap(withChildren))
    const estimate = items.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
    const name = phase?.name ?? tx('İş paketsiz')
    return (
      <section key={phase?.id ?? 0} aria-label={name} className="rounded-lg border bg-card/50">
        <header className="flex items-center gap-2 px-3 py-2">
          <span className="w-12 text-xs font-semibold">{number}</span>
          <h3 className="min-w-0 flex-1 truncate font-semibold">{name}</h3>
          <span className="text-xs text-muted-foreground">
            {tx('{0}/{1} görev', done, items.length)} · {formatMinutes(spent)}{estimate ? ` / ${formatMinutes(estimate)}` : ''}
          </span>
          {phase && (
            <>
              <Button variant="ghost" size="icon" className="size-7" title={tx('Yukarı taşı')} disabled={index === 0}
                onClick={() => void attempt(() => window.api.phases.shift(phase.id, -1)).then(reloadPhases)}><ArrowUp /></Button>
              <Button variant="ghost" size="icon" className="size-7" title={tx('Aşağı taşı')} disabled={index === phases.length - 1}
                onClick={() => void attempt(() => window.api.phases.shift(phase.id, 1)).then(reloadPhases)}><ArrowDown /></Button>
              <Button variant="ghost" size="icon" className="size-7" title={tx('Düzenle')} onClick={() => setDraft(phase)}><Pencil /></Button>
              <ConfirmButton title={tx('"{0}" silinsin mi?', phase.name)} description={tx('Görevleri silinmez, iş paketsiz kalır.')} onConfirm={async () => {
                await window.api.phases.remove(phase.id)
                await reloadPhases()
                await reload()
              }}>
                <Button variant="ghost" size="icon" className="size-7" title={tx('Sil')}><Trash2 /></Button>
              </ConfirmButton>
            </>
          )}
        </header>
        <ul>
          {items.flatMap((t, i) => [
            row(t, `${number}.${i + 1}`, 0),
            ...childrenOf(t.id).map((c, j) => row(c, `${number}.${i + 1}.${j + 1}`, 1))
          ])}
        </ul>
        <QuickAdd label={tx('{0}: görev ekle', name)} onAdd={(title) => add(title, phase?.id ?? null)} />
      </section>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-3">
        <div className="flex items-center gap-2">
          <p className="flex-1 text-muted-foreground">{tx('Projeyi iş paketlerine böl; her paketin altına görevleri ekle.')}</p>
          <Button onClick={() => setDraft({ name: '' })}><Plus /> {tx('İş paketi ekle')}</Button>
        </div>
        {phases.map(section)}
        {section(null, phases.length)}
      </div>
      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('İş paketini düzenle') : tx('Yeni iş paketi')}
        onSubmit={async () => {
          await window.api.phases.save({ ...draft!, projectId: project.id })
          await reloadPhases()
        }}
      >
        <Field label={tx('İş paketi adı')}>
          <Input autoFocus value={draft?.name ?? ''} placeholder={tx('Analiz, Geliştirme, Canlıya alma...')} onChange={(e) => setDraft({ ...draft!, name: e.target.value })} />
        </Field>
      </FormDialog>
    </div>
  )
}

function QuickAdd({ label, onAdd }: { label: string; onAdd: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  return (
    <form
      className="flex gap-2 border-t p-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        void onAdd(title).then(() => setTitle(''))
      }}
    >
      <Input aria-label={label} placeholder={tx('Görev ekle ve Enter\'a bas...')} value={title} onChange={(e) => setTitle(e.target.value)} />
    </form>
  )
}
