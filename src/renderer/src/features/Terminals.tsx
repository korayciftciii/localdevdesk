import { useEffect, useRef, useState } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { RotateCw, SquareTerminal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/page'
import { attempt, cn, errorMessage } from '@/lib/utils'
import { tx } from '@/lib/i18n'

export interface TerminalTab { id: string; serverId: number; title: string; closed?: boolean }

export function Terminals({
  tabs, active, visible, onActivate, onClose, onStatus
}: {
  tabs: TerminalTab[]
  active: string
  visible: boolean
  onActivate: (id: string) => void
  onClose: (id: string) => void
  onStatus: (id: string, closed: boolean) => void
}) {
  // Kart üzerinden "Bağlantıyı kes" ile aktif sekme kapanmışsa sonuncuyu göster.
  const shownId = tabs.some((t) => t.id === active) ? active : tabs.at(-1)?.id
  if (tabs.length === 0) return <Empty icon={SquareTerminal} text={tx('Açık terminal yok. Sunucular sayfasından Bağlan\'a tıkla.')} />
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 overflow-x-auto border-b p-2">
        {tabs.map((tab) => (
          <div key={tab.id} className={cn('flex shrink-0 items-center rounded-md', tab.id === shownId && 'bg-accent')}>
            <button className="px-3 py-1.5" onClick={() => onActivate(tab.id)}>{tab.title}</button>
            <Button variant="ghost" size="icon" className="size-7" title={tx('Kapat')} onClick={() => onClose(tab.id)}><X /></Button>
          </div>
        ))}
      </div>
      <div className="relative min-h-0 flex-1">
        {tabs.map((tab) => (
          <TerminalView key={tab.id} tab={tab} shown={visible && tab.id === shownId} onStatus={onStatus} />
        ))}
      </div>
    </div>
  )
}

function TerminalView({ tab, shown, onStatus }: { tab: TerminalTab; shown: boolean; onStatus: (id: string, closed: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<{ term: Terminal; fit: FitAddon }>(undefined)
  const [attemptNo, setAttemptNo] = useState(0)
  const [closed, setClosed] = useState(false)
  const [keyChanged, setKeyChanged] = useState(false)

  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'Cascadia Mono', Consolas, monospace",
      fontSize: 14,
      scrollback: 5000,
      theme: { background: '#09090b' }
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host.current!)
    fit.fit()
    view.current = { term, fit }

    const { ssh, clipboard } = window.api
    const id = `${tab.id}-${attemptNo}`
    let disposed = false
    const end = (message: string) => {
      if (disposed) return
      term.write(`\r\n\x1b[33m${message}\x1b[0m\r\n`)
      setClosed(true)
      setKeyChanged(message.includes(tx('Sunucu anahtarı değişmiş')))
      onStatus(tab.id, true)
    }

    // Ctrl+C seçim varsa kopyalar, Ctrl+V / Ctrl+Shift+V yapıştırır.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey) return true
      const key = e.key.toLowerCase()
      if (key === 'c' && (term.hasSelection() || e.shiftKey)) {
        e.preventDefault()
        if (term.hasSelection()) void attempt(() => clipboard.write(term.getSelection()))
        term.clearSelection()
        return false
      }
      if (key === 'v') {
        e.preventDefault()
        void attempt(async () => term.paste(await clipboard.read()))
        return false
      }
      return true
    })

    const offData = ssh.onData(id, (data) => term.write(data))
    const offClose = ssh.onClose(id, () => end(tx('Bağlantı kapandı.')))
    term.onData((data) => ssh.write(id, data))
    term.onResize(({ cols, rows }) => ssh.resize(id, cols, rows))

    setClosed(false)
    setKeyChanged(false)
    onStatus(tab.id, false)
    term.write(tx('Bağlanılıyor...') + '\r\n')
    ssh.connect(id, tab.serverId, term.cols, term.rows).then(
      () => ssh.resize(id, term.cols, term.rows),
      (error) => end(errorMessage(error))
    )

    const observer = new ResizeObserver(() => {
      if (host.current?.offsetParent) fit.fit()
    })
    observer.observe(host.current!)

    return () => {
      disposed = true
      observer.disconnect()
      offData()
      offClose()
      ssh.disconnect(id)
      term.dispose()
    }
  }, [attemptNo])

  useEffect(() => {
    if (!shown) return
    view.current?.fit.fit()
    view.current?.term.focus()
  }, [shown])

  return (
    <div className={cn('terminal-surface absolute inset-0 p-2', !shown && 'hidden')}>
      <div ref={host} className="h-full" />
      {closed && (
        <div className="absolute right-6 top-4 flex gap-2">
          {keyChanged && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => void attempt(async () => {
                await window.api.servers.forgetHostKey(tab.serverId)
                setAttemptNo((n) => n + 1)
              })}
            >
              {tx('Anahtarı sıfırla ve bağlan')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setAttemptNo((n) => n + 1)}>
            <RotateCw /> {tx('Yeniden bağlan')}
          </Button>
        </div>
      )}
    </div>
  )
}
