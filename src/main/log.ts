// Uygulama logu: bellekte canlı akış + data/logs/app.log.
// Diske yalnızca genel mesaj yazılır. Ayrıntı (hata metni, dosya adı vb.) sadece bellekte durur,
// çünkü diskte şifresiz veri bırakılmaz.
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir } from './paths'
import { broadcast } from './windows'
import type { LogEntry, LogLevel } from '../shared/types'

export const logDir = join(dataDir, 'logs')
const file = join(logDir, 'app.log')
const KEEP = 2000
const entries: LogEntry[] = []
let next = 1

export function log(level: LogLevel, source: string, message: string, detail = ''): void {
  const entry: LogEntry = { id: next++, at: new Date().toISOString(), level, source, message, detail }
  entries.push(entry)
  if (entries.length > KEEP) entries.shift()
  broadcast('app:log', undefined, entry)
  if (level === 'debug') return
  try {
    mkdirSync(logDir, { recursive: true })
    // 1 MB'ı geçince bir önceki dosya .1 olarak saklanır.
    if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > 1024 * 1024) renameSync(file, file + '.1')
    appendFileSync(file, `${entry.at} ${level.toUpperCase()} [${source}] ${message}\n`)
  } catch {
    // Log yazılamaması uygulamayı durdurmasın.
  }
}

export const recent = (): LogEntry[] => entries

export function captureProcessErrors(): void {
  // "Monitor" olayı varsayılan davranışı değiştirmez.
  process.on('uncaughtExceptionMonitor', (error) => log('error', 'app', 'Beklenmeyen hata', error.stack ?? error.message))
  process.on('unhandledRejection', (reason) => log('error', 'app', 'İşlenmeyen hata', String(reason)))
  const original = console.error
  console.error = (...args: unknown[]) => {
    // Başarısız IPC çağrıları zaten kendi kaydıyla loglanıyor.
    if (!String(args[0]).startsWith('Error occurred in handler for')) log('error', 'app', 'Konsol hatası', args.map(String).join(' '))
    original(...args)
  }
}
