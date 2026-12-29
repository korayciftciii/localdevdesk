import type { IpcMainInvokeEvent } from 'electron'
import { all, get, run } from './db'
import { decrypt, encrypt } from './vault'
import { tx } from './i18n'
import type { DiagramInfo } from '../shared/types'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

export function registerDiagrams(handle: Handle): void {
  handle('diagrams:list', (_e, workspaceId: number): DiagramInfo[] =>
    all<{ id: number; title_enc: string; updatedAt: string }>(
      'SELECT id, title_enc, updated_at AS updatedAt FROM diagrams WHERE workspace_id = ? ORDER BY id DESC',
      workspaceId
    ).map(({ title_enc, ...d }) => ({ ...d, title: decrypt(title_enc) }))
  )
  handle('diagrams:body', (_e, id: number): string => {
    const row = get<{ body_enc: string }>('SELECT body_enc FROM diagrams WHERE id = ?', id)
    if (!row) throw new Error(tx('Diyagram bulunamadı'))
    return decrypt(row.body_enc)
  })
  handle('diagrams:create', (_e, workspaceId: number) =>
    run('INSERT INTO diagrams (workspace_id, title_enc, body_enc) VALUES (?, ?, ?)', workspaceId, encrypt(''), encrypt(''))
  )
  // Yalnızca değişen alan yazılır.
  handle('diagrams:save', (_e, id: number, patch: { title?: string; body?: string }) => {
    const touch = "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')"
    if (patch.title !== undefined) run(`UPDATE diagrams SET title_enc = ?, ${touch} WHERE id = ?`, encrypt(patch.title), id)
    if (patch.body !== undefined) run(`UPDATE diagrams SET body_enc = ?, ${touch} WHERE id = ?`, encrypt(patch.body), id)
  })
  handle('diagrams:remove', (_e, id: number) => void run('DELETE FROM diagrams WHERE id = ?', id))
}
