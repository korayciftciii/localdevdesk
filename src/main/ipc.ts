import { mkdir } from 'node:fs/promises'
import { BrowserWindow, clipboard, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { all, get, run } from './db'
import * as storage from './storage'
import * as ssh from './ssh'
import * as vault from './vault'
import { registerPlanner } from './planner'
import { registerTasks } from './tasks'
import { registerNotes } from './notes'
import { registerTime, stopTimer } from './time'
import * as windows from './windows'
import { log, logDir, recent } from './log'
import { applyShortcuts, failedShortcuts, suspendShortcuts } from './shortcuts'
import * as backups from './backup'
import { notify, refreshTray } from './background'
import { getMeta, setMeta } from './db'
import { getSettings, saveSettings } from './settings'
import type { Doc, EntryKind, FileEntry, Profile, Project, Server, ServerInput, Settings } from '../shared/types'
import { tx } from './i18n'

type Handler = (event: IpcMainInvokeEvent, ...args: any[]) => unknown

/** Kasa kilitliyken çalışmayan handler. */
const handle = (channel: string, fn: Handler): void => {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!vault.isUnlocked()) throw new Error(tx('Kasa kilitli'))
    const started = Date.now()
    let result: unknown
    try {
      result = await fn(event, ...args)
    } catch (error) {
      log('error', 'ipc', `${channel} başarısız`, (error as Error).message)
      throw error
    }
    // Yazarken otomatik kaydedilenler "debug": akışı ve dosyayı doldurmasın.
    if (CHANGES.test(channel) || LOGGED.test(channel)) {
      log(AUTOSAVE.test(channel) ? 'debug' : 'info', 'ipc', channel, `${Date.now() - started} ms`)
    }
    // Diğer pencereler (widget, yapışkan notlar) listelerini yeniler.
    if (CHANGES.test(channel)) windows.broadcast('app:changed', event.sender)
    return result
  })
}
const LOGGED = /^(backup:run|backup:restore.*|vault:changePassword|desktop:widget|docs:pick|docs:export|files:saveText|links:preview)$/
const AUTOSAVE = /^(notes:update|tasks:save|profile:save|desktop:)/
const CHANGES = /:(save|remove|create|update|move|shift|start|stop|add|addPaths|addFiles|removeFile|rename|renew|createFolder|pin|unpin)$/

const required = (value: string, label: string): string => {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(tx('{0} boş olamaz', label))
  return trimmed
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'tr')

const table = (kind: EntryKind): 'folders' | 'documents' => (kind === 'folder' ? 'folders' : 'documents')

