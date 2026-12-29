import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { AppWindow, Copy, NotebookPen, NotebookText, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Note, NotePatch, Project } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { attempt, cn, formatDate } from '@/lib/utils'
import { plainText, RichEditor } from './RichEditor'
import { useAutosave } from './useAutosave'

const MarkdownNote = lazy(() => import('./editors/MarkdownNote'))
// Markdown önizlemesindeki bağlantılar dosyalara da gidebilir.
const openFile = async (name: string) => (await import('./editors/MarkdownEditor')).openByName(name)

/** projectId verilirse yalnızca o projenin notları gösterilir. */
export function Notes({ workspaceId, projectId, initialId }: { workspaceId: number; projectId?: number; initialId?: number }) {
  const [all, reload] = useList(() => window.api.notes.list(workspaceId), [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [selectedId, setSelectedId] = useState(initialId)
  const [query, setQuery] = useState('')

  const needle = query.toLocaleLowerCase('tr')
  const notes = all.filter(
    (n) =>
      (projectId === undefined || n.projectId === projectId) &&
      `${n.title}\n${plainText(n)}`.toLocaleLowerCase('tr').includes(needle)
  )
  const selected = all.find((n) => n.id === selectedId && (projectId === undefined || n.projectId === projectId))

  /** [[Ad]] bağlantısı önce notlarda, sonra Markdown dosyalarında aranır. */
  const openWiki = (name: string) => {
    const found = all.find((n) => n.title.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))
    if (!found) return openFile(name)
    setQuery('')
    setSelectedId(found.id)
  }

  const create = async (markdown: boolean) => {
    await attempt(async () => {
      const id = await window.api.notes.create(workspaceId, projectId ?? null, markdown)
      setQuery('')
      await reload()
      setSelectedId(id)
    })
  }

  return (
    <div className="flex h-full flex-col">
      {projectId === undefined && (
        <PageHeader title={tx('Notlar')} subtitle={tx('Başlık ve içerik şifreli saklanır')}>
          <Button variant="outline" onClick={() => void attempt(() => window.api.desktop.widget())}><AppWindow /> {tx('Masaüstü widget\'ı')}</Button>
        </PageHeader>
      )}
      <div className="flex min-h-0 flex-1">
        <div className="flex w-64 shrink-0 flex-col border-r">
          <div className="flex gap-2 p-3">
            <Input placeholder={tx('Ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button size="icon" className="size-9 shrink-0" title={tx('Yeni not')} aria-label={tx('Yeni not')}><Plus /></Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" sideOffset={4} className="z-50 min-w-44 rounded-md border bg-popover p-1 shadow-xl">
                  {([[false, tx('Not'), NotebookPen], [true, 'Markdown', NotebookText]] as const).map(([markdown, label, Icon]) => (
                    <DropdownMenu.Item key={label} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent" onSelect={() => void create(markdown)}>
                      <Icon className="size-4 text-muted-foreground" /> {label}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          <ul className="flex-1 overflow-y-auto px-2 pb-2">
            {notes.map((n) => (
              <li key={n.id}>
                <button onClick={() => setSelectedId(n.id)} className={cn('w-full rounded-md px-3 py-2 text-left hover:bg-accent', n.id === selectedId && 'bg-accent')}>
                  <p className="flex items-center gap-1.5 font-medium">
                    {n.format === 'md' && <NotebookText aria-label="Markdown" className="size-3.5 shrink-0 text-muted-foreground" />}
                    <span className="truncate">{n.title || tx('Başlıksız')}</span>
                    {n.sticky && <Pin aria-label={tx('Masaüstünde')} className="size-3 shrink-0 text-primary" />}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(n.updatedAt)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-1">
          {selected ? (
            <Editor
              key={selected.id}
              note={selected}
              projects={projects}
              onWiki={openWiki}
              onSaved={reload}
              onRemove={async () => {
                await window.api.notes.remove(selected.id)
                setSelectedId(undefined)
                await reload()
              }}
            />
          ) : (
            <Empty icon={NotebookPen} text={tx('Bir not seç veya yeni not oluştur.')} />
          )}
        </div>
      </div>
    </div>
  )
}

function Editor({
  note, projects, onSaved, onRemove, onWiki
}: {
  onWiki: (name: string) => unknown
  note: Note
  projects: Project[]
  onSaved: () => Promise<void>
  onRemove: () => Promise<void>
}) {
  const { change, cancel } = useAutosave(note.id, onSaved)
  const [title, setTitle] = useState(note.title)
  const [projectId, setProjectId] = useState(note.projectId)
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (document.activeElement !== titleRef.current) setTitle(note.title)
  }, [note.title])

  const update = (patch: NotePatch) => {
    if (patch.title !== undefined) setTitle(patch.title)
    if (patch.projectId !== undefined) setProjectId(patch.projectId)
    change(patch)
  }
  const pinLabel = note.sticky ? tx('Masaüstünden kaldır') : tx('Masaüstüne yapıştır')

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex gap-2">
        <Input ref={titleRef} autoFocus={!note.title} placeholder={tx('Başlık')} value={title} onChange={(e) => update({ title: e.target.value })} />
        <Select
          className="w-48"
          value={String(projectId ?? 0)}
          onChange={(v) => update({ projectId: Number(v) || null })}
          options={[{ value: '0', label: tx('Projesiz') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
        />
        <Button variant="ghost" size="icon" className="size-9" title={pinLabel} aria-label={pinLabel}
          onClick={() => void attempt(async () => {
            await (note.sticky ? window.api.desktop.unpin(note.id) : window.api.desktop.pin(note.id))
            await onSaved()
          })}>
          {note.sticky ? <PinOff /> : <Pin />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          title={tx('İçeriği kopyala')}
          onClick={() => void attempt(async () => {
            const latest = await window.api.notes.get(note.id)
            await window.api.clipboard.write(plainText(latest ?? note))
            toast.success(tx('Kopyalandı'))
          })}
        >
          <Copy />
        </Button>
        <ConfirmButton
          title={tx('Not silinsin mi?')}
          description={title || tx('Başlıksız')}
          onConfirm={async () => {
            cancel()
            await onRemove()
          }}
        >
          <Button variant="ghost" size="icon" className="size-9" title={tx('Sil')}><Trash2 /></Button>
        </ConfirmButton>
      </div>
      {note.format === 'md' ? (
        <Suspense fallback={<p className="text-muted-foreground">{tx('Yükleniyor...')}</p>}>
          <MarkdownNote body={note.body} onChange={(body) => update({ body })} onWiki={onWiki} />
        </Suspense>
      ) : (
        <RichEditor noteId={note.id} note={note} onChange={(body) => update({ body })} />
      )}
    </div>
  )
}
