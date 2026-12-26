import { useState } from 'react'
import { Download, ExternalLink, Files as FilesIcon } from 'lucide-react'
import type { FileEntry, Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { attempt, cn, formatSize } from '@/lib/utils'
import { fileType } from './Files'
import { tx } from '@/lib/i18n'

const open = (f: FileEntry) =>
  void attempt(() => (f.source === 'task' ? window.api.tasks.openFile(f.id) : window.api.docs.open(f.id)))
const download = (f: FileEntry) =>
  void attempt(() => (f.source === 'task' ? window.api.tasks.exportFile(f.id) : window.api.docs.export(f.id)))

export function AllFiles({ workspaces, currentId }: { workspaces: Workspace[]; currentId: number }) {
  const [scope, setScope] = useState(String(currentId))
  const [query, setQuery] = useState('')
  const [files] = useList(() => window.api.files.all(scope === 'all' ? null : Number(scope)), [scope])

  const needle = query.trim().toLocaleLowerCase('tr')
  const shown = files.filter((f) => `${f.name}\n${f.location}`.toLocaleLowerCase('tr').includes(needle))
  const total = shown.reduce((sum, f) => sum + f.size, 0)

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Dosyalar')} subtitle={tx(tx('{0} dosya · {1}'), shown.length, formatSize(total))}>
        <Input className="w-56" placeholder={tx('Ad veya konum ara...')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select
          className="w-52"
          value={scope}
          onChange={setScope}
          options={[{ value: 'all', label: tx('Tüm workspace\'ler') }, ...workspaces.map((w) => ({ value: String(w.id), label: w.name, color: w.color }))]}
        />
      </PageHeader>
      <div className="flex-1 overflow-y-auto p-6">
        {shown.length === 0 ? (
          <Empty icon={FilesIcon} text={needle ? tx('Eşleşen dosya yok.') : tx('Henüz dosya yok. Projelerden veya görevlerden ekleyebilirsin.')} />
        ) : (
          <ul aria-label={tx('Tüm dosyalar')} className="divide-y rounded-lg border bg-card">
            {shown.map((f) => {
              const [Icon, color] = fileType(f.name)
              return (
                <li key={`${f.source}-${f.id}`} className="flex items-center gap-3 px-4 py-2" onDoubleClick={() => open(f)}>
                  <Icon className={cn('size-5 shrink-0', color)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate" title={f.name}>{f.name}</p>
                    <p className="truncate text-xs text-muted-foreground" title={f.location}>{f.location}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatSize(f.size)}</span>
                  <Button variant="ghost" size="icon" title={tx('Aç')} onClick={() => open(f)}><ExternalLink /></Button>
                  <Button variant="ghost" size="icon" title={tx('İndir')} onClick={() => download(f)}><Download /></Button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
