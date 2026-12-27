import { useEffect, useRef, useState } from 'react'
import { File, FolderKanban, Globe, ListTodo, NotebookPen, Paperclip, Server, SquareChevronRight, type LucideIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import type { SearchItem, Workspace } from '@shared/types'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export type PageResult = { title: string; icon: LucideIcon; run: () => void }
type Result = { key: string; title: string; detail: string; meta: string; icon: LucideIcon; run: () => void }

const KINDS: Record<SearchItem['kind'], [LucideIcon, string]> = {
  project: [FolderKanban, 'Proje'], task: [ListTodo, 'Görev'], note: [NotebookPen, 'Not'], command: [SquareChevronRight, 'Komut'],
  file: [File, 'Dosya'], attachment: [Paperclip, 'Dosya'], server: [Server, 'Sunucu'], link: [Globe, 'Web sitesi']
}
const HINTS: Partial<Record<SearchItem['kind'], string>> = { command: 'kopyala', server: 'bağlan', file: 'önizle', attachment: 'önizle' }
const lower = (value: string) => value.toLocaleLowerCase('tr')

/** Ctrl+K: tüm workspace'lerde arama ve sayfalara geçiş. */
export function Search({
  workspaces, currentId, pages, onPick, onClose
}: {
  workspaces: Workspace[]
  currentId: number
  pages: PageResult[]
  onPick: (item: SearchItem) => void
  onClose: () => void
}) {
  const [items] = useList(() => window.api.search(), [])
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLUListElement>(null)

  const words = lower(query).split(/\s+/).filter(Boolean)
  const has = (value: string) => words.every((w) => value.includes(w))
  // Başlığı eşleşenler, sonra açık workspace'tekiler öne alınır.
  const found = words.length
    ? items
        .map((item) => {
          const title = lower(item.title)
          const all = `${title}\n${lower(item.detail)}\n${lower(item.text)}`
          return { item, score: has(all) ? (has(title) ? 2 : 0) + (item.workspaceId === currentId ? 1 : 0) : -1 }
        })
        .filter((r) => r.score >= 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 50)
        .map((r) => r.item)
    : []
  const results: Result[] = [
    ...pages.filter((p) => has(lower(p.title))).map((p) => ({ key: `page-${p.title}`, title: p.title, detail: '', meta: tx('Sayfa'), icon: p.icon, run: p.run })),
    ...found.map((item) => {
      const [icon, label] = KINDS[item.kind]
      const hint = HINTS[item.kind]
      const workspace = workspaces.find((w) => w.id === item.workspaceId)?.name
      return {
        key: `${item.kind}-${item.id}`, title: item.title, detail: item.detail, icon,
        meta: [tx(label), workspace, hint && `↵ ${tx(hint)}`].filter(Boolean).join(' · '),
        run: () => onPick(item)
      }
    })
  ]
  const active = Math.min(index, results.length - 1)

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const choose = (result: Result) => {
    onClose()
    result.run()
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-[12vh] z-50 w-[min(40rem,92vw)] -translate-x-1/2 overflow-hidden rounded-lg border bg-card shadow-2xl">
          <Dialog.Title className="sr-only">{tx('Ara')}</Dialog.Title>
          <input
            autoFocus
            className="w-full border-b bg-transparent px-4 py-3 outline-none placeholder:text-muted-foreground"
            placeholder={tx('Proje, görev, not, komut, dosya, sunucu ara...')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                if (results.length) setIndex((active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length)
              }
              if (e.key === 'Enter' && results[active]) choose(results[active])
            }}
          />
          <ul ref={list} role="listbox" className="max-h-[55vh] overflow-y-auto p-2">
            {results.map((r, i) => (
              <li key={r.key} role="option" aria-selected={i === active}>
                <button className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left', i === active && 'bg-accent')} onMouseMove={() => setIndex(i)} onClick={() => choose(r)}>
                  <r.icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.title}</span>
                    {r.detail && <span className="block truncate text-xs text-muted-foreground">{r.detail}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{r.meta}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-3 py-2 text-muted-foreground">{tx('Sonuç yok.')}</li>}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
