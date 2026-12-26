import { useState } from 'react'
import { ExternalLink, Globe, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { LinkInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { attempt } from '@/lib/utils'
import { tx } from '@/lib/i18n'

const open = (url: string) => void attempt(() => window.api.links.open(url))

export function Links({ workspaceId }: { workspaceId: number }) {
  const [links, reload] = useList(() => window.api.links.list(workspaceId), [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [draft, setDraft] = useState<LinkInput | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const set = (patch: Partial<LinkInput>) => setDraft((d) => d && { ...d, ...patch })

  const needle = query.trim().toLocaleLowerCase('tr')
  const shown = links.filter((l) => `${l.title}\n${l.url}\n${l.description}`.toLocaleLowerCase('tr').includes(needle))

  // Boş alanları sayfadan doldurur; elle yazılanlara dokunmaz.
  const fetchPreview = async () => {
    const url = draft?.url.trim()
    if (!url) return
    setLoading(true)
    await attempt(async () => {
      const page = await window.api.links.preview(url)
      setDraft((d) => d && d.url.trim() === url
        ? { ...d, url: page.url, title: d.title || page.title, description: d.description || page.description, image: page.image }
        : d)
    })
    setLoading(false)
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Web siteleri')} subtitle={tx('Tıklayınca tarayıcıda açılır')}>
        <Input className="w-52" placeholder={tx('Ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button onClick={() => setDraft({ workspaceId, projectId: null, url: '', title: '', description: '', image: '' })}><Plus /> {tx('Site ekle')}</Button>
      </PageHeader>
      <div className="flex-1 overflow-y-auto p-6">
        {shown.length === 0 ? (
          <Empty icon={Globe} text={needle ? tx('Eşleşen site yok.') : tx('Henüz site eklenmedi.')} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
            {shown.map((l) => (
              <article key={l.id} className="flex flex-col overflow-hidden rounded-lg border bg-card hover:border-primary/60">
                <button className="flex flex-col text-left" onClick={() => open(l.url)} title={l.url}>
                  {l.image ? (
                    <img src={l.image} alt={tx('{0} önizlemesi', l.title)} className="aspect-[16/10] w-full border-b object-cover object-top" />
                  ) : (
                    <span className="flex aspect-[16/10] w-full items-center justify-center border-b"><Globe className="size-10 text-muted-foreground" /></span>
                  )}
                  <span className="flex flex-col gap-1 p-3 pb-1">
                    <span className="flex items-center gap-2 font-semibold"><span className="truncate">{l.title}</span><ExternalLink className="size-3.5 shrink-0 text-primary" /></span>
                    <span className="truncate text-xs text-primary">{l.url}</span>
                    <span className="line-clamp-2 text-muted-foreground">{l.description}</span>
                  </span>
                </button>
                <div className="mt-auto flex items-center gap-1 px-2 pb-2">
                  <span className="flex-1 truncate px-1 text-xs text-muted-foreground">{projects.find((p) => p.id === l.projectId)?.name}</span>
                  <Button variant="ghost" size="icon" title={tx('Düzenle')} onClick={() => setDraft(l)}><Pencil /></Button>
                  <ConfirmButton
                    title={tx('"{0}" silinsin mi?', l.title)}
                    description={l.url}
                    onConfirm={async () => {
                      await window.api.links.remove(l.id)
                      await reload()
                    }}
                  >
                    <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
                  </ConfirmButton>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('Siteyi düzenle') : tx('Yeni site')}
        onSubmit={async () => {
          await window.api.links.save(draft!)
          await reload()
        }}
      >
        {draft && (
          <>
            <Field label={tx('Adres')}>
              <Input autoFocus value={draft.url} placeholder="https://..." onChange={(e) => set({ url: e.target.value })} onBlur={() => !draft.image && void fetchPreview()} />
            </Field>
            {draft.image && <img src={draft.image} alt={tx('Önizleme')} className="aspect-[16/10] w-full rounded-md border object-cover object-top" />}
            <Button variant="outline" size="sm" disabled={loading || !draft.url.trim()} onClick={() => void fetchPreview()}>
              <RefreshCw className={loading ? 'animate-spin' : ''} /> {loading ? tx('Önizleme alınıyor...') : draft.image ? tx('Önizlemeyi yenile') : tx('Önizleme getir')}
            </Button>
            <Field label={tx('Başlık')}>
              <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label={tx('Açıklama')}>
              <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <Field label={tx('Proje')}>
              <Select
                value={String(draft.projectId ?? 0)}
                onChange={(v) => set({ projectId: Number(v) || null })}
                options={[{ value: '0', label: tx('Projesiz') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
              />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}
