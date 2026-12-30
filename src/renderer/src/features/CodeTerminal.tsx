import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Plus, SquareTerminal, X } from 'lucide-react'
import { Resizable } from '@/components/resizable'
import { Button } from '@/components/ui/button'
import { tx } from '@/lib/i18n'
import { openTerminal, terminalsOf, useTerminals, type LocalTerminal } from '@/lib/localTerminals'
import { cn } from '@/lib/utils'

/** Editörün altındaki terminal paneli; proje klasöründe açılır. */
export function CodeTerminal({ projectId }: { projectId: number }) {
  const list = useTerminals(projectId)
  const [hidden, setHidden] = useState(() => localStorage.getItem('codeTerminal') === 'closed')
  const [active, setActive] = useState('')
  const shown = list.find((t) => t.id === active) ?? list.at(-1)

  const toggle = (next: boolean) => {
    localStorage.setItem('codeTerminal', next ? 'closed' : 'open')
    setHidden(next)
  }
  const add = () => {
    setActive(openTerminal(projectId))
    toggle(false)
  }
  // Kod klasörü açılınca, panel gizlenmediyse terminal hazır gelir.
  useEffect(() => {
    if (!hidden && !terminalsOf(projectId).length) setActive(openTerminal(projectId))
  }, [projectId])

  if (hidden || !shown) {
    return (
      <div className="border-t p-1">
        <Button variant="ghost" size="sm" className="h-7" onClick={() => (list.length ? toggle(false) : add())}><SquareTerminal /> {tx('Terminal')}</Button>
      </div>
    )
  }
  return (
    <Resizable side="bottom" storageKey="codeTerminalHeight" initial={260} min={120} max={640}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col border-t">
        <div className="flex items-center gap-1 overflow-x-auto border-b p-1">
          {list.map((t) => (
            <div key={t.id} className={cn('flex shrink-0 items-center rounded-md text-xs', t.id === shown.id && 'bg-accent')}>
              <button className="px-2 py-1" aria-pressed={t.id === shown.id} onClick={() => setActive(t.id)}>{tx('Terminal')} {t.number}</button>
              <Button variant="ghost" size="icon" className="size-6 [&_svg]:size-3" title={tx('Kapat')} onClick={t.close}><X /></Button>
            </div>
          ))}
          <Button variant="ghost" size="icon" className="size-7 shrink-0" title={tx('Yeni terminal')} onClick={add}><Plus /></Button>
          <span className="flex-1" />
          <Button variant="ghost" size="icon" className="size-7 shrink-0" title={tx('Terminali gizle')} onClick={() => toggle(true)}><ChevronDown /></Button>
        </div>
        <div className="relative min-h-0 flex-1">
          <Screen key={shown.id} session={shown} />
        </div>
      </div>
    </Resizable>
  )
}

/** Oturumun ekranını görünen alana takar ve boyutuna uydurur. */
function Screen({ session }: { session: LocalTerminal }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const { element, term, fit } = session
    host.current!.append(element)
    if (!term.element) term.open(element)
    const observer = new ResizeObserver(() => {
      if (element.offsetParent) fit.fit()
    })
    observer.observe(host.current!)
    fit.fit()
    term.focus()
    return () => {
      observer.disconnect()
      element.remove()
    }
  }, [])
  return (
    <div className="terminal-surface absolute inset-0 p-2">
      <div ref={host} className="h-full" />
    </div>
  )
}
