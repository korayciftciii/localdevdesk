// Zaman takibi ve WBS iş paketleri. Aynı anda tek sayaç çalışır (ended_at boş olan kayıt).
import { BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron'
import { writeFile } from 'node:fs/promises'
import { all, get, getMeta, run, setMeta, transaction } from './db'
import { decrypt, encrypt } from './vault'
import { tx } from './i18n'
import type { TimeEntry, TimeInput, WorkPackage } from '../shared/types'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const now = (): string => new Date().toISOString()

/** Bitiş zamanı şifresiz olduğundan kasa kilitliyken de durdurulabilir. */
export const stopTimer = (at = now()): void => void run('UPDATE time_entries SET ended_at = ? WHERE ended_at IS NULL', at)

export const isTiming = (): boolean => !!get('SELECT 1 FROM time_entries WHERE ended_at IS NULL')

/** Çalışan sayacın "hâlâ açığım" izi; uygulama çökerse kayıt bu ana kadar sayılır. */
export function beat(): void {
  if (isTiming()) setMeta('timerBeat', now())
}
export function closeStale(): void {
  const last = getMeta('timerBeat')
  run('UPDATE time_entries SET ended_at = MAX(started_at, COALESCE(?, started_at)) WHERE ended_at IS NULL', last ?? null)
}

interface Row {
  id: number; workspaceId: number; projectId: number | null; taskId: number | null
  title_enc: string; note_enc: string; startedAt: string; endedAt: string | null
}
const SELECT = `SELECT id, workspace_id AS workspaceId, project_id AS projectId, task_id AS taskId, title_enc, note_enc,
                       started_at AS startedAt, ended_at AS endedAt FROM time_entries`
const read = ({ title_enc, note_enc, ...e }: Row): TimeEntry => ({ ...e, title: decrypt(title_enc), note: decrypt(note_enc) })

function taskOf(taskId: number): { workspaceId: number; projectId: number | null; title_enc: string } {
  const task = get<{ workspaceId: number; projectId: number | null; title_enc: string }>(
    'SELECT workspace_id AS workspaceId, project_id AS projectId, title_enc FROM tasks WHERE id = ?', taskId
  )
  if (!task) throw new Error(tx('Görev bulunamadı'))
  return task
}

export function registerTime(handle: Handle): void {
  handle('time:list', (_e, workspaceId: number | null) =>
    all<Row>(`${SELECT} WHERE (? IS NULL OR workspace_id = ?) ORDER BY started_at DESC, id DESC`, workspaceId, workspaceId).map(read)
  )
  handle('time:running', () => {
    const row = get<Row>(`${SELECT} WHERE ended_at IS NULL`)
    return row ? read(row) : null
  })
  handle('time:start', (_e, taskId: number) => {
    const task = taskOf(taskId)
    transaction(() => {
      stopTimer()
      run(
        'INSERT INTO time_entries (workspace_id, project_id, task_id, title_enc, note_enc, started_at) VALUES (?, ?, ?, ?, ?, ?)',
        task.workspaceId, task.projectId, taskId, task.title_enc, encrypt(''), now()
      )
    })
    beat()
  })
  handle('time:stop', () => stopTimer())
  handle('time:save', (_e, t: TimeInput) => {
    if (!t.title.trim()) throw new Error(tx('{0} boş olamaz', tx('Başlık')))
    if (!t.startedAt || (t.endedAt !== null && Date.parse(t.endedAt) <= Date.parse(t.startedAt))) {
      throw new Error(tx('Bitiş, başlangıçtan sonra olmalı'))
    }
    const values = [t.projectId, t.taskId, encrypt(t.title.trim()), encrypt(t.note), t.startedAt, t.endedAt]
    if (t.id) run('UPDATE time_entries SET project_id = ?, task_id = ?, title_enc = ?, note_enc = ?, started_at = ?, ended_at = ? WHERE id = ?', ...values, t.id)
    else run('INSERT INTO time_entries (project_id, task_id, title_enc, note_enc, started_at, ended_at, workspace_id) VALUES (?, ?, ?, ?, ?, ?, ?)', ...values, t.workspaceId)
  })
  handle('time:remove', (_e, id: number) => void run('DELETE FROM time_entries WHERE id = ?', id))

  handle('phases:list', (_e, projectId: number): WorkPackage[] =>
    all<{ id: number; name_enc: string }>('SELECT id, name_enc FROM work_packages WHERE project_id = ? ORDER BY position, id', projectId)
      .map((p) => ({ id: p.id, name: decrypt(p.name_enc) }))
  )
  handle('phases:save', (_e, p: { id?: number; projectId: number; name: string }) => {
    if (!p.name.trim()) throw new Error(tx('{0} boş olamaz', tx('Ad')))
    const name = encrypt(p.name.trim())
    if (p.id) return void run('UPDATE work_packages SET name_enc = ? WHERE id = ?', name, p.id)
    run('INSERT INTO work_packages (project_id, name_enc, position) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM work_packages WHERE project_id = ?))', p.projectId, name, p.projectId)
  })
  handle('phases:shift', (_e, id: number, by: -1 | 1) => {
    const ids = all<{ id: number }>('SELECT id FROM work_packages WHERE project_id = (SELECT project_id FROM work_packages WHERE id = ?) ORDER BY position, id', id).map((r) => r.id)
    const from = ids.indexOf(id)
    const to = from + by
    if (from < 0 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    transaction(() => ids.forEach((phase, position) => run('UPDATE work_packages SET position = ? WHERE id = ?', position, phase)))
  })
  /** Görevler silinmez, iş paketsiz kalır. */
  handle('phases:remove', (_e, id: number) => void run('DELETE FROM work_packages WHERE id = ?', id))

  handle('files:saveText', async (e, name: string, content: string | Uint8Array) => {
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender)!, { defaultPath: name })
    // BOM: Excel Türkçe karakterleri doğru okusun.
    if (result.filePath) await writeFile(result.filePath, typeof content === 'string' ? '﻿' + content : content, 'utf8')
    return !!result.filePath
  })
}
