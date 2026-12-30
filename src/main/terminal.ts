// Projenin kod klasöründe açılan yerel terminal. Klasörü her zaman ana süreç belirler; renderer yol veremez.
import { statSync } from 'node:fs'
import type { WebContents } from 'electron'
import { spawn, type IPty } from 'node-pty'
import { rootOf } from './code'
import { tx } from './i18n'
import { log } from './log'

const sessions = new Map<string, { pty: IPty; projectId: number }>()
const watched = new WeakSet<WebContents>()

export function start(sender: WebContents, id: string, projectId: number, cols: number, rows: number): void {
  const root = rootOf(projectId)
  if (!root) throw new Error(tx('Proje klasörü seçilmemiş'))
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new Error(tx('Klasör bulunamadı'))
  const shell = process.platform === 'win32' ? 'powershell.exe' : process.env.SHELL || '/bin/bash'
  const pty = spawn(shell, [], { name: 'xterm-256color', cwd: root, cols, rows, env: process.env as Record<string, string> })
  sessions.set(id, { pty, projectId })

  const send = (channel: string, ...args: unknown[]): void => {
    if (!sender.isDestroyed()) sender.send(channel, ...args)
  }
  pty.onData((data) => send(`term:data:${id}`, data))
  pty.onExit(() => {
    sessions.delete(id)
    send(`term:exit:${id}`)
  })
  // Pencere kapanırsa kabuklar arkada kalmasın.
  if (!watched.has(sender)) {
    watched.add(sender)
    sender.once('destroyed', () => killWhere())
  }
  log('info', 'terminal', `Terminal açıldı (proje #${projectId})`)
}

export const write = (id: string, data: string): void => sessions.get(id)?.pty.write(data)
export const resize = (id: string, cols: number, rows: number): void => sessions.get(id)?.pty.resize(cols, rows)

export function kill(id: string): void {
  const session = sessions.get(id)
  sessions.delete(id)
  session?.pty.kill()
}

export function killWhere(predicate: (projectId: number) => boolean = () => true): void {
  for (const [id, session] of sessions) if (predicate(session.projectId)) kill(id)
}
