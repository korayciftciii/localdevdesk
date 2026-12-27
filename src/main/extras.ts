// Proje komutları, her şeyde arama ve uygulama içi dosya önizleme.
import type { IpcMainInvokeEvent } from 'electron'
import { all, get, run, transaction } from './db'
import * as storage from './storage'
import { decrypt, encrypt } from './vault'
import { tx } from './i18n'
import type { Command, CommandInput, PreviewData, SearchItem } from '../shared/types'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const PREVIEW_LIMIT = 50 * 1024 * 1024

/** Editör belgesindeki yazıları toplar; eski düz metin notlar olduğu gibi döner. */
function noteText(body: string, format: string): string {
  if (format !== 'json' || !body) return body
  const walk = (node: { text?: string; content?: unknown[] }): string =>
    node.text ?? (node.content ?? []).map((child) => walk(child as typeof node)).join(' ')
  return walk(JSON.parse(body))
}

export function registerExtras(handle: Handle): void {
  handle('commands:list', (_e, workspaceId: number): Command[] =>
    all<{ id: number; workspaceId: number; projectId: number | null; title_enc: string; command_enc: string; notes_enc: string }>(
      `SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc, command_enc, notes_enc
       FROM commands WHERE workspace_id = ?`,
      workspaceId
    )
      .map(({ title_enc, command_enc, notes_enc, ...c }) => ({ ...c, title: decrypt(title_enc), command: decrypt(command_enc), notes: decrypt(notes_enc) }))
      .sort((a, b) => a.title.localeCompare(b.title, 'tr'))
  )
  handle('commands:save', (_e, c: CommandInput) => {
    const command = c.command.trim()
    if (!command) throw new Error(tx('{0} boş olamaz', tx('Komut')))
    // Başlık boşsa komutun ilk satırı kullanılır.
    const title = c.title.trim() || command.split('\n')[0].slice(0, 80)
    const fields = [title, command, c.notes].map(encrypt)
    if (!c.id) {
      run('INSERT INTO commands (workspace_id, project_id, title_enc, command_enc, notes_enc) VALUES (?, ?, ?, ?, ?)', c.workspaceId, c.projectId, ...fields)
    } else {
      run('UPDATE commands SET project_id = ?, title_enc = ?, command_enc = ?, notes_enc = ? WHERE id = ?', c.projectId, ...fields, c.id)
    }
  })
  handle('commands:remove', (_e, id: number) => void run('DELETE FROM commands WHERE id = ?', id))

  // Tüm workspace'lerdeki kayıtlar; süzme arayüzde yapılır. Şifre ve anahtarlar dahil edilmez.
  handle('search:all', (): SearchItem[] => {
    type Row = { id: number; workspaceId: number; projectId: number | null; a: string; b: string; c: string }
    const rows = (sql: string) => all<Row>(sql)
    const item = (kind: SearchItem['kind'], r: Row, title: string, detail = '', text = ''): SearchItem =>
      ({ kind, id: r.id, workspaceId: r.workspaceId, projectId: r.projectId, title, detail, text })

    return [
      ...rows(`SELECT id, workspace_id AS workspaceId, id AS projectId, name_enc AS a, description_enc AS b FROM projects WHERE is_root = 0`)
        .map((r) => item('project', r, decrypt(r.a), decrypt(r.b))),
      ...rows(`SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc AS a, notes_enc AS b FROM tasks`)
        .map((r) => item('task', r, decrypt(r.a), '', decrypt(r.b))),
      ...all<Row & { format: string }>(`SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc AS a, body_enc AS b, format FROM notes`)
        .map((r) => {
          const text = noteText(decrypt(r.b), r.format)
          return item('note', r, decrypt(r.a) || tx('Başlıksız'), text.slice(0, 120), text)
        }),
      ...rows(`SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc AS a, command_enc AS b, notes_enc AS c FROM commands`)
        .map((r) => item('command', r, decrypt(r.a), decrypt(r.b), decrypt(r.c))),
      ...rows(`SELECT d.id, p.workspace_id AS workspaceId, d.project_id AS projectId, d.name_enc AS a
               FROM documents d JOIN projects p ON p.id = d.project_id`)
        .map((r) => item('file', r, decrypt(r.a))),
      ...rows(`SELECT f.id, t.workspace_id AS workspaceId, t.project_id AS projectId, f.name_enc AS a, t.title_enc AS b
               FROM task_files f JOIN tasks t ON t.id = f.task_id`)
        .map((r) => item('attachment', r, decrypt(r.a), decrypt(r.b))),
      ...rows(`SELECT id, workspace_id AS workspaceId, project_id AS projectId, name_enc AS a, host_enc AS b, notes_enc AS c FROM servers`)
        .map((r) => item('server', r, decrypt(r.a), '', `${decrypt(r.b)} ${decrypt(r.c)}`)),
      ...rows(`SELECT id, workspace_id AS workspaceId, project_id AS projectId, title_enc AS a, url_enc AS b, description_enc AS c FROM links`)
        .map((r) => item('link', r, decrypt(r.a) || decrypt(r.b), decrypt(r.b), decrypt(r.c)))
    ]
  })

  /** Düzenlenen belgeyi kaydeder; ilk seferde orijinalin kopyasını yanına bırakır ve adını döner. */
  handle('preview:save', async (_e, id: number, attachment: boolean, data: Uint8Array, fresh: boolean): Promise<string | null> => {
    const table = attachment ? 'task_files' : 'documents'
    const owner = attachment ? ['task_id'] : ['project_id', 'folder_id']
    const file = get<Record<string, number | null> & { hash: string; size: number; name_enc: string }>(
      `SELECT ${owner.join(', ')}, name_enc, hash, size FROM ${table} WHERE id = ?`, id)
    if (!file) throw new Error(tx('Doküman bulunamadı'))

    const name = decrypt(file.name_enc)
    const dot = name.lastIndexOf('.')
    const backup = dot > 0 ? `${name.slice(0, dot)} (${tx('orijinal')})${name.slice(dot)}` : `${name} (${tx('orijinal')})`
    const hash = await storage.storeBuffer(Buffer.from(data))
    const siblings = all<{ name_enc: string }>(
      `SELECT name_enc FROM ${table} WHERE ${owner.map((c) => `${c} IS ?`).join(' AND ')}`, ...owner.map((c) => file[c]))
    // Orijinal yedeklenmişse veya kendisi yedekse ikinci kopya açılmaz.
    // Yalnızca biçim kaybı olabilecek türlerde; uygulamada yeni oluşturulan boş dosyada gerekmez.
    const keep = !fresh && /\.(docx|xlsx|pdf)$/i.test(name) && !name.includes(`(${tx('orijinal')})`) && !siblings.some((s) => decrypt(s.name_enc) === backup)
    transaction(() => {
      if (keep) {
        run(`INSERT INTO ${table} (${owner.join(', ')}, name_enc, hash, size) VALUES (${owner.map(() => '?').join(', ')}, ?, ?, ?)`,
          ...owner.map((c) => file[c]), encrypt(backup), file.hash, file.size)
      }
      run(`UPDATE ${table} SET hash = ?, size = ? WHERE id = ?`, hash, data.byteLength, id)
    })
    await storage.collectGarbage()
    return keep ? backup : null
  })

  /** Dosya yalnızca bellekte çözülür, diske şifresiz kopya yazılmaz. */
  handle('preview:read', async (_e, id: number, attachment: boolean): Promise<PreviewData> => {
    const table = attachment ? 'task_files' : 'documents'
    const file = get<{ hash: string; size: number }>(`SELECT hash, size FROM ${table} WHERE id = ?`, id)
    if (!file) throw new Error(tx('Doküman bulunamadı'))
    const name = storage.nameOf(id, table)
    return { name, data: file.size > PREVIEW_LIMIT ? null : await storage.readObject(file.hash) }
  })
}
