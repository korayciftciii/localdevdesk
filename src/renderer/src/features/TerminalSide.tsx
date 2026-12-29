import { useState } from 'react'
import { Play, Plus, Server as ServerIcon, TextCursorInput } from 'lucide-react'
import type { CommandInput, Server } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useList } from '@/lib/hooks'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CommandDialog } from './Commands'
import type { TerminalTab } from './Terminals'

export type TerminalActions = { type: (command: string) => void; run: (command: string) => void }

/** Açık sunucunun projesine ait komutlar ve sunucular. */
export function TerminalSide({
  workspaceId, tab, actions, onConnect
}: {
  workspaceId: number
  tab: TerminalTab | undefined
  actions: () => TerminalActions | undefined
  onConnect: (server: Server) => void
}) {
  const [commands, reload] = useList(() => window.api.commands.list(workspaceId), [workspaceId])
  const [servers] = useList(() => window.api.servers.list(workspaceId), [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [draft, setDraft] = useState<CommandInput | null>(null)

  const projectId = tab?.projectId ?? null
  const projectName = (id: number | null) => projects.find((p) => p.id === id)?.name ?? tx('Projesiz')
  const needle = query.trim().toLocaleLowerCase('tr')
  const shown = commands.filter(
    (c) => (all || c.projectId === projectId || c.projectId === null) && `${c.title}\n${c.command}`.toLocaleLowerCase('tr').includes(needle)
  )
  // Açık sunucunun projesindekiler üstte.
  const ordered = [...servers].sort((a, b) => Number(b.projectId === projectId) - Number(a.projectId === projectId))

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l">
      <div className="flex items-center gap-2 px-3 py-2">
        <h3 className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{tx('Komutlar')}{tab && ` · ${projectName(projectId)}`}</h3>
        <Button size="sm" variant="secondary" onClick={() => setDraft({ workspaceId, projectId, title: '', command: '', notes: '' })}><Plus /> {tx('Komut ekle')}</Button>
      </div>
      {tab && (
        <>
          <div className="flex flex-col gap-2 border-b px-3 pb-3">
            <Input placeholder={tx('Komut ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="flex items-center gap-2 text-xs"><Checkbox checked={all} onCheckedChange={(v) => setAll(v === true)} /> {tx('Tüm projelerin komutları')}</label>
          </div>
          <ul aria-label={tx('Hızlı komutlar')} className="min-h-0 flex-[2] overflow-y-auto p-2">
            {shown.map((c) => (
              <li key={c.id} className="flex items-center gap-1 rounded-md px-1 py-1 hover:bg-accent">
                <div className="min-w-0 flex-1" title={c.command}>
                  <p className="truncate text-sm">{c.title}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{c.command}</p>
                </div>
                <Button variant="ghost" size="icon" className="size-7" title={tx('Terminale yaz')} disabled={tab.closed} onClick={() => actions()?.type(c.command)}><TextCursorInput /></Button>
                <Button variant="ghost" size="icon" className="size-7" title={tx('Çalıştır')} disabled={tab.closed} onClick={() => actions()?.run(c.command)}><Play /></Button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-1 text-xs text-muted-foreground">{tx('Bu proje için komut yok. Komutlar sayfasından ekleyebilirsin.')}</li>}
          </ul>
        </>
      )}
      <h3 className="border-y px-3 py-2 text-xs font-medium text-muted-foreground">{tx('Sunucular')}</h3>
      <ul aria-label={tx('Sunucular')} className="min-h-0 flex-1 overflow-y-auto p-2">
        {ordered.map((s) => (
          <li key={s.id}>
            <button className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent', s.id === tab?.serverId && 'bg-accent')} onClick={() => onConnect(s)}>
              <ServerIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              <span className="text-xs text-muted-foreground">{projectName(s.projectId)}</span>
            </button>
          </li>
        ))}
      </ul>
      <CommandDialog draft={draft} onChange={setDraft} projects={projects} onSaved={reload} />
    </aside>
  )
}
