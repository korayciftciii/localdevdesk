// Masaüstündeki pencereler: yapışkan not (#sticky/<id>) ve widget (#widget).
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { ExternalLink, Lock, Pin, PinOff, Plus, X } from 'lucide-react'
import type { Note } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { RunningTimer, TimerButton } from '@/components/timer'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { dueLabel, isOverdue, withTime } from '@/lib/tasks'
import { attempt, cn } from '@/lib/utils'
import { plainText, RichEditor } from './RichEditor'
import { useAutosave } from './useAutosave'

const MarkdownNote = lazy(() => import('./editors/MarkdownNote'))

export const NOTE_COLORS = ['', '#facc15', '#4ade80', '#60a5fa', '#f472b6', '#a78bfa']

function Frame({ title, color, actions, onClose, children }: { title: ReactNode; color?: string; actions?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col border bg-card">
      <header className="drag flex items-center gap-1 border-b px-2 py-1" style={color ? { background: `${color}40` } : undefined}>
        <div className="min-w-0 flex-1 truncate font-medium">{title}</div>
        {actions}
        <Button variant="ghost" size="icon" className="size-7" title={tx('Kapat')} aria-label={tx('Kapat')} onClick={onClose}><X /></Button>
      </header>
      {children}
    </div>
  )
}

export function Locked() {
  return (
    <Frame title="LocalDevDesk" onClose={() => window.close()}>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center text-muted-foreground">
        <Lock />
        <p>{tx('Kilitli. İçerik girişten sonra görünür.')}</p>
        <Button size="sm" onClick={() => void window.api.desktop.showMain()}>{tx('Giriş yap')}</Button>
      </div>
    </Frame>
  )
}

export function Sticky({ noteId }: { noteId: number }) {
  const [notes, reload] = useList(async () => [await window.api.notes.get(noteId)], [noteId])
  const note = notes[0]
  return note ? <StickyNote key={note.id} note={note} reload={reload} /> : null
}

function StickyNote({ note, reload }: { note: Note; reload: () => Promise<void> }) {
  const { change } = useAutosave(note.id, () => {})
  const [title, setTitle] = useState(note.title)
  const [onTop, setOnTop] = useState(true)
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (document.activeElement !== titleRef.current) setTitle(note.title)
  }, [note.title])
  const topLabel = onTop ? tx('Üstte tutmayı bırak') : tx('Her zaman üstte')

  return (
    <Frame
      color={note.color}
      title={
        <input ref={titleRef} aria-label={tx('Başlık')} placeholder={tx('Başlık')} value={title} className="w-full bg-transparent outline-none"
          onChange={(e) => {
            setTitle(e.target.value)
            change({ title: e.target.value })
          }} />
      }
      actions={
        <Button variant="ghost" size="icon" className="size-7" title={topLabel} aria-label={topLabel} onClick={() => {
          setOnTop(!onTop)
          void attempt(() => window.api.desktop.topmost(!onTop))
        }}>
          {onTop ? <Pin /> : <PinOff />}
        </Button>
      }
      // Kapatmak notu silmez, yalnızca masaüstünden kaldırır.
      onClose={() => void attempt(() => window.api.desktop.unpin(note.id))}
    >
      {note.format === 'md' ? (
        <Suspense fallback={null}>
          <MarkdownNote compact body={note.body} onChange={(body) => change({ body })} />
        </Suspense>
      ) : (
        <RichEditor compact noteId={note.id} note={note} onChange={(body) => change({ body })} />
      )}
      <footer className="flex items-center gap-1.5 border-t px-2 py-1">
        {NOTE_COLORS.map((color) => (
          <button key={color} title={tx('Renk')} aria-label={`${tx('Renk')} ${color || '-'}`}
            className={cn('size-4 rounded-full border', note.color === color && 'ring-2 ring-ring')} style={{ background: color || 'var(--card)' }}
            onClick={() => void attempt(async () => {
              await window.api.notes.update(note.id, { color })
              await reload()
            })} />
        ))}
      </footer>
    </Frame>
  )
}

export function Widget() {
  const [workspaces] = useList(() => window.api.workspaces.list(), [])
  const [selected, setSelected] = useState(() => Number(localStorage.getItem('workspace')))
  const workspace = workspaces.find((w) => w.id === selected) ?? workspaces[0]
  const id = workspace?.id
  const [boards] = useList(async () => (id ? [await window.api.tasks.board(id)] : []), [id])
  const [notes, reloadNotes] = useList(async () => (id ? window.api.notes.list(id) : []), [id])

  const open = (boards[0]?.tasks ?? [])
    .filter((t) => !t.completedAt)
    .sort((a, b) => (a.dueDate ? withTime(a.dueDate) : '9999').localeCompare(b.dueDate ? withTime(b.dueDate) : '9999'))
    .slice(0, 8)

  const quick = () =>
    void attempt(async () => {
      const note = await window.api.notes.create(id!, null)
      await window.api.desktop.pin(note)
      await reloadNotes()
    })

  return (
    <Frame
      title="LocalDevDesk"
      actions={
        <Button variant="ghost" size="icon" className="size-7" title={tx('Uygulamayı aç')} aria-label={tx('Uygulamayı aç')} onClick={() => void window.api.desktop.showMain()}>
          <ExternalLink />
        </Button>
      }
      onClose={() => void attempt(() => window.api.desktop.closeWidget())}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {workspaces.length > 1 && (
          <Select value={String(id)} onChange={(v) => setSelected(Number(v))} options={workspaces.map((w) => ({ value: String(w.id), label: w.name, color: w.color }))} />
        )}
        <RunningTimer collapsed={false} />
        <section aria-label={tx('Görevler')} className="flex flex-col gap-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground">{tx('Görevler')}</h2>
          {open.length === 0 && <p className="text-muted-foreground">{tx('Açık görev yok.')}</p>}
          {open.map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate">{t.title}</p>
                {t.dueDate && <p className={cn('text-xs', isOverdue(t) ? 'text-destructive' : 'text-muted-foreground')}>{dueLabel(t.dueDate)}</p>}
              </div>
              <TimerButton taskId={t.id} />
            </div>
          ))}
        </section>
        <section aria-label={tx('Notlar')} className="flex flex-col gap-1">
          <header className="flex items-center">
            <h2 className="flex-1 text-xs font-semibold text-muted-foreground">{tx('Notlar')}</h2>
            <Button size="sm" variant="secondary" disabled={!id} onClick={quick}><Plus /> {tx('Hızlı not')}</Button>
          </header>
          {notes.slice(0, 8).map((n) => (
            <button key={n.id} className="flex items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent" onClick={() => void attempt(() => window.api.desktop.pin(n.id))}>
              <span className="size-2 shrink-0 rounded-full border" style={{ background: n.color || undefined }} />
              <span className="min-w-0 flex-1 truncate">{n.title || plainText(n).slice(0, 40) || tx('Başlıksız')}</span>
              {n.sticky && <Pin className="size-3 text-primary" />}
            </button>
          ))}
        </section>
      </div>
    </Frame>
  )
}
