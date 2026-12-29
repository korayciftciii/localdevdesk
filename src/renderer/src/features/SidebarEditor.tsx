import { useState } from 'react'
import { ArrowDown, ArrowUp, type LucideIcon } from 'lucide-react'
import type { Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormDialog } from '@/components/ui/dialog'
import { tx } from '@/lib/i18n'

type Item = { id: string; label: string; icon: LucideIcon }

/** Kenar menüsündeki sayfaları workspace'e özel gizler ve sıralar. */
export function SidebarEditor({
  workspace, items, onClose, onSaved
}: {
  workspace: Workspace
  /** Kayıtlı sırayla tüm sayfalar */
  items: Item[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [list, setList] = useState(items)
  const [hidden, setHidden] = useState(() => new Set(workspace.nav.hidden))
  const [reset, setReset] = useState(false)

  const move = (index: number, step: number) => {
    const next = [...list]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    setList(next)
    setReset(false)
  }

  return (
    <FormDialog
      open
      onClose={onClose}
      title={tx('Menüyü düzenle')}
      onSubmit={async () => {
        await window.api.workspaces.setNav(workspace.id, { order: reset ? [] : list.map((i) => i.id), hidden: [...hidden] })
        await onSaved()
      }}
    >
      <p className="text-xs text-muted-foreground">{tx('Bu ayar yalnızca "{0}" workspace\'i için geçerlidir.', workspace.name)}</p>
      <ul className="flex flex-col">
        {list.map(({ id, label, icon: Icon }, index) => (
          <li key={id} className="flex items-center gap-2 rounded-md px-1 hover:bg-accent">
            <label className="flex min-w-0 flex-1 items-center gap-2 py-1">
              <Checkbox
                checked={!hidden.has(id)}
                disabled={id === 'dashboard'}
                onCheckedChange={(checked) => {
                  const next = new Set(hidden)
                  if (checked === true) next.delete(id)
                  else next.add(id)
                  setHidden(next)
                }}
              />
              <Icon className="size-4 text-muted-foreground" />
              <span className="truncate">{label}</span>
            </label>
            <Button variant="ghost" size="icon" className="size-7" title={tx('Yukarı taşı')} aria-label={`${tx('Yukarı taşı')}: ${label}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
            <Button variant="ghost" size="icon" className="size-7" title={tx('Aşağı taşı')} aria-label={`${tx('Aşağı taşı')}: ${label}`} disabled={index === list.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="sm" className="self-start" onClick={() => {
        // Varsayılan sıra kaydedilince uygulanır.
        setHidden(new Set())
        setReset(true)
      }}>{tx('Varsayılana döndür')}</Button>
      {reset && <p className="text-xs text-muted-foreground">{tx('Kaydedince varsayılan sıra ve tüm sayfalar geri gelir.')}</p>}
    </FormDialog>
  )
}
