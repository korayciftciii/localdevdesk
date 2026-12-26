// Takvim, abonelikler ve web siteleri.
import { shell, type IpcMainInvokeEvent } from 'electron'
import { all, get, run } from './db'
import { assertWebUrl, preview } from './preview'
import { decrypt, encrypt } from './vault'
import type { CalendarItem, EventInput, Link, LinkInput, Subscription, SubscriptionInput } from '../shared/types'
import { tx } from './i18n'

type Handle = (channel: string, fn: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const required = (value: string, label: string): string => {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(tx('{0} boş olamaz', label))
  return trimmed
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** Bir sonraki dönem. Ay sonlarında gün kaymasın diye asıl gün (anchor) korunur. */
export function nextRenewal(date: string, cycle: 'monthly' | 'yearly', anchor: number): string {
  const [year, month] = date.split('-').map(Number)
  const target = new Date(year, month - 1 + (cycle === 'monthly' ? 1 : 12), 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(Math.min(anchor, last))}`
}

export function registerPlanner(handle: Handle): void {
  /** Etkinlikler, görev son tarihleri ve yenilemeler; workspaceId null ise hepsi. */
  handle('calendar:list', (_e, workspaceId: number | null): CalendarItem[] => {
    const where = '(? IS NULL OR workspace_id = ?)'
    const events = all<{
      id: number; workspaceId: number; title_enc: string; notes_enc: string; startAt: string; endAt: string | null; remindMinutes: number | null
    }>(
      `SELECT id, workspace_id AS workspaceId, title_enc, notes_enc, start_at AS startAt, end_at AS endAt,
              remind_minutes AS remindMinutes FROM events WHERE ${where}`,
      workspaceId, workspaceId
    ).map(({ title_enc, notes_enc, ...e }) => ({
      ...e, kind: 'event' as const, title: decrypt(title_enc), notes: decrypt(notes_enc),
      done: Date.parse(e.endAt ?? e.startAt) < Date.now()
    }))
    // Biten görevler de listelenir; takvimde üstü çizili görünür.
    const tasks = all<{ id: number; workspaceId: number; title_enc: string; dueDate: string; completedAt: string | null }>(
      `SELECT id, workspace_id AS workspaceId, title_enc, due_date AS dueDate, completed_at AS completedAt FROM tasks
       WHERE due_date IS NOT NULL AND ${where}`,
      workspaceId, workspaceId
    ).map(({ title_enc, dueDate, completedAt, ...t }) => ({
      ...t, kind: 'task' as const, title: decrypt(title_enc), notes: '', startAt: dueDate, endAt: null, remindMinutes: null,
      done: completedAt !== null
    }))

    // Sıradaki yenileme ve ileriki tekrarları (2 yıl) ile geçmişte ödenenler.
    const horizon = `${new Date().getFullYear() + 2}-12-31`
    const renewals = all<{ id: number; workspaceId: number; name_enc: string; renewsOn: string; cycle: string; anchor: number }>(
      `SELECT id, workspace_id AS workspaceId, name_enc, renews_on AS renewsOn, cycle, anchor_day AS anchor FROM subscriptions WHERE ${where}`,
      workspaceId, workspaceId
    ).flatMap(({ name_enc, renewsOn, cycle, anchor, ...s }) => {
      const base = { ...s, kind: 'renewal' as const, title: decrypt(name_enc), notes: '', endAt: null, remindMinutes: null }
      const upcoming = [renewsOn]
      if (cycle !== 'once') {
        for (let next = nextRenewal(renewsOn, cycle as 'monthly' | 'yearly', anchor); next <= horizon; next = nextRenewal(next, cycle as 'monthly' | 'yearly', anchor)) {
          upcoming.push(next)
        }
      }
      const paid = all<{ paidOn: string }>('SELECT paid_on AS paidOn FROM subscription_payments WHERE subscription_id = ?', s.id)
      return [
        ...paid.map((p) => ({ ...base, startAt: p.paidOn, done: true })),
        ...upcoming.map((startAt) => ({ ...base, startAt, done: false }))
      ]
    })
    return [...events, ...tasks, ...renewals]
  })

  handle('events:save', (_e, e: EventInput) => {
    const start = new Date(e.startAt)
    if (Number.isNaN(start.getTime())) throw new Error(tx('Başlangıç zamanı gerekli'))
    if (e.endAt && e.endAt < e.startAt) throw new Error(tx('Bitiş, başlangıçtan önce olamaz'))
    const remindAt = e.remindMinutes === null ? null : new Date(start.getTime() - e.remindMinutes * 60_000).toISOString()
    const values = [encrypt(required(e.title, tx('Başlık'))), encrypt(e.notes), e.startAt, e.endAt, e.remindMinutes, remindAt]
    if (!e.id) {
      run(
        'INSERT INTO events (title_enc, notes_enc, start_at, end_at, remind_minutes, remind_at, workspace_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ...values, e.workspaceId
      )
      return
    }
    run('UPDATE events SET reminded = 0 WHERE id = ? AND remind_at IS NOT ?', e.id, remindAt)
    run('UPDATE events SET title_enc = ?, notes_enc = ?, start_at = ?, end_at = ?, remind_minutes = ?, remind_at = ? WHERE id = ?', ...values, e.id)
  })
  handle('events:remove', (_e, id: number) => void run('DELETE FROM events WHERE id = ?', id))

  handle('subscriptions:list', (_e, workspaceId: number): Subscription[] =>
    all<{
      id: number; workspaceId: number; category: Subscription['category']; cycle: Subscription['cycle']; currency: string
      renewsOn: string; remindDays: number; name_enc: string; amount_enc: string; url_enc: string; notes_enc: string
    }>(
      `SELECT id, workspace_id AS workspaceId, category, cycle, currency, renews_on AS renewsOn, remind_days AS remindDays,
              name_enc, amount_enc, url_enc, notes_enc FROM subscriptions WHERE workspace_id = ? ORDER BY renews_on`,
      workspaceId
    ).map(({ name_enc, amount_enc, url_enc, notes_enc, ...s }) => ({
      ...s,
      name: decrypt(name_enc),
      amount: Number(decrypt(amount_enc)),
      url: decrypt(url_enc),
      notes: decrypt(notes_enc)
    }))
  )
  handle('subscriptions:save', (_e, s: SubscriptionInput) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.renewsOn)) throw new Error(tx('Yenileme tarihi gerekli'))
    if (!Number.isFinite(s.amount) || s.amount < 0) throw new Error(tx('Tutar geçersiz'))
    const url = s.url.trim() ? assertWebUrl(s.url) : ''
    const values = [
      encrypt(required(s.name, tx('Ad'))), s.category, encrypt(String(s.amount)), s.currency, s.cycle, s.renewsOn,
      s.remindDays, encrypt(url), encrypt(s.notes)
    ]
    const anchor = Number(s.renewsOn.slice(8))
    if (!s.id) {
      run(
        `INSERT INTO subscriptions (name_enc, category, amount_enc, currency, cycle, renews_on, remind_days, url_enc, notes_enc, anchor_day, workspace_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...values, anchor, s.workspaceId
      )
      return
    }
    // Tarih değişmediyse asıl gün korunur (31'i olan abonelik Şubat'ta 28'e düşse de).
    run('UPDATE subscriptions SET anchor_day = ?, reminded_for = NULL WHERE id = ? AND renews_on <> ?', anchor, s.id, s.renewsOn)
    run('UPDATE subscriptions SET reminded_for = NULL WHERE id = ? AND remind_days <> ?', s.id, s.remindDays)
    run(
      'UPDATE subscriptions SET name_enc = ?, category = ?, amount_enc = ?, currency = ?, cycle = ?, renews_on = ?, remind_days = ?, url_enc = ?, notes_enc = ? WHERE id = ?',
      ...values, s.id
    )
  })
  handle('subscriptions:renew', (_e, id: number) => {
    const s = get<{ renews_on: string; cycle: string; anchor_day: number }>('SELECT renews_on, cycle, anchor_day FROM subscriptions WHERE id = ?', id)
    if (!s || s.cycle === 'once') return
    run('INSERT INTO subscription_payments (subscription_id, paid_on) VALUES (?, ?)', id, s.renews_on)
    run('UPDATE subscriptions SET renews_on = ? WHERE id = ?', nextRenewal(s.renews_on, s.cycle as 'monthly' | 'yearly', s.anchor_day), id)
  })
  handle('subscriptions:remove', (_e, id: number) => void run('DELETE FROM subscriptions WHERE id = ?', id))

  handle('links:list', (_e, workspaceId: number): Link[] =>
    all<{ id: number; workspaceId: number; projectId: number | null; url_enc: string; title_enc: string; description_enc: string; image_enc: string }>(
      `SELECT id, workspace_id AS workspaceId, project_id AS projectId, url_enc, title_enc, description_enc, image_enc
       FROM links WHERE workspace_id = ?`,
      workspaceId
    )
      .map(({ url_enc, title_enc, description_enc, image_enc, ...l }) => ({
        ...l, url: decrypt(url_enc), title: decrypt(title_enc), description: decrypt(description_enc), image: decrypt(image_enc)
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'tr'))
  )
  handle('links:save', (_e, l: LinkInput) => {
    const url = assertWebUrl(required(l.url, tx('Adres')))
    if (l.image && !l.image.startsWith('data:image/jpeg;base64,')) throw new Error(tx('Geçersiz önizleme'))
    const values = [l.projectId, encrypt(url), encrypt(l.title.trim() || new URL(url).hostname), encrypt(l.description), encrypt(l.image)]
    if (l.id) run('UPDATE links SET project_id = ?, url_enc = ?, title_enc = ?, description_enc = ?, image_enc = ? WHERE id = ?', ...values, l.id)
    else run('INSERT INTO links (project_id, url_enc, title_enc, description_enc, image_enc, workspace_id) VALUES (?, ?, ?, ?, ?, ?)', ...values, l.workspaceId)
  })
  handle('links:remove', (_e, id: number) => void run('DELETE FROM links WHERE id = ?', id))
  handle('links:preview', (_e, url: string) => preview(url))
  handle('links:open', (_e, url: string) => shell.openExternal(assertWebUrl(url)))
}
