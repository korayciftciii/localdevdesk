import { useEffect, useState } from 'react'
import { FileText, NotebookText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { openDocument, useDocument } from '@/lib/docs'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { emptyFile, withExtension } from '@/lib/newfile'
import { cn } from '@/lib/utils'
import { DocumentSlot } from './DocumentSlot'

/** Workspace'teki tüm Markdown dosyaları: solda liste, sağda editör. */
export function Vault({ workspaceId }: { workspaceId: number }) {
  const [data, reload] = useList(async () => [await window.api.files.workspace(workspaceId)], [workspaceId])
  const tree = data[0]
  const { target } = useDocument()
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<{ name: string; projectId: string } | null>(null)
  useEffect(() => void reload(), [target?.id])

  const needle = query.trim().toLocaleLowerCase('tr')
  const notes = (tree?.files ?? []).filter((f) => /\.(md|markdown)$/i.test(f.name) && f.name.toLocaleLowerCase('tr').includes(needle))
  const groups = tree
    ? [...tree.projects, { id: tree.rootId, name: tx('Projesiz') }]
        .map((p) => ({ ...p, notes: notes.filter((n) => n.projectId === p.id) }))
        .filter((p) => p.notes.length)
    : []

  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r">
        <div className="flex gap-2 p-3">
          <Input placeholder={tx('Ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button size="icon" className="size-9" title={tx('Yeni Markdown notu')} onClick={() => setDraft({ name: '', projectId: '0' })}><Plus /></Button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {groups.map((g) => (
            <section key={g.id} className="mb-3">
              <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{g.name}</h3>
              {g.notes.map((n) => (
                <button key={n.id} className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent', target?.path === undefined && target?.id === n.id && 'bg-accent')} onClick={() => openDocument({ id: n.id, name: n.name })}>
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{n.name.replace(/\.(md|markdown)$/i, '')}</span>
                </button>
              ))}
            </section>
          ))}
          {tree && notes.length === 0 && <p className="px-2 text-muted-foreground">{tx('Henüz Markdown notu yok.')}</p>}
        </div>
      </aside>
      <DocumentSlot icon={NotebookText} text={tx('Bir not seç veya oluştur. [[Not adı]] yazarak notları birbirine bağlayabilirsin.')} />

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={tx('Yeni Markdown notu')}
        onSubmit={async () => {
          const name = withExtension(draft!.name || tx('Başlıksız'), 'md')
          const projectId = Number(draft!.projectId) || tree!.rootId
          const id = await window.api.docs.create(projectId, null, name, await emptyFile('md'))
          await reload()
          openDocument({ id, name })
        }}
      >
        {draft && (
          <>
            <Field label={tx('Ad')}>
              <Input autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label={tx('Proje')}>
              <Select
                value={draft.projectId}
                onChange={(projectId) => setDraft({ ...draft, projectId })}
                options={[{ value: '0', label: tx('Projesiz') }, ...(tree?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))]}
              />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}
