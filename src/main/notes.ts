import { BrowserWindow, protocol, type IpcMainInvokeEvent } from 'electron'
import { all, get, getMeta, run, setMeta } from './db'
import * as storage from './storage'
import { decrypt, encrypt, isUnlocked } from './vault'
import * as windows from './windows'
import { tx } from './i18n'
import type { Note, NotePatch } from '../shared/types'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

interface Row {
  id: number; workspaceId: number; projectId: number | null; title_enc: string; body_enc: string
  updatedAt: string; format: Note['format']; color: string; sticky: number
}
const SELECT = `SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc, body_enc,
                       updated_at AS updatedAt, format, color, sticky FROM notes`
const read = ({ title_enc, body_enc, sticky, ...n }: Row): Note => ({ ...n, sticky: sticky === 1, title: decrypt(title_enc), body: decrypt(body_enc) })

export function createNote(workspaceId: number, projectId: number | null, format: 'json' | 'md' = 'json'): number {
  return run(
    'INSERT INTO notes (workspace_id, project_id, title_enc, body_enc, format) VALUES (?, ?, ?, ?, ?)',
    workspaceId, projectId, encrypt(''), encrypt(''), format
  )
}

/** Kısayoldan veya tepsiden: son kullanılan workspace'e yapışkan not. */
export function quickNote(): void {
  if (!isUnlocked()) return windows.showWindow()
  const last = Number(getMeta('lastWorkspace'))
  const workspace = get<{ id: number }>('SELECT id FROM workspaces ORDER BY id = ? DESC, id LIMIT 1', last)
  if (!workspace) return windows.showWindow()
  windows.openSticky(createNote(workspace.id, null))
  windows.broadcast('app:changed')
}

/** appimg://i/<id> adresindeki not görselini yalnızca kasa açıkken çözer. */
export function serveImages(): void {
  protocol.handle('appimg', async (request) => {
    if (!isUnlocked()) return new Response(null, { status: 403 })
    const id = Number(new URL(request.url).pathname.slice(1))
    const image = get<{ hash: string; type: string }>('SELECT hash, type FROM note_images WHERE id = ?', id)
    if (!image) return new Response(null, { status: 404 })
    return new Response(new Uint8Array(await storage.readObject(image.hash)), { headers: { 'content-type': image.type } })
  })
}

export function registerNotes(handle: Handle): void {
  handle('notes:list', (_e, workspaceId: number): Note[] =>
    all<Row>(`${SELECT} WHERE workspace_id = ? ORDER BY updated_at DESC, id DESC`, workspaceId).map(read)
  )
  handle('notes:get', (_e, id: number): Note | null => {
    const row = get<Row>(`${SELECT} WHERE id = ?`, id)
    return row ? read(row) : null
  })
  handle('notes:create', (_e, workspaceId: number, projectId: number | null, markdown?: boolean) =>
    createNote(workspaceId, projectId, markdown ? 'md' : 'json')
  )
  // Yalnızca değişen alanlar yazılır: aynı not iki pencerede açıkken biri diğerini ezmesin.
  handle('notes:update', (_e, id: number, patch: NotePatch) => {
    const set: [string, string | number | null][] = []
    if (patch.title !== undefined) set.push(['title_enc', encrypt(patch.title)])
    if (patch.body !== undefined) set.push(['body_enc', encrypt(patch.body)])
    if (patch.projectId !== undefined) set.push(['project_id', patch.projectId])
    if (patch.color !== undefined) set.push(['color', patch.color])
    if (!set.length) return
    run(
      // Gövdesi yazılan eski düz metin not editör biçimine geçer; Markdown not öyle kalır.
      `UPDATE notes SET ${set.map(([c]) => `${c} = ?`).join(', ')}${patch.body === undefined ? '' : ", format = CASE format WHEN 'md' THEN 'md' ELSE 'json' END"}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`,
      ...set.map(([, v]) => v), id
    )
  })
  handle('notes:remove', async (_e, id: number) => {
    run('DELETE FROM notes WHERE id = ?', id)
    windows.dropMissing()
    await storage.collectGarbage()
  })
  handle('notes:addImage', async (_e, noteId: number, bytes: Uint8Array, type: string) => {
    if (!TYPES.includes(type)) throw new Error(tx('Geçersiz görsel'))
    if (bytes.byteLength > 15 * 1024 * 1024) throw new Error(tx('Görsel en fazla 15 MB olabilir'))
    const hash = await storage.storeBuffer(Buffer.from(bytes))
    const id = run('INSERT INTO note_images (note_id, hash, type) VALUES (?, ?, ?)', noteId, hash, type)
    return `appimg://i/${id}`
  })

  handle('desktop:pin', (_e, noteId: number) => windows.openSticky(noteId))
  handle('desktop:unpin', (_e, noteId: number) => windows.closeSticky(noteId))
  handle('desktop:widget', () => windows.openWidget())
  handle('desktop:closeWidget', () => windows.closeWidget())
  handle('desktop:topmost', (e, value: boolean) => {
    BrowserWindow.fromWebContents(e.sender)?.setAlwaysOnTop(value)
  })
  handle('desktop:workspace', (_e, id: number) => setMeta('lastWorkspace', String(id)))
}
