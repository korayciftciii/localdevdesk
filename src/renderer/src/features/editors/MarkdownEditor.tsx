import { useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { openDocument } from '@/lib/docs'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'
import TextEditor from './TextEditor'
import type { EditorProps } from './types'

/** [[Not adı]] ve [[Not adı|görünen]] bağlantılarını markdown bağlantısına çevirir; kod bloklarına dokunmaz. */
const wikiLinks = (text: string): string =>
  text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_m, name: string, label?: string) => `[${label ?? name}](#wiki/${encodeURIComponent(name.trim())})`)
    )
    .join('')

export async function openByName(name: string): Promise<void> {
  const wanted = [name, `${name}.md`].map((n) => n.toLocaleLowerCase('tr'))
  const found = (await window.api.search()).find((i) => i.kind === 'file' && wanted.includes(i.title.toLocaleLowerCase('tr')))
  if (!found) return void toast.error(tx('"{0}" adlı bir not yok', name))
  openDocument({ id: found.id, name: found.title })
}

type Mode = 'edit' | 'split' | 'read'

/** Yaz / yan yana / oku düzeni; hem .md dosyaları hem Markdown notlar kullanır. */
export function MarkdownPane({
  text, children, compact, onWiki = openByName
}: {
  text: string
  /** Kaynak editörü */
  children: ReactNode
  /** Yapışkan not penceresi: dar olduğu için yan yana görünüm yok. */
  compact?: boolean
  onWiki?: (name: string) => unknown
}) {
  const [mode, setMode] = useState<Mode>(() => (compact ? 'edit' : (localStorage.getItem('markdown') as Mode) || 'split'))
  const choose = (next: Mode) => {
    if (!compact) localStorage.setItem('markdown', next)
    setMode(next)
  }
  const modes = ([['edit', tx('Yaz')], ['split', tx('Yan yana')], ['read', tx('Oku')]] as const).filter(([id]) => !compact || id !== 'split')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex gap-1 border-b px-4 py-1">
        {modes.map(([id, label]) => (
          <Button key={id} size="sm" variant="ghost" aria-pressed={mode === id} className={cn(mode === id && 'bg-accent')} onClick={() => choose(id)}>{label}</Button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1">
        {/* Editör hep monte kalır: görünüm değişince yazılanlar kaybolmasın. */}
        <div className={cn('min-w-0 flex-1', mode === 'read' && 'hidden', mode === 'split' && 'border-r')}>{children}</div>
        {mode !== 'edit' && (
          <article className="markdown min-w-0 flex-1 select-text overflow-y-auto px-6 py-4">
            <Markdown
              remarkPlugins={[gfm]}
              components={{
                a: ({ href = '', children }) => (
                  <a
                    href={href}
                    onClick={(e) => {
                      e.preventDefault()
                      if (href.startsWith('#wiki/')) void attempt(async () => onWiki(decodeURIComponent(href.slice(6))))
                      else if (/^https?:/i.test(href)) void attempt(() => window.api.links.open(href))
                    }}
                  >
                    {children}
                  </a>
                )
              }}
            >
              {wikiLinks(text)}
            </Markdown>
          </article>
        )}
      </div>
    </div>
  )
}

export default function MarkdownEditor(props: EditorProps) {
  const [text, setText] = useState('')
  return (
    <MarkdownPane text={text}>
      <TextEditor {...props} onText={setText} />
    </MarkdownPane>
  )
}
