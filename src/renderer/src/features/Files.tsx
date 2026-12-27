import { useEffect, useState, type DragEvent, type ReactNode } from 'react'
import { ContextMenu, DropdownMenu } from 'radix-ui'
import {
  ChevronRight, Download, ExternalLink, Eye, File, FilePlus, FileArchive, FileImage, FileSpreadsheet, FileText, Folder as FolderIcon,
  FolderInput, FolderKanban, FolderPlus, MoreVertical, Paperclip, Pencil, Trash2, Upload, type LucideIcon
} from 'lucide-react'
import type { EntryKind, Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { attempt, cn, formatDate, formatSize } from '@/lib/utils'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { openDocument, useDocument } from '@/lib/docs'
import { emptyFile, FILE_TYPES, withExtension, type FileType } from '@/lib/newfile'

const DRAG = 'application/x-entry'
type Entry = { kind: EntryKind; id: number; name: string; parentId: number | null; virtual?: boolean; attachment?: boolean }
/** Gerçek klasörlerin kimliği pozitif; proje ve görev eki klasörleri yalnızca arayüzde var, kimlikleri negatif. */
type FolderNode = { id: number; parentId: number | null; projectId: number; name: string; virtual?: 'project' | 'attachments' }
type FileNode = { id: number; folderId: number | null; name: string; size: number; createdAt?: string; attachment?: boolean; task?: string }
type Tree = { rootId: number; folders: FolderNode[]; files: FileNode[] }
type Action = { type: 'rename' | 'move' | 'remove'; entry: Entry }

const TYPES: [RegExp, LucideIcon, string][] = [
  [/\.pdf$/i, FileText, 'text-red-500'],
  [/\.(xlsx?|xlsm|csv|ods)$/i, FileSpreadsheet, 'text-emerald-500'],
  [/\.(docx?|odt|rtf|txt|md)$/i, FileText, 'text-blue-500'],
  [/\.(png|jpe?g|gif|webp|svg|bmp)$/i, FileImage, 'text-violet-400'],
  [/\.(zip|rar|7z|tar|gz)$/i, FileArchive, 'text-amber-500']
]

export const fileType = (name: string): [LucideIcon, string] => {
  const match = TYPES.find(([re]) => re.test(name))
  return match ? [match[1], match[2]] : [File, 'text-muted-foreground']
}

async function loadProject(projectId: number): Promise<Tree> {
  const { folders, files } = await window.api.files.list(projectId)
  return { rootId: projectId, folders: folders.map((f) => ({ ...f, projectId })), files }
}

/** Workspace kökü: projeler birer klasör, projesiz dosyalar doğrudan kökte. */
async function loadWorkspace(workspaceId: number): Promise<Tree> {
  const { rootId, projects, folders, files, attachments } = await window.api.files.workspace(workspaceId)
  const top = (projectId: number) => (projectId === rootId ? null : -projectId)
  const taskFolder = (projectId: number) => -(1_000_000_000 + projectId)
  return {
    rootId,
    folders: [
      ...projects.map((p) => ({ id: -p.id, parentId: null, projectId: p.id, name: p.name, virtual: 'project' as const })),
      ...folders.map((f) => ({ ...f, parentId: f.parentId ?? top(f.projectId) })),
      ...[...new Set(attachments.map((a) => a.projectId ?? 0))].map((id) => ({
        id: taskFolder(id), parentId: id ? -id : null, projectId: id || rootId, name: tx('Görev ekleri'), virtual: 'attachments' as const
      }))
    ],
    files: [
      ...files.map((f) => ({ ...f, folderId: f.folderId ?? top(f.projectId) })),
      ...attachments.map((a) => ({ id: a.id, name: a.name, size: a.size, task: a.task, attachment: true, folderId: taskFolder(a.projectId ?? 0) }))
    ]
  }
}

const openFile = (f: { id: number; attachment?: boolean }) =>
  void attempt(() => (f.attachment ? window.api.tasks.openFile(f.id) : window.api.docs.open(f.id)))
const exportFile = (f: { id: number; attachment?: boolean }) =>
  void attempt(() => (f.attachment ? window.api.tasks.exportFile(f.id) : window.api.docs.export(f.id)))

/** Proje detayında tek projenin, Dosyalar sayfasında tüm workspace'in dosya yöneticisi. */
export function Files({ projectId, workspace }: { projectId?: number; workspace?: Workspace }) {
  const [data, reload] = useList(
    async () => [workspace ? await loadWorkspace(workspace.id) : await loadProject(projectId!)],
    [projectId, workspace?.id]
  )
  const { rootId, folders, files } = data[0] ?? { rootId: projectId ?? 0, folders: [] as FolderNode[], files: [] as FileNode[] }
  const rootLabel = workspace ? tx('Workspace ana dizini') : tx('Dosyalar (ana dizin)')
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [over, setOver] = useState<string>()
  const [creating, setCreating] = useState<string | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [name, setName] = useState('')
  const [target, setTarget] = useState('0')
  const [newFile, setNewFile] = useState<{ name: string; type: FileType } | null>(null)
  // Belge sayfasından dönünce boyutlar ve orijinal kopyaları görünsün.
  const { target: openDoc } = useDocument()
  useEffect(() => {
    if (!openDoc) void reload()
  }, [openDoc])

  const byId = new Map(folders.map((f) => [f.id, f]))
  const current = currentId !== null && byId.has(currentId) ? currentId : null
  const pathOf = (id: number | null): FolderNode[] => {
    const path: FolderNode[] = []
    for (let f = id === null ? undefined : byId.get(id); f; f = f.parentId === null ? undefined : byId.get(f.parentId)) path.unshift(f)
    return path
  }

  // Arama varsa tüm klasörlerde, yoksa yalnızca bulunulan klasörde.
  const needle = query.trim().toLocaleLowerCase('tr')
  const matches = (value: string) => value.toLocaleLowerCase('tr').includes(needle)
  const shownFolders = folders.filter((f) => (needle ? matches(f.name) : f.parentId === current))
  const shownFiles = files.filter((f) => (needle ? matches(f.name) : f.folderId === current))
  const locationOf = (id: number | null) => pathOf(id).map((p) => p.name).join(' / ')

  /** Arayüzdeki klasör kimliğini kayıt hedefine çevirir; görev ekleri klasörüne bir şey konamaz. */
  const destination = (id: number | null): { projectId: number; folderId: number | null } | null => {
    if (id === null) return { projectId: rootId, folderId: null }
    const folder = byId.get(id)
    if (!folder || folder.virtual === 'attachments') return null
    return { projectId: folder.projectId, folderId: folder.virtual ? null : folder.id }
  }
  const writable = destination(current) !== null && data.length > 0
  const move = (entry: Entry, folderId: number | null) => {
    const to = destination(folderId)
    return to ? window.api.files.move(entry.kind, entry.id, to.folderId, to.projectId) : Promise.resolve()
  }

  const run = async (fn: () => Promise<unknown>) => {
    await attempt(fn)
    await reload()
  }
  const enter = (id: number | null) => {
    setCurrentId(id)
    setQuery('')
  }

  const accepts = (e: DragEvent) => e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes(DRAG)
  const drop = (e: DragEvent, folderId: number | null) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(undefined)
    const payload = e.dataTransfer.getData(DRAG)
    if (payload) {
      const entry = JSON.parse(payload) as Entry
      if (entry.parentId === folderId || (entry.kind === 'folder' && entry.id === folderId)) return
      void run(() => move(entry, folderId))
    } else {
      const dropped = [...e.dataTransfer.files]
      const to = destination(folderId)
      if (dropped.length && to) void run(() => window.api.docs.addPaths(to.projectId, to.folderId, dropped))
    }
  }
  const dropTarget = (key: string, folderId: number | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!accepts(e)) return
      e.preventDefault()
      e.stopPropagation()
      setOver(key)
    },
    onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(undefined),
    onDrop: (e: DragEvent) => drop(e, folderId)
  })

  const start = (type: Action['type'], entry: Entry) => {
    setName(entry.name)
    setTarget(String(entry.parentId ?? 0))
    setAction({ type, entry })
  }
  const menuItems = (entry: Entry) => {
    const items: { label: string; icon: LucideIcon; run: () => void }[] = []
    if (entry.kind === 'folder') items.push({ label: tx('Aç'), icon: FolderIcon, run: () => enter(entry.id) })
    else {
      items.push(
        { label: tx('Aç'), icon: Eye, run: () => openDocument(entry) },
        { label: tx('Başka programda aç'), icon: ExternalLink, run: () => openFile(entry) },
        { label: tx('İndir'), icon: Download, run: () => exportFile(entry) }
      )
    }
    // Proje klasörleri Projeler sayfasından yönetilir; görev dosyaları görevine bağlı kalır.
    if (entry.virtual) return items
    if (!entry.attachment) {
      items.push(
        { label: tx('Yeniden adlandır'), icon: Pencil, run: () => start('rename', entry) },
        { label: tx('Taşı'), icon: FolderInput, run: () => start('move', entry) }
      )
    }
    items.push({ label: tx('Sil'), icon: Trash2, run: () => start('remove', entry) })
    return items
  }
  const item = (entry: Entry, className: string, onOpen: { onClick?: () => void; onDoubleClick?: () => void }, children: ReactNode) => {
    const key = `${entry.attachment ? 'task' : entry.kind}-${entry.id}`
    return (
      <EntryMenu key={key} items={menuItems(entry)}>
        {(more) => (
          <div
            tabIndex={0}
            draggable={!entry.virtual && !entry.attachment}
            onDragStart={(e) => e.dataTransfer.setData(DRAG, JSON.stringify(entry))}
            {...(entry.kind === 'folder' && destination(entry.id) ? dropTarget(key, entry.id) : {})}
            {...onOpen}
            onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && (onOpen.onClick ?? onOpen.onDoubleClick)?.()}
            className={cn('relative cursor-pointer rounded-lg border bg-card outline-none hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring', over === key && 'border-primary bg-primary/10', className)}
          >
            {children}
            {entry.kind === 'file' ? <div className="absolute bottom-2.5 right-1">{more}</div> : more}
          </div>
        )}
      </EntryMenu>
    )
  }

  // Taşıma hedefleri: klasörün kendisi ve altındakiler hariç.
  const moveTargets = folders
    .filter((f) => f.virtual !== 'attachments' && !(action?.entry.kind === 'folder' && pathOf(f.id).some((p) => p.id === action.entry.id)))
    .map((f) => ({ value: String(f.id), label: locationOf(f.id) }))

  return (
    <div className="flex h-full flex-col" {...dropTarget('root', current)}>
      {workspace && (
        <PageHeader title={tx('Dosyalar')} subtitle={tx(tx('{0} dosya · {1}'), files.length, formatSize(files.reduce((sum, f) => sum + f.size, 0)))} />
      )}
      <div className="flex items-center gap-2 px-6 py-3">
        <nav className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {[{ id: null as number | null, name: workspace?.name ?? tx('Dosyalar') }, ...pathOf(current)].map((f, i) => (
            <span key={f.id ?? 0} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-4 text-muted-foreground" />}
              <button
                onClick={() => enter(f.id)}
                {...dropTarget(`crumb-${f.id}`, f.id)}
                className={cn('max-w-48 truncate rounded-md px-2 py-1 font-medium hover:bg-accent', f.id !== current && 'text-muted-foreground', over === `crumb-${f.id}` && 'bg-primary/20')}
              >
                {f.name}
              </button>
            </span>
          ))}
        </nav>
        <Input className="w-52" placeholder={tx('Dosya ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant="outline" disabled={!writable} onClick={() => setCreating('')}><FolderPlus /> {tx('Yeni klasör')}</Button>
        <Button variant="outline" disabled={!writable} onClick={() => setNewFile({ name: '', type: 'md' })}><FilePlus /> {tx('Yeni dosya')}</Button>
        <Button disabled={!writable} onClick={() => {
          const to = destination(current)!
          void run(() => window.api.docs.pick(to.projectId, to.folderId))
        }}><Upload /> {tx('Yükle')}</Button>
      </div>

      <div className={cn('flex-1 overflow-y-auto px-6 pb-6', over === 'root' && 'bg-primary/5')}>
        {shownFolders.length === 0 && shownFiles.length === 0 && (
          <Empty icon={needle ? File : Upload} text={needle ? tx('Eşleşen dosya yok.') : tx('Bu klasör boş. Dosya veya klasör sürükleyip bırakabilirsin.')} />
        )}
        {shownFolders.length > 0 && (
          <section className="mb-5">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{tx('Klasörler')}</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
              {shownFolders.map((f) => {
                const Icon = f.virtual === 'project' ? FolderKanban : f.virtual ? Paperclip : FolderIcon
                return item({ kind: 'folder', id: f.id, name: f.name, parentId: f.parentId, virtual: !!f.virtual }, 'flex min-h-11 items-center gap-3 py-2 pl-3 pr-1', { onClick: () => enter(f.id) }, (
                  <>
                    <Icon className={cn('size-5 shrink-0', f.virtual === 'project' ? 'text-primary' : f.virtual ? 'text-muted-foreground' : 'fill-current text-muted-foreground')} />
                    <span className="min-w-0 flex-1 truncate" title={needle ? locationOf(f.id) : f.name}>{f.name}</span>
                  </>
                ))
              })}
            </div>
          </section>
        )}
        {shownFiles.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{tx('Dosyalar')}</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
              {shownFiles.map((f) => {
                const [Icon, color] = fileType(f.name)
                return item({ kind: 'file', id: f.id, name: f.name, parentId: f.folderId, attachment: f.attachment }, 'flex flex-col', { onClick: () => openDocument(f) }, (
                  <>
                    <div className="flex h-24 items-center justify-center border-b">
                      <Icon className={cn('size-10', color)} />
                    </div>
                    <div className="py-2 pl-3 pr-9">
                      <p className="truncate" title={f.name}>{f.name}</p>
                      <p className="truncate text-xs text-muted-foreground" title={f.task ? `${tx('Görev:')} ${f.task}` : f.createdAt && formatDate(f.createdAt)}>
                        {formatSize(f.size)}
                        {needle ? ` · ${locationOf(f.folderId) || rootLabel}` : f.task && ` · ${f.task}`}
                      </p>
                    </div>
                  </>
                ))
              })}
            </div>
          </section>
        )}
      </div>

      <FormDialog
        open={newFile !== null}
        onClose={() => setNewFile(null)}
        title={tx('Yeni dosya')}
        onSubmit={async () => {
          const to = destination(current)!
          const name = withExtension(newFile!.name || tx('Başlıksız'), newFile!.type)
          const id = await window.api.docs.create(to.projectId, to.folderId, name, await emptyFile(newFile!.type))
          await reload()
          openDocument({ id, name, fresh: true })
        }}
      >
        {newFile && (
          <>
            <Field label={tx('Dosya adı')}>
              <Input autoFocus value={newFile.name} onChange={(e) => setNewFile({ ...newFile, name: e.target.value })} />
            </Field>
            <Field label={tx('Tür')}>
              <Select value={newFile.type} onChange={(type) => setNewFile({ ...newFile, type: type as FileType })}
                options={FILE_TYPES.map((t) => ({ value: t, label: { md: 'Markdown (.md)', txt: tx('Metin (.txt)'), docx: 'Word (.docx)', xlsx: 'Excel (.xlsx)' }[t] }))} />
            </Field>
          </>
        )}
      </FormDialog>

      <FormDialog
        open={creating !== null}
        onClose={() => setCreating(null)}
        title={tx('Yeni klasör')}
        onSubmit={async () => {
          const to = destination(current)!
          await window.api.files.createFolder(to.projectId, to.folderId, creating!)
          await reload()
        }}
      >
        <Field label={tx('Klasör adı')}>
          <Input autoFocus value={creating ?? ''} onChange={(e) => setCreating(e.target.value)} />
        </Field>
      </FormDialog>

      <FormDialog
        open={action?.type === 'rename' || action?.type === 'move'}
        onClose={() => setAction(null)}
        title={action?.type === 'move' ? tx('"{0}" öğesini taşı', action.entry.name) : tx('Yeniden adlandır')}
        onSubmit={async () => {
          const { type, entry } = action!
          if (type === 'rename') await window.api.files.rename(entry.kind, entry.id, name)
          else await move(entry, Number(target) || null)
          await reload()
        }}
      >
        {action?.type === 'move' ? (
          <Field label={tx('Hedef klasör')}>
            <Select value={target} onChange={setTarget} options={[{ value: '0', label: rootLabel }, ...moveTargets]} />
          </Field>
        ) : (
          <Field label={tx('Ad')}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
      </FormDialog>

      <ConfirmDialog
        open={action?.type === 'remove'}
        onOpenChange={(open) => !open && setAction(null)}
        title={tx('"{0}" silinsin mi?', action?.entry.name)}
        description={action?.entry.kind === 'folder' ? tx('İçindeki tüm dosya ve klasörler de silinir.') : action?.entry.attachment ? tx('Görev dosyası kalıcı olarak silinir.') : tx('Dosya kalıcı olarak silinir.')}
        onConfirm={async () => {
          const { kind, id, attachment } = action!.entry
          if (attachment) await window.api.tasks.removeFile(id)
          else await window.api.files.remove(kind, id)
          await reload()
        }}
      />
    </div>
  )
}

const menuClass = 'z-50 min-w-44 rounded-md border bg-popover p-1 shadow-xl'
const itemClass = 'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent [&_svg]:size-4'

/** Aynı menüyü hem sağ tıkta hem de üç nokta düğmesinde gösterir. */
function EntryMenu({
  items, children
}: {
  items: { label: string; icon: LucideIcon; run: () => void }[]
  children: (more: ReactNode) => ReactNode
}) {
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  const more = (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="icon" title={tx('Seçenekler')} className="size-7 shrink-0" onClick={stop} onDoubleClick={stop}>
          <MoreVertical />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" className={menuClass} onClick={stop}>
          {items.map(({ label, icon: Icon, run }) => (
            <DropdownMenu.Item key={label} className={itemClass} onSelect={run}><Icon /> {label}</DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children(more)}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={menuClass} onClick={stop}>
          {items.map(({ label, icon: Icon, run }) => (
            <ContextMenu.Item key={label} className={itemClass} onSelect={run}><Icon /> {label}</ContextMenu.Item>
          ))}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}
