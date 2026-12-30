// Kod klasörü terminalleri. Sekme ya da sayfa değişince kabuk ve çalışan komut kapanmasın diye bileşenlerin dışında tutulur.
import { useSyncExternalStore } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { clipboardKeys, TERMINAL_OPTIONS } from './terminal'
import { errorMessage } from './utils'

export interface LocalTerminal {
  id: string
  projectId: number
  number: number
  term: Terminal
  fit: FitAddon
  /** xterm bir kez bu öğeye kurulur; öğe görünen panele taşınır. */
  element: HTMLDivElement
  close: () => void
}

let sessions: LocalTerminal[] = []
const listeners = new Set<() => void>()
const publish = (next: LocalTerminal[]) => {
  sessions = next
  listeners.forEach((run) => run())
}
const subscribe = (run: () => void) => {
  listeners.add(run)
  return () => void listeners.delete(run)
}

export const terminalsOf = (projectId: number): LocalTerminal[] => sessions.filter((s) => s.projectId === projectId)

export function useTerminals(projectId: number): LocalTerminal[] {
  const all = useSyncExternalStore(subscribe, () => sessions)
  return all.filter((s) => s.projectId === projectId)
}

export function openTerminal(projectId: number): string {
  const api = window.api.term
  const id = crypto.randomUUID()
  const term = new Terminal(TERMINAL_OPTIONS)
  const fit = new FitAddon()
  term.loadAddon(fit)
  clipboardKeys(term)
  const element = document.createElement('div')
  element.className = 'h-full'

  const offData = api.onData(id, (data) => term.write(data))
  const close = () => {
    if (!sessions.some((s) => s.id === id)) return
    offData()
    offExit()
    api.kill(id)
    term.dispose()
    element.remove()
    publish(sessions.filter((s) => s.id !== id))
  }
  // "exit" yazınca ya da kasa kilitlenince sekme kapanır.
  const offExit = api.onExit(id, close)
  term.onData((data) => api.write(id, data))
  term.onResize(({ cols, rows }) => api.resize(id, cols, rows))

  const number = Math.max(0, ...terminalsOf(projectId).map((s) => s.number)) + 1
  publish([...sessions, { id, projectId, number, term, fit, element, close }])
  // Kabuk açılmadan yapılan boyutlandırma kaybolduğu için açılınca bir kez daha gönderilir.
  api.start(id, projectId, term.cols, term.rows).then(
    () => api.resize(id, term.cols, term.rows),
    (error) => term.write(`\x1b[33m${errorMessage(error)}\x1b[0m\r\n`)
  )
  return id
}
