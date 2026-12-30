import type { ReactNode } from 'react'
import { ContextMenu } from 'radix-ui'
import { BringToFront, ClipboardPaste, Copy, CopyPlus, Group, Scissors, SendToBack, SquareDashedMousePointer, Trash2 } from 'lucide-react'
import { tx } from '@/lib/i18n'

export type MenuActions = Record<'cut' | 'copy' | 'paste' | 'duplicate' | 'front' | 'back' | 'group' | 'selectAll' | 'remove', () => void>

type Item = [label: string, icon: typeof Copy, run: () => void, shortcut?: string, disabled?: boolean]

/** Tuvalin sağ tık menüsü. Seçim bileşen, yalnızca ok ya da boş alan olabilir. */
export function CanvasMenu({ nodes, edges, canPaste, actions, children }: {
  nodes: number
  edges: number
  canPaste: boolean
  actions: MenuActions
  children: ReactNode
}) {
  const paste: Item = [tx('Yapıştır'), ClipboardPaste, actions.paste, 'Ctrl+V', !canPaste]
  const remove: Item = [tx('Sil'), Trash2, actions.remove, 'Delete']
  const groups: Item[][] = nodes
    ? [
        [[tx('Kes'), Scissors, actions.cut, 'Ctrl+X'], [tx('Kopyala'), Copy, actions.copy, 'Ctrl+C'], paste, [tx('Çoğalt'), CopyPlus, actions.duplicate, 'Ctrl+D']],
        [[tx('Öne getir'), BringToFront, actions.front], [tx('Arkaya gönder'), SendToBack, actions.back], [tx('Grupla (çerçeveye al)'), Group, actions.group]],
        [remove]
      ]
    : edges
      ? [[remove]]
      : [[paste, [tx('Tümünü seç'), SquareDashedMousePointer, actions.selectAll, 'Ctrl+A']]]

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-56 rounded-md border bg-popover p-1 shadow-xl">
          {groups.map((items, i) => (
            <ContextMenu.Group key={i} className={i ? 'mt-1 border-t pt-1' : undefined}>
              {items.map(([label, Icon, run, shortcut, disabled]) => (
                <ContextMenu.Item key={label} disabled={disabled} onSelect={run} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent [&_svg]:size-4">
                  <Icon /> {label}
                  {shortcut && <span className="ml-auto pl-4 text-xs text-muted-foreground">{shortcut}</span>}
                </ContextMenu.Item>
              ))}
            </ContextMenu.Group>
          ))}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}
