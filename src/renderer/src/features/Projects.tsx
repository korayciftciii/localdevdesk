import { useState } from 'react'
import { FolderKanban, Plus } from 'lucide-react'
import type { Project, Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { FormDialog } from '@/components/ui/dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Empty, PageHeader } from '@/components/page'
import { ProgressBar } from '@/components/progress'
import { useList } from '@/lib/hooks'
import { progress } from '@/lib/tasks'
import { ProjectDetail } from './ProjectDetail'
import { tx } from '@/lib/i18n'

type Draft = { id?: number; name: string; description: string; startDate: string | null; targetDate: string | null }

export function Projects({ workspace, initialId }: { workspace: Workspace; initialId?: number }) {
  const [projects, reload] = useList(() => window.api.projects.list(workspace.id), [workspace.id])
  const [openId, setOpenId] = useState(initialId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const open = projects.find((p) => p.id === openId)
  // Açık projeden dönünce ilerleme yeniden hesaplanır.
  const [boards] = useList(async () => [await window.api.tasks.board(workspace.id)], [workspace.id, openId])
  const progressOf = (id: number) => progress(boards[0]?.tasks ?? [], id)

  const dialog = (
    <FormDialog
      open={draft !== null}
      onClose={() => setDraft(null)}
      title={draft?.id ? tx('Projeyi düzenle') : tx('Yeni proje')}
      onSubmit={async () => {
        await window.api.projects.save({ ...draft!, workspaceId: workspace.id })
        await reload()
      }}
    >
      <Field label={tx('Proje adı')}>
        <Input autoFocus value={draft?.name ?? ''} placeholder="CRM" onChange={(e) => setDraft({ ...draft!, name: e.target.value })} />
      </Field>
      <Field label={tx('Açıklama')}>
        <Textarea value={draft?.description ?? ''} onChange={(e) => setDraft({ ...draft!, description: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field group label={tx('Başlangıç')}>
          <DatePicker label={tx('Başlangıç')} value={draft?.startDate ?? ''} onChange={(v) => setDraft((d) => d && { ...d, startDate: v || null })} />
        </Field>
        <Field group label={tx('Hedef tarihi')}>
          <DatePicker label={tx('Hedef tarihi')} value={draft?.targetDate ?? ''} onChange={(v) => setDraft((d) => d && { ...d, targetDate: v || null })} />
        </Field>
      </div>
    </FormDialog>
  )

  if (open) {
    return (
      <>
        <ProjectDetail
          project={open}
          onBack={() => {
            setOpenId(undefined)
            void reload()
          }}
          onEdit={() => setDraft(open)}
          onRemove={async () => {
            await window.api.projects.remove(open.id)
            setOpenId(undefined)
            await reload()
          }}
        />
        {dialog}
      </>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Projeler')} subtitle={workspace.name}>
        <Button onClick={() => setDraft({ name: '', description: '', startDate: null, targetDate: null })}><Plus /> {tx('Yeni proje')}</Button>
      </PageHeader>
      <div className="flex-1 overflow-y-auto p-6">
        {projects.length === 0 ? (
          <Empty icon={FolderKanban} text={tx('Bu workspace\'te henüz proje yok.')} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
            {projects.map((p) => (
              <button key={p.id} onClick={() => setOpenId(p.id)} className="flex h-36 flex-col rounded-lg border bg-card p-4 text-left hover:border-primary/60">
                <span className="truncate font-semibold">{p.name}</span>
                <span className="mt-1 line-clamp-2 text-muted-foreground">{p.description}</span>
                <span className="mt-auto flex justify-between pb-1.5 text-xs text-muted-foreground">
                  <span>{p.documentCount} {tx('doküman')}</span>
                  <span>
                    {progressOf(p.id).total ? tx('{0}/{1} görev · %{2}', progressOf(p.id).done, progressOf(p.id).total, progressOf(p.id).percent) : tx('görev yok')}
                  </span>
                </span>
                <ProgressBar label={tx('{0} ilerlemesi', p.name)} percent={progressOf(p.id).percent} />
              </button>
            ))}
          </div>
        )}
      </div>
      {dialog}
    </div>
  )
}

