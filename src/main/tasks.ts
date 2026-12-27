// Görevler: dinamik sütunlar, alt görevler, yorumlar, dosya ekleri.
// Bir görevin bitmiş olması completed_at ile izlenir; "tamamlanmış" işaretli bir sütuna girince dolar.
import { BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron'
import { all, get, run, transaction } from './db'
import * as storage from './storage'
import { decrypt, encrypt } from './vault'
import type { Task, TaskColumn, TaskComment, TaskInput } from '../shared/types'
import { tx } from './i18n'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const required = (value: string, label: string): string => {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(tx('{0} boş olamaz', label))
  return trimmed
}
const now = (): string => new Date().toISOString()

/** Workspace'in sütunlarını hazırlar; eski sabit durumlu görevleri sütunlara bağlar. */
function ensureColumns(workspaceId: number): void {
  if (get('SELECT 1 FROM task_columns WHERE workspace_id = ?', workspaceId)) return
  if (!get('SELECT 1 FROM workspaces WHERE id = ?', workspaceId)) return
  transaction(() => {
    const defaults = [['todo', tx('Yapılacak'), 0], ['doing', tx('Yapılıyor'), 0], ['done', tx('Bitti'), 1]] as const
    defaults.forEach(([status, name, isDone], position) => {
      const id = run('INSERT INTO task_columns (workspace_id, name_enc, position, is_done) VALUES (?, ?, ?, ?)', workspaceId, encrypt(name), position, isDone)
      run('UPDATE tasks SET column_id = ? WHERE workspace_id = ? AND column_id IS NULL AND status = ?', id, workspaceId, status)
    })
  })
}

interface ColumnRow { id: number; workspaceId: number; isDone: number }
function column(id: number): ColumnRow {
  const row = get<ColumnRow>('SELECT id, workspace_id AS workspaceId, is_done AS isDone FROM task_columns WHERE id = ?', id)
  if (!row) throw new Error(tx('Sütun bulunamadı'))
  return row
}

const columnsOf = (workspaceId: number): TaskColumn[] =>
  all<{ id: number; name_enc: string; isDone: number }>(
    'SELECT id, name_enc, is_done AS isDone FROM task_columns WHERE workspace_id = ? ORDER BY position, id',
    workspaceId
  ).map((c) => ({ id: c.id, name: decrypt(c.name_enc), isDone: c.isDone === 1 }))

/** Görevi sütuna koyar; sütun "tamamlanmış" ise bitiş zamanını yazar. */
function place(taskId: number, target: ColumnRow): void {
  run('UPDATE tasks SET column_id = ?, completed_at = CASE WHEN ? THEN COALESCE(completed_at, ?) END WHERE id = ?', target.id, target.isDone, now(), taskId)
}

function list(workspaceId: number): Task[] {
  ensureColumns(workspaceId)
  const files = all<{ id: number; taskId: number; name_enc: string; size: number }>(
    'SELECT f.id, f.task_id AS taskId, f.name_enc, f.size FROM task_files f JOIN tasks t ON t.id = f.task_id WHERE t.workspace_id = ? ORDER BY f.id',
    workspaceId
  )
  const comments = all<{ taskId: number; total: number }>(
    'SELECT c.task_id AS taskId, COUNT(*) AS total FROM task_comments c JOIN tasks t ON t.id = c.task_id WHERE t.workspace_id = ? GROUP BY c.task_id',
    workspaceId
  )
  return all<Omit<Task, 'title' | 'notes' | 'files' | 'commentCount'> & { title_enc: string; notes_enc: string }>(
    `SELECT id, workspace_id AS workspaceId, project_id AS projectId, parent_id AS parentId, column_id AS columnId,
            phase_id AS phaseId, estimate_minutes AS estimateMinutes,
            title_enc, notes_enc, priority, due_date AS dueDate, remind_at AS remindAt, completed_at AS completedAt
     FROM tasks WHERE workspace_id = ? ORDER BY priority DESC, due_date IS NULL, due_date, id DESC`,
    workspaceId
  ).map(({ title_enc, notes_enc, ...t }) => ({
    ...t,
    title: decrypt(title_enc),
    notes: decrypt(notes_enc),
    files: files.filter((f) => f.taskId === t.id).map((f) => ({ id: f.id, name: decrypt(f.name_enc), size: f.size })),
    commentCount: comments.find((c) => c.taskId === t.id)?.total ?? 0
  }))
}

function save(t: TaskInput): number {
  const target = column(t.columnId)
  if (target.workspaceId !== t.workspaceId) throw new Error(tx('Sütun bu workspace\'e ait değil'))
  // Alt görev yalnızca tek seviye olur ve projesi üst görevden gelir.
  let projectId = t.projectId
  if (t.parentId !== null) {
    const parent = get<{ projectId: number | null; parentId: number | null; workspaceId: number }>(
      'SELECT project_id AS projectId, parent_id AS parentId, workspace_id AS workspaceId FROM tasks WHERE id = ?', t.parentId
    )
    if (!parent || parent.parentId !== null || parent.workspaceId !== t.workspaceId || t.parentId === t.id) throw new Error(tx('Geçersiz üst görev'))
    projectId = parent.projectId
  }
  // İş paketi yalnızca görevin kendi projesinden olabilir; alt görev üst görevin altında listelenir.
  const phaseId = t.parentId === null && t.phaseId !== null && get('SELECT 1 FROM work_packages WHERE id = ? AND project_id = ?', t.phaseId, projectId) ? t.phaseId : null
  const values = [projectId, encrypt(required(t.title, tx('Başlık'))), encrypt(t.notes), t.priority, t.dueDate, t.remindAt, phaseId, t.estimateMinutes]
  let id = t.id
  if (!id) {
    id = run(
      'INSERT INTO tasks (project_id, title_enc, notes_enc, priority, due_date, remind_at, phase_id, estimate_minutes, workspace_id, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...values, t.workspaceId, t.parentId
    )
  } else {
    // Hatırlatma zamanı değişirse yeniden bildirilir.
    run('UPDATE tasks SET reminded = 0 WHERE id = ? AND remind_at IS NOT ?', id, t.remindAt)
    run('UPDATE tasks SET project_id = ?, title_enc = ?, notes_enc = ?, priority = ?, due_date = ?, remind_at = ?, phase_id = ?, estimate_minutes = ? WHERE id = ?', ...values, id)
    run('UPDATE tasks SET project_id = ? WHERE parent_id = ?', projectId, id)
  }
  place(id, target)
  return id
}

export function registerTasks(handle: Handle): void {
  handle('tasks:board', (_e, workspaceId: number) => {
    const tasks = list(workspaceId)
    return { columns: columnsOf(workspaceId), tasks }
  })
  handle('tasks:save', (_e, t: TaskInput) => save(t))
  handle('tasks:move', (_e, id: number, columnId: number) => {
    const target = column(columnId)
    const task = get<{ workspaceId: number }>('SELECT workspace_id AS workspaceId FROM tasks WHERE id = ?', id)
    if (task?.workspaceId !== target.workspaceId) throw new Error(tx('Görev bulunamadı'))
    place(id, target)
  })
  handle('tasks:remove', async (_e, id: number) => {
    run('DELETE FROM tasks WHERE id = ?', id) // alt görevler, yorumlar ve ekler birlikte silinir
    await storage.collectGarbage()
  })

  handle('columns:save', (_e, c: { id?: number; workspaceId: number; name: string; isDone: boolean }) => {
    const name = encrypt(required(c.name, tx('Sütun adı')))
    if (!c.id) {
      run(
        'INSERT INTO task_columns (workspace_id, name_enc, is_done, position) VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM task_columns WHERE workspace_id = ?))',
        c.workspaceId, name, c.isDone ? 1 : 0, c.workspaceId
      )
      return
    }
    run('UPDATE task_columns SET name_enc = ?, is_done = ? WHERE id = ?', name, c.isDone ? 1 : 0, c.id)
    run('UPDATE tasks SET completed_at = CASE WHEN ? THEN COALESCE(completed_at, ?) END WHERE column_id = ?', c.isDone ? 1 : 0, now(), c.id)
  })
  handle('columns:shift', (_e, id: number, by: -1 | 1) => {
    const ids = columnsOf(column(id).workspaceId).map((c) => c.id)
    const from = ids.indexOf(id)
    const to = from + by
    if (to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    transaction(() => ids.forEach((columnId, position) => run('UPDATE task_columns SET position = ? WHERE id = ?', position, columnId)))
  })
  /** Sütundaki görevler silinmez, komşu sütuna taşınır. */
  handle('columns:remove', (_e, id: number) => {
    const columns = columnsOf(column(id).workspaceId)
    if (columns.length === 1) throw new Error(tx('Son sütun silinemez'))
    const at = columns.findIndex((c) => c.id === id)
    const target = column((columns[at - 1] ?? columns[at + 1]).id)
    transaction(() => {
      for (const t of all<{ id: number }>('SELECT id FROM tasks WHERE column_id = ?', id)) place(t.id, target)
      run('DELETE FROM task_columns WHERE id = ?', id)
    })
  })

  handle('comments:list', (_e, taskId: number): TaskComment[] =>
    all<{ id: number; body_enc: string; createdAt: string }>(
      'SELECT id, body_enc, created_at AS createdAt FROM task_comments WHERE task_id = ? ORDER BY id', taskId
    ).map((c) => ({ id: c.id, body: decrypt(c.body_enc), createdAt: c.createdAt }))
  )
  handle('comments:add', (_e, taskId: number, body: string) => {
    run('INSERT INTO task_comments (task_id, body_enc, created_at) VALUES (?, ?, ?)', taskId, encrypt(required(body, tx('Yorum'))), now())
  })
  handle('comments:remove', (_e, id: number) => void run('DELETE FROM task_comments WHERE id = ?', id))

  /** Dashboard için sayılar ve son hareketler; workspaceId null ise hepsi. */
  handle('dashboard:extra', (_e, workspaceId: number | null) => {
    const count = (table: string): number =>
      get<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table} WHERE (? IS NULL OR workspace_id = ?)`, workspaceId, workspaceId)!.total
    const completed = all<{ taskId: number; workspaceId: number; title_enc: string; at: string }>(
      `SELECT id AS taskId, workspace_id AS workspaceId, title_enc, completed_at AS at FROM tasks
       WHERE completed_at > '1971' AND (? IS NULL OR workspace_id = ?) ORDER BY completed_at DESC LIMIT 10`,
      workspaceId, workspaceId
    ).map((r) => ({ kind: 'completed' as const, taskId: r.taskId, workspaceId: r.workspaceId, title: decrypt(r.title_enc), text: '', at: r.at }))
    const comments = all<{ taskId: number; workspaceId: number; title_enc: string; body_enc: string; at: string }>(
      `SELECT t.id AS taskId, t.workspace_id AS workspaceId, t.title_enc, c.body_enc, c.created_at AS at
       FROM task_comments c JOIN tasks t ON t.id = c.task_id WHERE (? IS NULL OR t.workspace_id = ?) ORDER BY c.id DESC LIMIT 10`,
      workspaceId, workspaceId
    ).map((r) => ({ kind: 'comment' as const, taskId: r.taskId, workspaceId: r.workspaceId, title: decrypt(r.title_enc), text: decrypt(r.body_enc), at: r.at }))
    return {
      activity: [...completed, ...comments].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10),
      counts: { projects: count('(SELECT * FROM projects WHERE is_root = 0)'), servers: count('servers'), notes: count('notes'), links: count('links') }
    }
  })

  handle('tasks:addFiles', async (_e, taskId: number, paths: string[]) => {
    for (const path of paths) await storage.addTaskFile(taskId, path)
  })
  handle('tasks:removeFile', async (_e, fileId: number) => {
    run('DELETE FROM task_files WHERE id = ?', fileId)
    await storage.collectGarbage()
  })
  handle('tasks:openFile', (_e, fileId: number) => storage.openDocument(fileId, 'task_files'))
  handle('tasks:exportFile', async (e, fileId: number) => {
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender)!, {
      defaultPath: storage.nameOf(fileId, 'task_files')
    })
    if (result.filePath) await storage.exportTo(fileId, result.filePath, 'task_files')
  })
}
