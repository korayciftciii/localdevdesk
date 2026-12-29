import { lazy, Suspense, useState } from 'react'
import { PanelLeftClose, PanelLeftOpen, Plus, Trash2, Workflow } from 'lucide-react'
import type { DiagramInfo } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Empty } from '@/components/page'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { attempt, cn, formatDate } from '@/lib/utils'

const Canvas = lazy(() => import('./diagram/Canvas'))

export function Diagrams({ workspaceId }: { workspaceId: number }) {
  const [diagrams, reload] = useList(() => window.api.diagrams.list(workspaceId), [workspaceId])
  const key = `diagram-${workspaceId}`
  const [selectedId, setSelectedId] = useState(() => Number(localStorage.getItem(key)))
  const select = (id: number) => {
    localStorage.setItem(key, String(id))
    setSelectedId(id)
  }
  const selected = diagrams.find((d) => d.id === selectedId)
  const [hidden, setHidden] = useState(() => localStorage.getItem('diagramList') === 'closed')
  const toggleList = () => {
    localStorage.setItem('diagramList', hidden ? 'open' : 'closed')
    setHidden(!hidden)
  }

  const create = () =>
    void attempt(async () => {
      const id = await window.api.diagrams.create(workspaceId)
      await reload()
      select(id)
    })

  return (
    <div className="flex h-full">
      <aside className={cn('flex w-48 shrink-0 flex-col border-r', hidden && selected && 'hidden')}>
        <div className="p-3">
          <Button className="w-full" onClick={create}><Plus /> {tx('Yeni diyagram')}</Button>
        </div>
        <ul className="flex-1 overflow-y-auto px-2 pb-2">
          {diagrams.map((d) => (
            <li key={d.id}>
              <button onClick={() => select(d.id)} className={cn('w-full rounded-md px-3 py-2 text-left hover:bg-accent', d.id === selectedId && 'bg-accent')}>
                <p className="truncate font-medium">{d.title || tx('Başlıksız')}</p>
                <p className="text-xs text-muted-foreground">{formatDate(d.updatedAt)}</p>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0 flex-1">
        {selected ? (
          <Diagram
            key={selected.id}
            diagram={selected}
            listHidden={hidden}
            onToggleList={toggleList}
            onSaved={reload}
            onRemove={async () => {
              await window.api.diagrams.remove(selected.id)
              await reload()
            }}
          />
        ) : (
          <Empty icon={Workflow} text={tx('Bir diyagram seç veya yeni diyagram oluştur.')} />
        )}
      </div>
    </div>
  )
}

function Diagram({
  diagram, onSaved, onRemove, listHidden, onToggleList
}: {
  diagram: DiagramInfo
  onSaved: () => Promise<void>
  onRemove: () => Promise<void>
  listHidden: boolean
  onToggleList: () => void
}) {
  // Gövde listeyle değil, açılırken okunur: eski bir kopyanın üzerine yazılmaz.
  const [loaded] = useList(async () => [await window.api.diagrams.body(diagram.id)], [diagram.id])
  const [title, setTitle] = useState(diagram.title)
  const update = async (patch: { title?: string; body?: string }) => {
    await window.api.diagrams.save(diagram.id, patch)
    await onSaved()
  }
  const loading = <p className="p-4 text-muted-foreground">{tx('Yükleniyor...')}</p>

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b p-2">
        <Button variant="ghost" size="icon" title={listHidden ? tx('Listeyi göster') : tx('Listeyi gizle')} aria-label={listHidden ? tx('Listeyi göster') : tx('Listeyi gizle')} onClick={onToggleList}>
          {listHidden ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
        <Input
          className="max-w-md"
          aria-label={tx('Başlık')}
          placeholder={tx('Başlık')}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            void attempt(() => update({ title: e.target.value }))
          }}
        />
        <span className="flex-1" />
        <ConfirmButton title={tx('"{0}" silinsin mi?', title || tx('Başlıksız'))} description={tx('Diyagram kalıcı olarak silinir.')} onConfirm={onRemove}>
          <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
        </ConfirmButton>
      </header>
      {loaded.length ? (
        <Suspense fallback={loading}>
          <Canvas name={title} body={loaded[0]} onSave={(body) => update({ body })} />
        </Suspense>
      ) : loading}
    </div>
  )
}
