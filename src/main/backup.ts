// Yedek düzeni: <hedef>/snapshots/<tarih>/app.db ve tüm yedeklerin paylaştığı <hedef>/objects/
// Veriler zaten şifreli olduğundan yedek alırken anahtar gerekmez.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { basename, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { app } from 'electron'
import { all, closeDb, run } from './db'
import { dataDir } from './paths'
import { getSettings } from './settings'
import type { BackupRecord, Drive } from '../shared/types'
import { tx } from './i18n'

const FOLDER = 'IsYonetim-Yedek'
const KEEP = 30
const objects = join(dataDir, 'objects')

const rootOf = (target: string): string => (basename(target) === FOLDER ? target : join(target, FOLDER))

function inspect(dbPath: string): string[] {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const check = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }
    if (check.integrity_check !== 'ok') throw new Error(tx('Yedek veritabanı bozuk'))
    if (!db.prepare("SELECT 1 FROM meta WHERE key = 'wrapped'").get()) throw new Error(tx('Yedekte kasa bulunamadı'))
    // Görev eklerinden önce alınmış yedeklerde task_files tablosu yoktur.
    const hasTaskFiles = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'task_files'").get()
    const hasImages = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'note_images'").get()
    const sql = 'SELECT hash FROM documents' + (hasTaskFiles ? ' UNION SELECT hash FROM task_files' : '') +
      (hasImages ? ' UNION SELECT hash FROM note_images' : '')
    return (db.prepare(sql).all() as { hash: string }[]).map((r) => r.hash)
  } finally {
    db.close()
  }
}

const objectIn = (root: string, hash: string): string => join(root, hash.slice(0, 2), hash)

/** Yarım kopya kalmasın diye önce geçici ada yazılır (flash çekilebilir). */
async function copyAtomic(from: string, to: string): Promise<void> {
  await copyFile(from, to + '.tmp')
  await rename(to + '.tmp', to)
}

async function copyObjects(hashes: string[], from: string, to: string): Promise<number> {
  let total = 0
  for (const hash of hashes) {
    const source = objectIn(from, hash)
    const target = objectIn(to, hash)
    const { size } = await stat(source)
    total += size
    if (existsSync(target) && (await stat(target)).size === size) continue
    await mkdir(join(to, hash.slice(0, 2)), { recursive: true })
    await copyAtomic(source, target)
  }
  return total
}

/** Eski yedekleri ve hiçbir yedeğin kullanmadığı dosyaları siler. */
async function prune(root: string): Promise<void> {
  const snapshots = join(root, 'snapshots')
  const names = (await readdir(snapshots)).sort()
  for (const old of names.slice(0, -KEEP)) await rm(join(snapshots, old), { recursive: true, force: true })
  // Yedeklerden biri okunamazsa hiçbir dosya silinmez.
  const used = new Set(names.slice(-KEEP).flatMap((n) => inspect(join(snapshots, n, 'app.db'))))
  const store = join(root, 'objects')
  if (!existsSync(store)) return
  for (const dir of await readdir(store)) {
    for (const file of await readdir(join(store, dir))) {
      if (!used.has(file)) await rm(join(store, dir, file), { force: true })
    }
  }
}

async function write(target: string): Promise<{ path: string; size: number }> {
  const root = rootOf(resolve(target))
  if ((root + sep).startsWith(resolve(dataDir) + sep)) {
    throw new Error(tx('Yedek, veri klasörünün içine alınamaz'))
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const snapshot = join(root, 'snapshots', stamp)
  await mkdir(snapshot, { recursive: true })
  try {
    const dbCopy = join(snapshot, 'app.db')
    run('VACUUM INTO ?', dbCopy)
    const size = (await stat(dbCopy)).size + (await copyObjects(inspect(dbCopy), objects, join(root, 'objects')))
    await prune(root).catch((error) => console.error('Eski yedekler temizlenemedi', error))
    return { path: snapshot, size }
  } catch (error) {
    await rm(snapshot, { recursive: true, force: true })
    throw error
  }
}

let queue: Promise<unknown> = Promise.resolve()

/** Yedek alır ve sonucu geçmişe yazar. Aynı anda tek yedek çalışır. */
export function backup(target: string, kind: 'auto' | 'manual' | 'restore'): Promise<string> {
  const job = queue.then(async () => {
    const record = (path: string, size: number, error: string | null) =>
      run('INSERT INTO backups (created_at, path, kind, size, error) VALUES (?, ?, ?, ?, ?)', new Date().toISOString(), path, kind, size, error)
    try {
      const result = await write(target)
      record(result.path, result.size, null)
      return result.path
    } catch (error) {
      record(rootOf(target), 0, (error as Error).message)
      throw error
    }
  })
  queue = job.catch(() => {})
  return job
}

export const history = (): BackupRecord[] =>
  all<Omit<BackupRecord, 'exists'>>('SELECT id, created_at AS createdAt, path, kind, size, error FROM backups ORDER BY id DESC LIMIT 50').map(
    (r) => ({ ...r, exists: !r.error && existsSync(join(r.path, 'app.db')) })
  )

export function autoDue(): boolean {
  const hours = getSettings().backupEveryHours
  if (!hours) return false
  const last = all<{ created_at: string }>("SELECT created_at FROM backups WHERE kind = 'auto' ORDER BY id DESC LIMIT 1")[0]
  return !last || Date.now() - Date.parse(last.created_at) >= hours * 3600_000
}

/** Takılı çıkarılabilir sürücüler. */
export async function removableDrives(): Promise<Drive[]> {
  const script =
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8; @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=2" | Where-Object Size | ForEach-Object { @{ path = $_.DeviceID + "\\"; label = [string]$_.VolumeName; free = [double]$_.FreeSpace } }) | ConvertTo-Json -Compress'
  const { stdout } = await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true })
  return stdout.trim() ? ([] as Drive[]).concat(JSON.parse(stdout)) : []
}

/** Seçilen yedeği geri yükler ve uygulamayı yeniden başlatır. */
export async function restore(snapshot: string, hasData: boolean): Promise<void> {
  const dbCopy = join(snapshot, 'app.db')
  if (!existsSync(dbCopy)) throw new Error(tx('Bu klasörde yedek yok. "snapshots" altındaki tarihli klasörü seç.'))
  const store = join(snapshot, '..', '..', 'objects')
  const hashes = inspect(dbCopy)
  const missing = hashes.filter((h) => !existsSync(objectIn(store, h))).length
  if (missing) throw new Error(tx('Yedek eksik: {0} dosya bulunamadı', missing))
  // Mevcut veri kaybolmasın.
  if (hasData) await backup(getSettings().backupDir, 'restore')
  await queue
  await copyObjects(hashes, store, objects)
  await copyFile(dbCopy, join(dataDir, 'restore.db'))
  closeDb()
  for (const suffix of ['', '-wal', '-shm']) await rm(join(dataDir, 'app.db' + suffix), { force: true })
  await rename(join(dataDir, 'restore.db'), join(dataDir, 'app.db'))
  app.relaunch()
  app.exit(0)
}
