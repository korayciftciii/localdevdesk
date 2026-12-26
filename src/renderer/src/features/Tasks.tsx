import { useState, type DragEvent } from 'react'
import { DropdownMenu } from 'radix-ui'
import {
  ArrowLeft, ArrowRight, Bell, CalendarDays, CheckCircle2, ListTodo, ListTree, MessageSquare, MoreVertical, Paperclip,
  Pencil, Plus, Trash2
} from 'lucide-react'
import type { Task, TaskColumn, TaskInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { dueLabel, isOverdue, PRIORITIES, withDue, withTime } from '@/lib/tasks'
import { attempt, cn } from '@/lib/utils'
import { TaskDetail } from './TaskDetail'
import { tx } from '@/lib/i18n'

const DRAG = 'application/x-task'
const menuItem = 'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent data-disabled:opacity-40 [&_svg]:size-4'

/** projectId verilirse yalnızca o projenin görevleri gösterilir. */
export function Tasks({ workspaceId, projectId, initialTaskId }: { workspaceId: number; projectId?: number; initialTaskId?: number }) {
  const [boards, reload] = useList(async () => [await window.api.tasks.board(workspaceId)], [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [openId, setOpenId] = useState(initialTaskId)
  const [draft, setDraft] = useState<TaskInput | null>(null)
  const [columnDraft, setColumnDraft] = useState<{ id?: number; name: string; isDone: boolean } | null>(null)
  const [removing, setRemoving] = useState<TaskColumn>()
  const [filter, setFilter] = useState('all')
  const [over, setOver] = useState<number>()
  const set = (patch: Partial<TaskInput>) => setDraft((d) => d && { ...d, ...patch })

  const board = boards[0]
  if (!board) return null
  const { columns, tasks } = board

  const open = tasks.find((t) => t.id === openId)
  if (open) {
    return (
      <TaskDetail
        key={open.id}
        task={open}
        tasks={tasks}
        columns={columns}
        projects={projects}
        onOpen={setOpenId}
        onBack={() => setOpenId(open.parentId ?? undefined)}
        reload={reload}
      />
    )
  }

  const scope = projectId ?? (filter === 'all' ? undefined : Number(filter))
  // Panoda yalnızca ana görevler; alt görevler kartta sayı olarak görünür.
  const shown = tasks.filter((t) => t.parentId === null && (scope === undefined || t.projectId === scope))
  const blank = (columnId: number): TaskInput => ({
    workspaceId, projectId: scope ?? null, parentId: null, columnId, title: '', notes: '', priority: 1, dueDate: null, remindAt: null, phaseId: null, estimateMinutes: null
  })
  const projectOptions = projects.map((p) => ({ value: String(p.id), label: p.name }))

  const act = async (fn: () => Promise<unknown>) => {
    await attempt(fn)
    await reload()
  }
  const drop = (e: DragEvent, columnId: number) => {
    e.preventDefault()
    setOver(undefined)
    const id = Number(e.dataTransfer.getData(DRAG))
    if (id) void act(() => window.api.tasks.move(id, columnId))
  }

  return (
    <div className="flex h-full flex-col">
      {projectId === undefined && (
        <PageHeader title={tx('Görevler')} subtitle={tx('Kartları sütunlar arasında sürükle')}>
          <Select className="w-48" value={filter} onChange={setFilter} options={[{ value: 'all', label: tx('Tüm projeler') }, ...projectOptions]} />
          <Button onClick={() => setDraft(blank(columns[0].id))}><Plus /> {tx('Yeni görev')}</Button>
        </PageHeader>
      )}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
        {columns.map((column, index) => {
          const items = shown.filter((t) => t.columnId === column.id)
          return (
            <section
              key={column.id}
              aria-label={column.name}
              className={cn('flex min-h-0 w-72 shrink-0 flex-col rounded-lg border bg-card/50', over === column.id && 'border-primary')}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG)) return
                e.preventDefault()
                setOver(column.id)
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(undefined)}
              onDrop={(e) => drop(e, column.id)}
            >
              <header className="flex items-center gap-2 py-2 pl-3 pr-1">
                {column.isDone && <CheckCircle2 aria-label={tx('Tamamlanmış sütunu')} className="size-4 shrink-0 text-primary" />}
                <h2 className="truncate font-medium">{column.name}</h2>
                <span className="text-muted-foreground">{items.length}</span>
                <Button variant="ghost" size="icon" className="ml-auto" title={tx('{0}: görev ekle', column.name)} onClick={() => setDraft(blank(column.id))}>
                  <Plus />
                </Button>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <Button variant="ghost" size="icon" title={tx('{0}: sütun seçenekleri', column.name)}><MoreVertical /></Button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end" className="z-50 min-w-44 rounded-md border bg-popover p-1 shadow-xl">
                      <DropdownMenu.Item className={menuItem} onSelect={() => setColumnDraft(column)}><Pencil /> {tx('Düzenle')}</DropdownMenu.Item>
                      <DropdownMenu.Item className={menuItem} disabled={index === 0} onSelect={() => void act(() => window.api.columns.shift(column.id, -1))}>
                        <ArrowLeft /> {tx('Sola taşı')}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item className={menuItem} disabled={index === columns.length - 1} onSelect={() => void act(() => window.api.columns.shift(column.id, 1))}>
                        <ArrowRight /> {tx('Sağa taşı')}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item className={menuItem} disabled={columns.length === 1} onSelect={() => setRemoving(column)}><Trash2 /> {tx('Sütunu sil')}</DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </header>
              <ul className="flex flex-1 flex-col gap-2 overflow-y-auto p-2 pt-0">
                {items.map((t) => (
                  <li key={t.id}>
                    <TaskCard
                      task={t}
                      subtasks={tasks.filter((s) => s.parentId === t.id)}
                      project={projects.find((p) => p.id === t.projectId)?.name}
                      onOpen={() => setOpenId(t.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <Button variant="outline" className="shrink-0 border-dashed" onClick={() => setColumnDraft({ name: '', isDone: false })}>
          <Plus /> {tx('Sütun ekle')}
        </Button>
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={tx('Yeni görev')}
        onSubmit={async () => {
          const id = await window.api.tasks.save(draft!)
          await reload()
          // Açıklama, dosya, alt görev ve yorum için detay sayfası açılır.
          setOpenId(id)
        }}
      >
        {draft && (
          <>
            <Field label={tx('Başlık')}>
              <Input autoFocus value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tx('Sütun')}>
                <Select value={String(draft.columnId)} onChange={(v) => set({ columnId: Number(v) })} options={columns.map((c) => ({ value: String(c.id), label: c.name }))} />
              </Field>
              <Field label={tx('Öncelik')}>
                <Select value={String(draft.priority)} onChange={(v) => set({ priority: Number(v) })} options={PRIORITIES} />
              </Field>
              <Field label={tx('Proje')}>
                <Select value={String(draft.projectId ?? 0)} onChange={(v) => set({ projectId: Number(v) || null })} options={[{ value: '0', label: tx('Projesiz') }, ...projectOptions]} />
              </Field>
              <Field group label={tx('Son tarih ve saat')}>
                <DatePicker withTime label={tx('Son tarih ve saat')} value={draft.dueDate ? withTime(draft.dueDate) : ''} onChange={(v) => setDraft((d) => d && withDue(d, v))} />
              </Field>
            </div>
          </>
        )}
      </FormDialog>

      <FormDialog
        open={columnDraft !== null}
        onClose={() => setColumnDraft(null)}
        title={columnDraft?.id ? tx('Sütunu düzenle') : tx('Yeni sütun')}
        onSubmit={async () => {
          await window.api.columns.save({ ...columnDraft!, workspaceId })
          await reload()
        }}
      >
        {columnDraft && (
          <>
            <Field label={tx('Sütun adı')}>
              <Input autoFocus value={columnDraft.name} placeholder="In prod" onChange={(e) => setColumnDraft({ ...columnDraft, name: e.target.value })} />
            </Field>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox checked={columnDraft.isDone} onCheckedChange={(checked) => setColumnDraft({ ...columnDraft, isDone: checked === true })} />
              {tx('Bu sütundaki görevler tamamlanmış sayılsın')}
            </label>
          </>
        )}
      </FormDialog>

      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(next) => !next && setRemoving(undefined)}
        title={tx('"{0}" sütunu silinsin mi?', removing?.name)}
        description={tx('İçindeki görevler silinmez, yandaki sütuna taşınır.')}
        onConfirm={async () => {
          await window.api.columns.remove(removing!.id)
          await reload()
        }}
      />
    </div>
  )
}

function TaskCard({ task, subtasks, project, onOpen }: { task: Task; subtasks: Task[]; project?: string; onOpen: () => void }) {
  const done = task.completedAt !== null
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData(DRAG, String(task.id))}
      onClick={onOpen}
      className="flex w-full flex-col gap-1.5 rounded-md border bg-card p-3 text-left hover:border-primary/60"
    >
      <span className={cn('flex items-start gap-2 font-medium', done && 'text-muted-foreground line-through')}>
        <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: PRIORITIES[task.priority]?.color }} />
        {task.title}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
        {project && <span className="flex items-center gap-1"><ListTodo className="size-3" />{project}</span>}
        {task.dueDate && (
          <span className={cn('flex items-center gap-1', isOverdue(task) && 'text-destructive')}>
            <CalendarDays className="size-3" />{dueLabel(task.dueDate)}{isOverdue(task) && ' · ' + tx('gecikti')}
          </span>
        )}
        {subtasks.length > 0 && (
          <span className="flex items-center gap-1" title={tx('Alt görevler')}><ListTree className="size-3" />{subtasks.filter((s) => s.completedAt).length}/{subtasks.length}</span>
        )}
        {task.commentCount > 0 && <span className="flex items-center gap-1" title={tx('Yorumlar')}><MessageSquare className="size-3" />{task.commentCount}</span>}
        {task.files.length > 0 && <span className="flex items-center gap-1" title={tx('Dosyalar')}><Paperclip className="size-3" />{task.files.length}</span>}
        {task.remindAt && !done && <Bell aria-label={tx('Hatırlatma var')} className="size-3" />}
      </span>
    </button>
  )
}
