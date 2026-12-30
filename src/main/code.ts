// Projenin diskteki kod klasörü. Erişim yalnızca seçilen kök klasörün içiyle sınırlıdır.
import { BrowserWindow, dialog, shell, type IpcMainInvokeEvent } from 'electron'
import { constants } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { get, run } from './db'
import { decrypt, encrypt } from './vault'
import { tx } from './i18n'
import type { CodeEntry, CodeFile } from '../shared/types'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const LIMIT = 20 * 1024 * 1024
/** Kaydetmeden önce orijinali saklanan biçimler. */
const BACKED_UP = /\.(docx|xlsx|pdf)$/i

export function rootOf(projectId: number): string | null {
  const row = get<{ root_enc: string | null }>('SELECT root_enc FROM projects WHERE id = ?', projectId)
  return row?.root_enc ? decrypt(row.root_enc) : null
}

/** Yol kök dışına çıkıyorsa (.. veya sembolik bağ ile) reddedilir. */
async function inside(projectId: number, path: string): Promise<string> {
  const root = rootOf(projectId)
  if (!root) throw new Error(tx('Proje klasörü seçilmemiş'))
  const base = await realpath(root)
  const full = resolve(base, path)
  // Henüz olmayan dosyada var olan en yakın üst klasör denetlenir.
  let existing = full
  let real: string | undefined
  while (!(real = await realpath(existing).catch(() => undefined))) existing = dirname(existing)
  for (const candidate of [full, real]) {
    const rel = relative(base, candidate)
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error(tx('Proje klasörünün dışına çıkılamaz'))
  }
  return full
}

export function registerCode(handle: Handle): void {
  handle('code:root', (_e, projectId: number) => rootOf(projectId))
  handle('code:pickRoot', async (e, projectId: number) => {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender)!, { title: tx('Proje klasörü'), properties: ['openDirectory'] })
    const path = result.filePaths[0]
    if (!path) return rootOf(projectId)
    run('UPDATE projects SET root_enc = ? WHERE id = ?', encrypt(path), projectId)
    return path
  })

  handle('code:list', async (_e, projectId: number, path: string): Promise<CodeEntry[]> => {
    const entries = await readdir(await inside(projectId, path), { withFileTypes: true })
    return entries
      .filter((e) => e.name !== '.git')
      .map((e) => ({ name: e.name, path: path ? `${path}/${e.name}` : e.name, dir: e.isDirectory() }))
      .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'tr'))
  })
  handle('code:read', async (_e, projectId: number, path: string): Promise<CodeFile> => {
    const full = await inside(projectId, path)
    const info = await stat(full)
    return { name: basename(full), mtime: info.mtimeMs, data: info.size > LIMIT ? null : await readFile(full) }
  })
  /** mtime, dosya okunduğu andaki değişiklik zamanı: başka program değiştirdiyse üzerine yazılmaz. */
  handle('code:save', async (_e, projectId: number, path: string, data: Uint8Array, mtime: number) => {
    const full = await inside(projectId, path)
    if ((await stat(full)).mtimeMs !== mtime) throw new Error(tx('Dosya diskte başka bir programda değişmiş. Kapatıp yeniden aç.'))
    let backup: string | null = null
    if (BACKED_UP.test(full)) {
      const ext = extname(full)
      const name = `${basename(full, ext)} (${tx('orijinal')})${ext}`
      const copied = await copyFile(full, join(dirname(full), name), constants.COPYFILE_EXCL).then(() => true, () => false)
      if (copied) backup = name
    }
    await writeFile(full, data)
    return { backup, mtime: (await stat(full)).mtimeMs }
  })
  handle('code:create', async (_e, projectId: number, path: string, folder: boolean) => {
    if (!path.trim() || /[*?"<>|\x00-\x1f:]/.test(path)) throw new Error(tx('Geçersiz dosya adı'))
    const full = await inside(projectId, path)
    if (folder) return void (await mkdir(full))
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, '', { flag: 'wx' })
  })
  // Depodaki bir .bat veya .exe yanlışlıkla çalışmasın: dosya açılmaz, klasörde gösterilir.
  handle('code:reveal', async (_e, projectId: number, path: string) => shell.showItemInFolder(await inside(projectId, path)))
}