/** Ad, "Aç" sırasında dosya yolu olarak kullanıldığı için doğrulanır. */
const fileName = (value: string): string => {
  const name = required(value, tx('Ad'))
  if (/[\\/:*?"<>|\x00-\x1f]/.test(name) || /^\.+$/.test(name)) throw new Error(tx('Ad şu karakterleri içeremez: \\ / : * ? " < > |'))
  return name
}

function assertFolder(projectId: number, folderId: number | null): void {
  if (folderId === null) return
  if (!get('SELECT 1 FROM folders WHERE id = ? AND project_id = ?', folderId, projectId)) throw new Error(tx('Klasör bulunamadı'))
}

const window = (event: IpcMainInvokeEvent): BrowserWindow => BrowserWindow.fromWebContents(event.sender)!

export function registerIpc(): void {
  ipcMain.handle('ui:language', () => getSettings().language) // giriş ekranı için kilitliyken de okunur
  ipcMain.handle('vault:status', () => vault.status())
  // Süren bir kilitleme bitmeden giriş yapılırsa, gecikmiş kilit girişin üzerine binmesin.
  let locking: Promise<void> = Promise.resolve()
  const opened = async (event: IpcMainInvokeEvent, open: () => unknown): Promise<void> => {
    await locking
    try {
      await open()
    } catch (error) {
      log('warn', 'vault', 'Başarısız giriş denemesi')
      throw error
    }
    log('info', 'vault', 'Kasa açıldı')
    windows.broadcast('app:vault', event.sender, 'unlocked')
    windows.restoreFloating()
  }
  ipcMain.handle('vault:create', (e, username: string, password: string) => opened(e, () => vault.create(username, password)))
  ipcMain.handle('vault:unlock', (e, username: string, password: string) => opened(e, () => vault.unlock(username, password)))
  ipcMain.handle('ui:showMain', () => windows.showWindow())
  const lock = async (e: IpcMainInvokeEvent): Promise<void> => {
    // Açık yapışkan notlar bekleyen yazılarını kaydetsin, sonra içerikleri gizlensin.
    windows.broadcast('app:vault', e.sender, 'locked')
    await new Promise((resolve) => setTimeout(resolve, 300))
    stopTimer()
    ssh.disconnectWhere()
    vault.lock()
    await storage.clearTemp()
    log('info', 'vault', 'Kasa kilitlendi')
  }
  handle('logs:list', () => recent())
  handle('logs:openFolder', async () => {
    await mkdir(logDir, { recursive: true })
    await shell.openPath(logDir)
  })
  handle('shortcuts:failed', () => failedShortcuts())
  handle('shortcuts:suspend', (_e, value: boolean) => (value ? suspendShortcuts() : applyShortcuts()))
  ipcMain.handle('vault:lock', (e) => (locking = lock(e)))
  handle('vault:changePassword', (_e, username: string, current: string, next: string) =>
    vault.changePassword(username, current, next)
  )

  // Adlar şifreli olduğu için sıralama çözüldükten sonra yapılır.
  handle('workspaces:list', () =>
    all<{ id: number; name_enc: string; color: string; icon_enc: string | null }>('SELECT id, name_enc, color, icon_enc FROM workspaces')
      .map(({ name_enc, icon_enc, ...w }) => ({ ...w, name: vault.decrypt(name_enc), icon: icon_enc ? vault.decrypt(icon_enc) : '' }))
      .sort(byName)
  )
  handle('workspaces:save', (_e, w: { id?: number; name: string; color: string; icon: string }) => {
    const name = vault.encrypt(required(w.name, tx('Workspace adı')))
    if (!/^($|icon:[a-z-]+$|data:image\/png;base64,)/.test(w.icon)) throw new Error(tx('Geçersiz görsel'))
    const icon = vault.encrypt(w.icon)
    if (!w.id) return run('INSERT INTO workspaces (name_enc, color, icon_enc) VALUES (?, ?, ?)', name, w.color, icon)
    run('UPDATE workspaces SET name_enc = ?, color = ?, icon_enc = ? WHERE id = ?', name, w.color, icon, w.id)
    return w.id
  })
  handle('workspaces:remove', async (_e, id: number) => {
    const ids = new Set(all<{ id: number }>('SELECT id FROM servers WHERE workspace_id = ?', id).map((s) => s.id))
    ssh.disconnectWhere((serverId) => ids.has(serverId))
    run('DELETE FROM workspaces WHERE id = ?', id)
    windows.dropMissing()
    await storage.collectGarbage()
  })

  handle('projects:list', (_e, workspaceId: number) =>
    all<Omit<Project, 'name' | 'description'> & { name_enc: string; description_enc: string }>(
      `SELECT p.id, p.workspace_id AS workspaceId, p.name_enc, p.description_enc,
              (SELECT COUNT(*) FROM documents d WHERE d.project_id = p.id) AS documentCount,
              p.start_date AS startDate, p.target_date AS targetDate
       FROM projects p WHERE p.workspace_id = ?`,
      workspaceId
    )
      .map(({ name_enc, description_enc, ...p }) => ({
        ...p,
        name: vault.decrypt(name_enc),
        description: vault.decrypt(description_enc)
      }))
      .sort(byName)
  )
  handle('projects:save', (_e, p: { id?: number; workspaceId: number; name: string; description: string; startDate: string | null; targetDate: string | null }) => {
    const name = vault.encrypt(required(p.name, tx('Proje adı')))
    const description = vault.encrypt(p.description)
    if (!p.id) return run('INSERT INTO projects (workspace_id, name_enc, description_enc, start_date, target_date) VALUES (?, ?, ?, ?, ?)', p.workspaceId, name, description, p.startDate, p.targetDate)
    run('UPDATE projects SET name_enc = ?, description_enc = ?, start_date = ?, target_date = ? WHERE id = ?', name, description, p.startDate, p.targetDate, p.id)
    return p.id
  })
  handle('projects:remove', async (_e, id: number) => {
    run('DELETE FROM projects WHERE id = ?', id)
    await storage.collectGarbage()
  })

  handle('files:list', (_e, projectId: number) => ({
    folders: all<{ id: number; parentId: number | null; name_enc: string }>(
      'SELECT id, parent_id AS parentId, name_enc FROM folders WHERE project_id = ?',
      projectId
    )
      .map(({ name_enc, ...f }) => ({ ...f, name: vault.decrypt(name_enc) }))
      .sort(byName),
    files: all<{ name_enc: string }>(
      'SELECT id, folder_id AS folderId, name_enc, size, created_at AS createdAt FROM documents WHERE project_id = ?',
      projectId
    )
      .map(({ name_enc, ...d }) => ({ ...d, name: vault.decrypt(name_enc) }) as Doc)
      .sort(byName)
  }))
  // Proje dokümanları ve görev ekleri birlikte; workspaceId null ise hepsi.
  handle('files:all', (_e, workspaceId: number | null): FileEntry[] => {
    const workspaces = new Map(
      all<{ id: number; name_enc: string }>('SELECT id, name_enc FROM workspaces').map((w) => [w.id, vault.decrypt(w.name_enc)])
    )
    const folders = new Map(
      all<{ id: number; parentId: number | null; name_enc: string }>('SELECT id, parent_id AS parentId, name_enc FROM folders').map(
        (f) => [f.id, { parentId: f.parentId, name: vault.decrypt(f.name_enc) }]
      )
    )
    const folderPath = (id: number | null): string[] => {
      const path: string[] = []
      for (let f = id === null ? undefined : folders.get(id); f; f = f.parentId === null ? undefined : folders.get(f.parentId)) path.unshift(f.name)
      return path
    }

    const documents = all<{ id: number; folderId: number | null; name_enc: string; size: number; workspaceId: number; owner_enc: string }>(
      `SELECT d.id, d.folder_id AS folderId, d.name_enc, d.size, p.workspace_id AS workspaceId, p.name_enc AS owner_enc
       FROM documents d JOIN projects p ON p.id = d.project_id`
    ).map((d) => ({ ...d, source: 'project' as const, path: [vault.decrypt(d.owner_enc), ...folderPath(d.folderId)] }))
    const attachments = all<{ id: number; name_enc: string; size: number; workspaceId: number; owner_enc: string }>(
      `SELECT f.id, f.name_enc, f.size, t.workspace_id AS workspaceId, t.title_enc AS owner_enc
       FROM task_files f JOIN tasks t ON t.id = f.task_id`
    ).map((f) => ({ ...f, source: 'task' as const, path: [tx('Görev:') + ' ' + vault.decrypt(f.owner_enc)] }))

    return [...documents, ...attachments]
      .filter((f) => workspaceId === null || f.workspaceId === workspaceId)
      .map((f) => ({
        id: f.id,
        source: f.source,
        name: vault.decrypt(f.name_enc),
        size: f.size,
        location: [...(workspaceId === null ? [workspaces.get(f.workspaceId)!] : []), ...f.path].join(' / ')
      }))
      .sort(byName)
  })
  handle('files:createFolder', (_e, projectId: number, parentId: number | null, name: string) => {
    assertFolder(projectId, parentId)
    storage.createFolder(projectId, parentId, fileName(name))
  })
  handle('files:rename', (_e, kind: EntryKind, id: number, name: string) => {
    run(`UPDATE ${table(kind)} SET name_enc = ? WHERE id = ?`, vault.encrypt(fileName(name)), id)
  })
  handle('files:move', (_e, kind: EntryKind, id: number, target: number | null) => {
    const item = get<{ projectId: number }>(`SELECT project_id AS projectId FROM ${table(kind)} WHERE id = ?`, id)
    if (!item) throw new Error(tx('Öğe bulunamadı'))
    assertFolder(item.projectId, target)
    if (kind === 'file') return void run('UPDATE documents SET folder_id = ? WHERE id = ?', target, id)
    // Klasör kendi içine veya alt klasörüne taşınamaz.
    for (let at = target; at !== null; ) {
      if (at === id) throw new Error(tx('Klasör kendi içine taşınamaz'))
      at = get<{ parentId: number | null }>('SELECT parent_id AS parentId FROM folders WHERE id = ?', at)!.parentId
    }
    run('UPDATE folders SET parent_id = ? WHERE id = ?', target, id)
  })
  handle('files:remove', async (_e, kind: EntryKind, id: number) => {
    run(`DELETE FROM ${table(kind)} WHERE id = ?`, id)
    await storage.collectGarbage()
  })

  handle('docs:pick', async (e, projectId: number, folderId: number | null) => {
    assertFolder(projectId, folderId)
    const result = await dialog.showOpenDialog(window(e), { properties: ['openFile', 'multiSelections'] })
    for (const path of result.filePaths) await storage.addPath(projectId, folderId, path)
  })
  handle('docs:addPaths', async (_e, projectId: number, folderId: number | null, paths: string[]) => {
    assertFolder(projectId, folderId)
    for (const path of paths) await storage.addPath(projectId, folderId, path)
  })
  handle('docs:open', (_e, id: number) => storage.openDocument(id))
  handle('docs:export', async (e, id: number) => {
    const result = await dialog.showSaveDialog(window(e), { defaultPath: storage.nameOf(id) })
    if (result.filePath) await storage.exportTo(id, result.filePath)
  })
  registerNotes(handle)
  registerTime(handle)

  // Şifreler renderer'a hiç gönderilmez; yalnızca panoya kopyalanır veya SSH için kullanılır.
  handle('servers:list', (_e, workspaceId: number): Server[] =>
    all<{
      id: number; workspaceId: number; projectId: number | null; name_enc: string; host_enc: string
      port_enc: string; username_enc: string; password_enc: string; notes_enc: string; fingerprint_enc: string | null
    }>(
      `SELECT id, workspace_id AS workspaceId, project_id AS projectId, name_enc, host_enc, port_enc,
              username_enc, password_enc, notes_enc, fingerprint_enc
       FROM servers WHERE workspace_id = ?`,
      workspaceId
    )
      .map((s) => ({
        id: s.id,
        workspaceId: s.workspaceId,
        projectId: s.projectId,
        name: vault.decrypt(s.name_enc),
        host: vault.decrypt(s.host_enc),
        port: Number(vault.decrypt(s.port_enc)),
        username: vault.decrypt(s.username_enc),
        notes: vault.decrypt(s.notes_enc),
        hasPassword: vault.decrypt(s.password_enc) !== '',
        hasHostKey: s.fingerprint_enc !== null
      }))
      .sort(byName)
  )
  handle('servers:save', (_e, s: ServerInput) => {
    const name = required(s.name, tx('Sunucu adı'))
    const host = required(s.host, 'IP / host')
    const username = required(s.username, tx('Kullanıcı adı'))
    if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535) throw new Error(tx('Port 1-65535 arasında olmalı'))
    const fields = [name, host, String(s.port), username, s.notes].map(vault.encrypt)
    if (!s.id) {
      return run(
        'INSERT INTO servers (workspace_id, project_id, name_enc, host_enc, port_enc, username_enc, notes_enc, password_enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        s.workspaceId, s.projectId, ...fields, vault.encrypt(s.password)
      )
    }
    // Adres değişirse kayıtlı sunucu anahtarı geçersizdir.
    const old = get<{ host_enc: string; port_enc: string }>('SELECT host_enc, port_enc FROM servers WHERE id = ?', s.id)
    if (old && (vault.decrypt(old.host_enc) !== host || Number(vault.decrypt(old.port_enc)) !== s.port)) {
      run('UPDATE servers SET fingerprint_enc = NULL WHERE id = ?', s.id)
    }
    run(
      'UPDATE servers SET project_id = ?, name_enc = ?, host_enc = ?, port_enc = ?, username_enc = ?, notes_enc = ? WHERE id = ?',
      s.projectId, ...fields, s.id
    )
    if (s.password) run('UPDATE servers SET password_enc = ? WHERE id = ?', vault.encrypt(s.password), s.id)
    return s.id
  })
  handle('servers:remove', (_e, id: number) => {
    ssh.disconnectWhere((serverId) => serverId === id)
    run('DELETE FROM servers WHERE id = ?', id)
  })
  handle('servers:copyPassword', async (_e, id: number) => {
    const row = get<{ password_enc: string }>('SELECT password_enc FROM servers WHERE id = ?', id)
    if (!row) throw new Error(tx('Sunucu bulunamadı'))
    const password = vault.decrypt(row.password_enc)
    await clipboard.writeText(password)
    // 30 saniye sonra, pano hâlâ aynıysa temizle.
    setTimeout(async () => {
      if ((await clipboard.readText()) === password) clipboard.clear()
    }, 30000)
  })
  handle('servers:forgetHostKey', (_e, id: number) => void run('UPDATE servers SET fingerprint_enc = NULL WHERE id = ?', id))

  handle('ssh:connect', (e, sessionId: string, serverId: number, cols: number, rows: number) =>
    ssh.connect(e.sender, sessionId, serverId, cols, rows)
  )
  ipcMain.on('ssh:write', (_e, id: string, data: string) => ssh.write(id, data))
  ipcMain.on('ssh:resize', (_e, id: string, cols: number, rows: number) => ssh.resize(id, cols, rows))
  ipcMain.on('ssh:disconnect', (_e, id: string) => ssh.disconnect(id))

  registerTasks(handle)

  handle('profile:get', (): Profile => {
    const stored = getMeta('profile')
    const empty: Profile = { name: '', title: '', company: '', email: '', phone: '', about: '', photo: '' }
    return stored ? { ...empty, ...JSON.parse(vault.decrypt(stored)) } : empty
  })
  handle('profile:save', (_e, profile: Profile) => {
    if (profile.photo && !/^data:image\/(jpeg|png);base64,/.test(profile.photo)) throw new Error(tx('Geçersiz fotoğraf'))
    setMeta('profile', vault.encrypt(JSON.stringify(profile)))
  })

  handle('settings:get', () => getSettings())
  handle('settings:save', (_e, patch: Partial<Settings>) => {
    const next = saveSettings(patch)
    if (patch.shortcuts) applyShortcuts()
    refreshTray()
    return next
  })
  handle('settings:testNotification', () => notify('LocalDevDesk', tx('Bildirimler çalışıyor.')))

  const pickFolder = async (e: IpcMainInvokeEvent, title: string): Promise<string | null> =>
    (await dialog.showOpenDialog(window(e), { title, properties: ['openDirectory', 'createDirectory'] })).filePaths[0] ?? null

  handle('backup:history', () => backups.history())
  handle('backup:drives', () => backups.removableDrives())
  handle('backup:pickFolder', (e) => pickFolder(e, tx('Yedek klasörü')))
  handle('backup:run', (_e, target: string) => backups.backup(target, 'manual'))
  handle('backup:restore', (_e, snapshot: string) => backups.restore(snapshot, true))
  handle('backup:restoreFromFolder', async (e) => {
    const folder = await pickFolder(e, tx('Yedek klasörü (snapshots altındaki tarihli klasör)'))
    if (folder) await backups.restore(folder, true)
  })
  // Yeni bilgisayarda: yalnızca henüz kasa yokken girişsiz geri yükleme.
  ipcMain.handle('backup:restoreNew', async (e) => {
    if (getMeta('wrapped')) throw new Error(tx('Kasa zaten var'))
    const folder = await pickFolder(e, tx('Yedek klasörü (snapshots altındaki tarihli klasör)'))
    if (folder) await backups.restore(folder, false)
  })

  registerPlanner(handle)

  handle('clipboard:read', () => clipboard.readText())
  handle('clipboard:write', (_e, text: string) => clipboard.writeText(text))
}
