import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Download, ExternalLink, Paperclip, Plus, Trash2, X, Eye } from 'lucide-react'
import type { Profile, Project, Task, TaskColumn, TaskInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ProgressBar } from '@/components/progress'
import { TimerButton, useRunning } from '@/components/timer'
import { formatMinutes, totalMinutes } from '@/lib/time'
import { useList } from '@/lib/hooks'
import { PRIORITIES, reminderInput, withDue, withTime } from '@/lib/tasks'
import { attempt, cn, formatDate, formatSize } from '@/lib/utils'
import { Avatar } from './Profile'
import { openDocument } from '@/lib/docs'
import { tx } from '@/lib/i18n'

export function TaskDetail({
  task, tasks, columns, projects, onOpen, onBack, reload
}: {
  task: Task
  tasks: Task[]
  columns: TaskColumn[]
  projects: Project[]
  onOpen: (id: number) => void
  onBack: () => void
  reload: () => Promise<void>
}) {
  const [draft, setDraft] = useState<TaskInput>(() => {
    const { files: _f, completedAt: _c, commentCount: _n, ...input } = task
    return input
  })
  const pending = useRef<TaskInput | null>(null)
  const timer = useRef<number>(undefined)
  const [subtitle, setSubtitle] = useState('')
  const [comment, setComment] = useState('')
  const [comments, reloadComments] = useList(() => window.api.comments.list(task.id), [task.id])
  const [profiles] = useList(async () => [await window.api.profile.get()], [])
  const profile: Profile | undefined = profiles[0]

  const parent = tasks.find((t) => t.id === task.parentId)
  const subtasks = tasks.filter((t) => t.parentId === task.id).sort((a, b) => a.id - b.id)
  const doneSubs = subtasks.filter((t) => t.completedAt).length
  const doneColumn = columns.find((c) => c.isDone)

  const act = async (fn: () => Promise<unknown>) => {
    await attempt(fn)
    await reload()
  }

  // Değişiklikler kendiliğinden kaydedilir.
  const flush = () => {
    window.clearTimeout(timer.current)
    const value = pending.current
    if (!value) return
    pending.current = null
    void act(() => window.api.tasks.save(value))
  }
  const change = (next: TaskInput) => {
    setDraft(next)
    window.clearTimeout(timer.current)
    if (!next.title.trim()) return
    pending.current = next
    timer.current = window.setTimeout(flush, 600)
  }
  const set = (patch: Partial<TaskInput>) => change({ ...draft, ...patch })
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  const addSubtask = async (e: FormEvent) => {
    e.preventDefault()
    if (!subtitle.trim()) return
    await act(() => window.api.tasks.save({
      workspaceId: task.workspaceId, projectId: task.projectId, parentId: task.id, columnId: columns[0].id,
      title: subtitle, notes: '', priority: 1, dueDate: null, remindAt: null, phaseId: null, estimateMinutes: null
    }))
    setSubtitle('')
  }
  const addComment = async (e: FormEvent) => {
    e.preventDefault()
    if (!comment.trim()) return
    if (await attempt(() => window.api.comments.add(task.id, comment))) setComment('')
    await reloadComments()
    await reload()
  }

  const running = useRunning()
  const [entries] = useList(() => window.api.time.list(task.workspaceId), [task.id, running?.id])
  const spent = totalMinutes(entries.filter((e) => e.taskId === task.id))
  const [phases] = useList(async () => (draft.projectId ? window.api.phases.list(draft.projectId) : []), [draft.projectId])
  const addFiles = (files: File[]) => void act(() => window.api.tasks.addFiles(task.id, files))

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Button variant="ghost" size="icon" title={tx('Geri')} onClick={onBack}><ArrowLeft /></Button>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {parent ? tx('Alt görev · {0}', parent.title) : tx('Görev')}
        </span>
        <ConfirmButton
          title={tx('Görev silinsin mi?')}
          description={subtasks.length ? tx('{0} alt görevi de silinir.', subtasks.length) : task.title}
          onConfirm={async () => {
            window.clearTimeout(timer.current)
            pending.current = null
            await window.api.tasks.remove(task.id)
            onBack()
            await reload()
          }}
        >
          <Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> {tx('Sil')}</Button>
        </ConfirmButton>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto p-6">
          <div className="flex flex-col gap-3">
            <Input aria-label={tx('Başlık')} className="h-11 text-lg font-semibold" value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            <Textarea aria-label={tx('Açıklama')} className="min-h-28" placeholder={tx('Açıklama...')} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>

          {task.parentId === null && (
            <Section title={tx('Alt görevler{0}', subtasks.length ? ` · ${doneSubs}/${subtasks.length}` : '')}>
              {subtasks.length > 0 && <ProgressBar label={tx('Alt görev ilerlemesi')} percent={Math.round((doneSubs / subtasks.length) * 100)} />}
              <ul className="flex flex-col gap-1">
                {subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-md border px-3 py-1.5">
                    <Checkbox
                      aria-label={tx('{0} tamamlandı', s.title)}
                      checked={s.completedAt !== null}
                      disabled={!doneColumn}
                      onCheckedChange={(checked) => void act(() => window.api.tasks.move(s.id, checked === true ? doneColumn!.id : columns[0].id))}
                    />
                    <button className={cn('min-w-0 flex-1 truncate text-left hover:text-primary', s.completedAt && 'text-muted-foreground line-through')} onClick={() => onOpen(s.id)}>
                      {s.title}
                    </button>
                    <span className="text-xs text-muted-foreground">{columns.find((c) => c.id === s.columnId)?.name}</span>
                  </li>
                ))}
              </ul>
              <form onSubmit={addSubtask} className="flex gap-2">
                <Input placeholder={tx('Alt görev ekle...')} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
                <Button type="submit" variant="secondary" title={tx('Alt görevi ekle')}><Plus /></Button>
              </form>
            </Section>
          )}

          <Section title={tx('Dosyalar')}>
            <div
              className="flex flex-col gap-1"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const files = [...e.dataTransfer.files]
                if (files.length) addFiles(files)
              }}
            >
              {task.files.map((f) => (
                <div key={f.id} className="flex items-center gap-1 rounded-md border py-1 pl-3 pr-1">
                  <span className="min-w-0 flex-1 truncate" title={f.name}>{f.name}</span>
                  <span className="text-xs text-muted-foreground">{formatSize(f.size)}</span>
                  <Button variant="ghost" size="icon" className="size-7" title={tx('Aç')} onClick={() => openDocument({ ...f, attachment: true })}><Eye /></Button>
                  <Button variant="ghost" size="icon" className="size-7" title={tx('Başka programda aç')} onClick={() => void attempt(() => window.api.tasks.openFile(f.id))}><ExternalLink /></Button>
                  <Button variant="ghost" size="icon" className="size-7" title={tx('Dosyayı indir')} onClick={() => void attempt(() => window.api.tasks.exportFile(f.id))}><Download /></Button>
                  <ConfirmButton title={tx('Dosya silinsin mi?')} description={f.name} onConfirm={async () => {
                    await window.api.tasks.removeFile(f.id)
                    await reload()
                  }}>
                    <Button variant="ghost" size="icon" className="size-7" title={tx('Dosyayı kaldır')}><X /></Button>
                  </ConfirmButton>
                </div>
              ))}
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed py-3 text-muted-foreground hover:border-primary/60">
                <Paperclip className="size-4" /> {tx('Dosya ekle veya buraya sürükle')}
                <input type="file" multiple className="hidden" onChange={(e) => {
                  const files = [...(e.target.files ?? [])]
                  e.target.value = ''
                  if (files.length) addFiles(files)
                }} />
              </label>
            </div>
          </Section>

          <Section title={tx('Yorumlar')}>
            <ul aria-label={tx('Yorum listesi')} className="flex flex-col gap-3">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar photo={profile?.photo} />
                  <div className="min-w-0 flex-1 rounded-md border bg-card px-3 py-2">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{profile?.name || tx('Ben')}</span>
                      {formatDate(c.createdAt)}
                      <ConfirmButton title={tx('Yorum silinsin mi?')} description={c.body.slice(0, 200)} onConfirm={async () => {
                        await window.api.comments.remove(c.id)
                        await reloadComments()
                        await reload()
                      }}>
                        <button className="ml-auto hover:text-destructive" title={tx('Yorumu sil')}><Trash2 className="size-3.5" /></button>
                      </ConfirmButton>
                    </div>
                    <p className="select-text whitespace-pre-wrap break-words">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <form onSubmit={addComment} className="flex flex-col gap-2">
              <Textarea placeholder={tx('Yorum yaz... (Ctrl+Enter gönderir)')} value={comment} onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.ctrlKey && e.key === 'Enter' && void addComment(e)} />
              <Button type="submit" className="self-end" disabled={!comment.trim()}>{tx('Yorum ekle')}</Button>
            </form>
          </Section>
        </div>

        <aside aria-label={tx('Görev bilgileri')} className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l p-4">
          <div className="flex items-center gap-2">
            <TimerButton label taskId={task.id} />
            <span className="ml-auto text-xs text-muted-foreground">{tx('Toplam')}: {formatMinutes(spent)}</span>
          </div>
          <Field label={tx('Tahmini süre (saat)')}>
            <Input type="number" min={0} step={0.5} value={draft.estimateMinutes === null ? '' : draft.estimateMinutes / 60}
              onChange={(e) => set({ estimateMinutes: e.target.value ? Math.round(Number(e.target.value) * 60) : null })} />
          </Field>
          {task.parentId === null && phases.length > 0 && (
            <Field label={tx('İş paketi')}>
              <Select value={String(draft.phaseId ?? 0)} onChange={(v) => set({ phaseId: Number(v) || null })}
                options={[{ value: '0', label: tx('İş paketsiz') }, ...phases.map((p) => ({ value: String(p.id), label: p.name }))]} />
            </Field>
          )}
          <Field label={tx('Durum')}>
            <Select value={String(draft.columnId)} onChange={(v) => set({ columnId: Number(v) })} options={columns.map((c) => ({ value: String(c.id), label: c.name }))} />
          </Field>
          <Field label={tx('Öncelik')}>
            <Select value={String(draft.priority)} onChange={(v) => set({ priority: Number(v) })} options={PRIORITIES} />
          </Field>
          {task.parentId === null && (
            <Field label={tx('Proje')}>
              <Select value={String(draft.projectId ?? 0)} onChange={(v) => set({ projectId: Number(v) || null, phaseId: null })}
                options={[{ value: '0', label: tx('Projesiz') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]} />
            </Field>
          )}
          <Field group label={tx('Son tarih ve saat')}>
            <DatePicker withTime label={tx('Son tarih ve saat')} value={draft.dueDate ? withTime(draft.dueDate) : ''} onChange={(v) => change(withDue(draft, v))} />
          </Field>
          <Field group label={tx('Hatırlat (Windows bildirimi)')}>
            <DatePicker withTime label={tx('Hatırlat')} value={reminderInput(draft.remindAt)} onChange={(v) => set({ remindAt: v ? new Date(v).toISOString() : null })} />
          </Field>
          <p className="text-xs text-muted-foreground">{tx('Değişiklikler otomatik kaydedilir.')}</p>
        </aside>
      </div>
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h3 className="font-semibold">{title}</h3>
    {children}
  </section>
)
