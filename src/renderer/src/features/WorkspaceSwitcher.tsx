import { useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Workspace } from '@shared/types'
import { ConfirmDialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { WorkspaceBadge } from './WorkspaceIcon'
import { tx } from '@/lib/i18n'

const item = 'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent'
const action = cn(item, 'px-1.5 text-muted-foreground data-highlighted:text-foreground')

export function WorkspaceSwitcher({
  workspaces, current, onSelect, onCreate, onEdit, onRemove
}: {
  workspaces: Workspace[]
  current?: Workspace
  onSelect: (id: number) => void
  onCreate: () => void
  onEdit: (workspace: Workspace) => void
  onRemove: (workspace: Workspace) => Promise<void>
}) {
  const [removing, setRemoving] = useState<Workspace>()
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          aria-label={tx('Workspace seç')}
          className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {current && <WorkspaceBadge workspace={current} className="size-5 rounded text-[10px]" />}
          <span className="flex-1 truncate text-left">{current?.name ?? tx('Workspace yok')}</span>
          <ChevronDown className="size-4 opacity-60" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={4} className="z-50 max-h-80 w-(--radix-dropdown-menu-trigger-width) min-w-56 overflow-y-auto rounded-md border bg-popover p-1 shadow-xl">
            {workspaces.map((w) => (
              <div key={w.id} className="flex items-center">
                <DropdownMenu.Item className={cn(item, 'min-w-0 flex-1')} onSelect={() => onSelect(w.id)}>
                  <WorkspaceBadge workspace={w} className="size-5 rounded text-[10px]" />
                  <span className="flex-1 truncate">{w.name}</span>
                  {w.id === current?.id && <Check className="size-4 text-primary" />}
                </DropdownMenu.Item>
                <DropdownMenu.Item className={action} aria-label={tx('{0} düzenle', w.name)} title={tx('Düzenle')} onSelect={() => onEdit(w)}>
                  <Pencil className="size-3.5" />
                </DropdownMenu.Item>
                <DropdownMenu.Item className={action} aria-label={tx('{0} sil', w.name)} title={tx('Sil')} onSelect={() => setRemoving(w)}>
                  <Trash2 className="size-3.5" />
                </DropdownMenu.Item>
              </div>
            ))}
            {workspaces.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
            <DropdownMenu.Item className={cn(item, 'text-primary')} onSelect={onCreate}>
              <Plus className="size-4" /> {tx('Yeni workspace')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title={tx('"{0}" silinsin mi?', removing?.name)}
        description={tx('İçindeki tüm projeler, dokümanlar, görevler, etkinlikler, abonelikler, siteler, notlar, diyagramlar ve sunucular kalıcı olarak silinir.')}
        onConfirm={() => onRemove(removing!)}
      />
    </>
  )
}
