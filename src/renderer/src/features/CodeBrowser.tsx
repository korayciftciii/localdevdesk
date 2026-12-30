import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, File, FileCode, FilePlus, Folder, FolderOpen, FolderPlus, RefreshCw } from 'lucide-react'
import type { CodeEntry } from '@shared/types'
import { Button } from '@/components/ui/button'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { Empty } from '@/components/page'
import { openDocument, useDocument } from '@/lib/docs'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'
import { terminalsOf } from '@/lib/localTerminals'
import { CodeTerminal } from './CodeTerminal'
import { DocumentSlot } from './DocumentSlot'

/** Projenin diskteki klasörü: solda ağaç, sağda editör. */
export function CodeBrowser({ projectId }: { projectId: number }) {
  const [root, setRoot] = useState<string | null>()
  // Klasör yolu -> içindekiler; yalnızca açılan klasörler okunur.
  const [tree, setTree] = useState<Record<string, CodeEntry[]>>({})
  const [selected, setSelected] = useState('')
  const [creating, setCreating] = useState<{ folder: boolean; name: string } | null>(null)
  const { target } = useDocument()

  const load = async (path: string) => {
    const entries = await window.api.code.list(projectId, path)
    setTree((t) => ({ ...t, [path]: entries }))
  }
  useEffect(() => {
    void attempt(async () => {
      const found = await window.api.code.root(projectId)
      setRoot(found)
      if (found) await load('')
    })
  }, [projectId])

  const pick = () =>
    void attempt(async () => {
      const next = await window.api.code.pickRoot(projectId)
      if (next === root) return
      // Eski klasörde açılmış terminaller kapanır.
      terminalsOf(projectId).forEach((t) => t.close())
      setRoot(next)
      setTree({})
      setSelected('')
      if (next) await load('')
    })
  const toggle = (path: string) => {
    setSelected(path)
    if (!tree[path]) return void attempt(() => load(path))
    setTree(({ [path]: _closed, ...rest }) => rest)
  }
  const refresh = () => void attempt(async () => {
    for (const path of Object.keys(tree)) await load(path).catch(() => setTree(({ [path]: _gone, ...rest }) => rest))
  })
  // Yeni öğe seçili klasörün (dosya seçiliyse onun klasörünün) içine açılır.
  const parent = tree[selected] ? selected : selected.split('/').slice(0, -1).join('/')

  if (root === undefined) return null
  if (root === null) {
    return (
      <Empty icon={FolderOpen} text={tx('Bu projenin kod klasörünü seç; dosyaları burada gezip düzenleyebilirsin.')}>
        <Button onClick={pick}><FolderOpen /> {tx('Klasör seç')}</Button>
      </Empty>
    )
  }

  const rows = (path: string, depth: number): React.ReactNode =>
    tree[path]?.map((entry) => {
      const open = !!tree[entry.path]
      const Icon = entry.dir ? (open ? FolderOpen : Folder) : /\.(ts|tsx|js|jsx|json|py|java|cs|go|rs|php|html|css|sql|sh|yml|yaml)$/i.test(entry.name) ? FileCode : File
      return (
        <li key={entry.path}>
          <button
            className={cn('flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-accent', (selected === entry.path || (target?.path === entry.path && target.id === projectId)) && 'bg-accent')}
            style={{ paddingLeft: depth * 12 + 4 }}
            title={entry.path}
            aria-expanded={entry.dir ? open : undefined}
            onClick={() => {
              if (entry.dir) return toggle(entry.path)
              setSelected(entry.path)
              openDocument({ id: projectId, name: entry.name, path: entry.path })
            }}
          >
            {entry.dir ? open ? <ChevronDown className="size-3 shrink-0" /> : <ChevronRight className="size-3 shrink-0" /> : <span className="size-3 shrink-0" />}
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{entry.name}</span>
          </button>
          {entry.dir && open && <ul>{rows(entry.path, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r">
        <div className="flex items-center gap-0.5 border-b p-1">
          <button className="min-w-0 flex-1 truncate px-2 text-left text-xs text-muted-foreground hover:text-foreground" title={`${root} · ${tx('Klasörü değiştir')}`} onClick={pick}>
            {root.split(/[\\/]/).filter(Boolean).at(-1)}
          </button>
          <Button variant="ghost" size="icon" className="size-7" title={tx('Yeni dosya')} onClick={() => setCreating({ folder: false, name: '' })}><FilePlus /></Button>
          <Button variant="ghost" size="icon" className="size-7" title={tx('Yeni klasör')} onClick={() => setCreating({ folder: true, name: '' })}><FolderPlus /></Button>
          <Button variant="ghost" size="icon" className="size-7" title={tx('Yenile')} onClick={refresh}><RefreshCw /></Button>
        </div>
        <ul aria-label={tx('Proje dosyaları')} className="flex-1 overflow-auto p-1 text-sm">{rows('', 0)}</ul>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <DocumentSlot icon={FileCode} text={tx('Soldan bir dosya seç.')} />
        <CodeTerminal key={root} projectId={projectId} />
      </div>

      <FormDialog
        open={creating !== null}
        onClose={() => setCreating(null)}
        title={creating?.folder ? tx('Yeni klasör') : tx('Yeni dosya')}
        onSubmit={async () => {
          const { folder, name } = creating!
          const path = parent ? `${parent}/${name.trim()}` : name.trim()
          await window.api.code.create(projectId, path, folder)
          await load(parent)
          if (!folder) openDocument({ id: projectId, name: path.split('/').at(-1)!, path })
        }}
      >
        <Field label={parent ? tx('"{0}" klasörüne', parent) : tx('Proje kök klasörüne')}>
          <Input autoFocus value={creating?.name ?? ''} placeholder={creating?.folder ? 'docs' : 'README.md'} onChange={(e) => setCreating({ ...creating!, name: e.target.value })} />
        </Field>
      </FormDialog>
    </div>
  )
}
