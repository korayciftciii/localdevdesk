import { useState } from 'react'
import { Copy, Pencil, Plus, SquareChevronRight, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Command, CommandInput, Project } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

export const copyCommand = (command: string): void =>
  void attempt(async () => {
    await window.api.clipboard.write(command)
    toast.success(tx('Komut kopyalandı'))
  })

/** projectId verilirse yalnızca o projenin komutları gösterilir. */
export function Commands({ workspaceId, projectId }: { workspaceId: number; projectId?: number }) {
  const [commands, reload] = useList(() => window.api.commands.list(workspaceId), [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<CommandInput | null>(null)
  const blank: CommandInput = { workspaceId, projectId: projectId ?? null, title: '', command: '', notes: '' }

  const needle = query.trim().toLocaleLowerCase('tr')
  const shown = commands.filter(
    (c) =>
      (projectId === undefined || c.projectId === projectId) &&
      `${c.title}\n${c.command}\n${c.notes}`.toLocaleLowerCase('tr').includes(needle)
  )
  const groups = [...projects.map((p) => ({ id: p.id as number | null, name: p.name })), { id: null, name: tx('Projesiz') }]
    .map((g) => ({ ...g, items: shown.filter((c) => c.projectId === g.id) }))
    .filter((g) => g.items.length)

  const card = (c: Command) => (
    <article key={c.id} aria-label={c.title} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate font-medium" title={c.title}>{c.title}</h3>
        <Button size="sm" variant="secondary" onClick={() => copyCommand(c.command)}><Copy /> {tx('Kopyala')}</Button>
        <Button variant="ghost" size="icon" title={tx('Düzenle')} onClick={() => setDraft(c)}><Pencil /></Button>
        <ConfirmButton
          title={tx('"{0}" silinsin mi?', c.title)}
          description={tx('Kayıtlı komut silinir.')}
          onConfirm={async () => {
            await window.api.commands.remove(c.id)
            await reload()
          }}
        >
          <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
        </ConfirmButton>
      </div>
      <pre className="max-h-40 select-text overflow-auto whitespace-pre-wrap break-all rounded-md bg-background px-3 py-2 font-mono text-xs">{c.command}</pre>
      {c.notes && <p className="select-text whitespace-pre-wrap text-xs text-muted-foreground">{c.notes}</p>}
    </article>
  )

  const tools = (
    <>
      <Input className="w-56" placeholder={tx('Komut ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
      <Button onClick={() => setDraft(blank)}><Plus /> {tx('Komut ekle')}</Button>
    </>
  )

  return (
    <div className="flex h-full flex-col">
      {projectId === undefined ? (
        <PageHeader title={tx('Komutlar')} subtitle={tx('Sık kullandığın komutları proje proje sakla')}>{tools}</PageHeader>
      ) : (
        <div className="flex justify-end gap-2 px-6 pt-3">{tools}</div>
      )}
      <div className={cn('flex-1 overflow-y-auto p-6', projectId !== undefined && 'pt-3')}>
        {shown.length === 0 ? (
          <Empty icon={SquareChevronRight} text={needle ? tx('Eşleşen komut yok.') : tx('Henüz komut eklenmedi.')} />
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-5">
            {groups.map((g) => (
              <section key={g.id ?? 0} className="flex flex-col gap-2">
                {projectId === undefined && <h2 className="text-xs font-medium text-muted-foreground">{g.name}</h2>}
                {g.items.map(card)}
              </section>
            ))}
          </div>
        )}
      </div>

      <CommandDialog draft={draft} onChange={setDraft} projects={projects} onSaved={reload} />
    </div>
  )
}

/** Komut ekleme ve düzenleme penceresi; terminal paneli de kullanır. */
export function CommandDialog({
  draft, onChange, projects, onSaved
}: {
  draft: CommandInput | null
  onChange: (draft: CommandInput | null) => void
  projects: Project[]
  onSaved: () => Promise<void>
}) {
  const set = (patch: Partial<CommandInput>) => draft && onChange({ ...draft, ...patch })
  return (
    <FormDialog
      open={draft !== null}
      onClose={() => onChange(null)}
      title={draft?.id ? tx('Komutu düzenle') : tx('Yeni komut')}
      onSubmit={async () => {
        await window.api.commands.save(draft!)
        await onSaved()
      }}
    >
      {draft && (
        <>
          <Field label={tx('Başlık')}>
            <Input autoFocus value={draft.title} placeholder={tx('Canlıya deploy')} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label={tx('Komut')}>
            <Textarea className="min-h-28 font-mono text-xs" spellCheck={false} value={draft.command} onChange={(e) => set({ command: e.target.value })} />
          </Field>
          <Field label={tx('Proje')}>
            <Select
              value={String(draft.projectId ?? 0)}
              onChange={(v) => set({ projectId: Number(v) || null })}
              options={[{ value: '0', label: tx('Projesiz') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
            />
          </Field>
          <Field label={tx('Açıklama')}>
            <Textarea value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </>
      )}
    </FormDialog>
  )
}
