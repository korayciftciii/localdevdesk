// Sistem tepsisi, hatırlatmalar, otomatik kilit ve otomatik yedek.
import { app, Menu, nativeImage, Notification, powerMonitor, Tray } from 'electron'
import { join } from 'node:path'
import { all, run } from './db'
import { autoDue, backup } from './backup'
import { getSettings } from './settings'
import { decrypt, isUnlocked } from './vault'
import { tx, locale } from './i18n'
import { broadcast, sendMain as send, showWindow, toggleWidget } from './windows'
import { quickNote } from './notes'
import { beat, stopTimer } from './time'
import { log } from './log'
import { applyShortcuts } from './shortcuts'
import type { ShortcutId } from '../shared/shortcuts'

let tray: Tray | null = null
let lockedNoticeShown = false
// Bildirim nesnesi tutulmazsa tıklama olayı çöp toplayıcıya gidebilir.
const open = new Set<Notification>()

export function notify(title: string, body: string, onClick?: () => void): void {
  const notification = new Notification({ title, body })
  open.add(notification)
  notification.on('click', () => {
    showWindow()
    onClick?.()
  })
  notification.on('close', () => open.delete(notification))
  notification.show()
}

interface Due { title: string; body_enc: string; view: string; workspaceId: number; itemId?: number; done: () => void }

function dueReminders(): Due[] {
  const now = new Date()
  const tasks = all<{ id: number; workspaceId: number; title_enc: string }>(
    'SELECT id, workspace_id AS workspaceId, title_enc FROM tasks WHERE reminded = 0 AND completed_at IS NULL AND remind_at <= ?',
    now.toISOString()
  ).map((t) => ({
    title: tx('Görev hatırlatması'), body_enc: t.title_enc, view: 'tasks', workspaceId: t.workspaceId, itemId: t.id,
    done: () => void run('UPDATE tasks SET reminded = 1 WHERE id = ?', t.id)
  }))
  const events = all<{ id: number; workspaceId: number; title_enc: string; start_at: string }>(
    'SELECT id, workspace_id AS workspaceId, title_enc, start_at FROM events WHERE reminded = 0 AND remind_at <= ?',
    now.toISOString()
  ).map((e) => ({
    title: tx('Etkinlik ·') + ' ' + new Date(e.start_at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }),
    body_enc: e.title_enc, view: 'calendar', workspaceId: e.workspaceId,
    done: () => void run('UPDATE events SET reminded = 1 WHERE id = ?', e.id)
  }))
  // Yerel tarihle: yenilemeye remind_days gün kala, her dönem için bir kez.
  const renewals = all<{ id: number; workspaceId: number; name_enc: string; renews_on: string }>(
    `SELECT id, workspace_id AS workspaceId, name_enc, renews_on FROM subscriptions
     WHERE reminded_for IS NOT renews_on AND date('now', 'localtime') >= date(renews_on, '-' || remind_days || ' days')`
  ).map((r) => ({
    title: tx('Yenileme ·') + ' ' + new Date(r.renews_on + 'T00:00').toLocaleDateString(locale()),
    body_enc: r.name_enc, view: 'subscriptions', workspaceId: r.workspaceId,
    done: () => void run('UPDATE subscriptions SET reminded_for = renews_on WHERE id = ?', r.id)
  }))
  return [...tasks, ...events, ...renewals]
}

function checkReminders(): void {
  const due = dueReminders()
  if (!due.length) return
  // Kilitliyken başlık çözülemez: yalnızca genel bir uyarı gösterilir, içerik girişten sonra gelir.
  if (!isUnlocked()) {
    if (!lockedNoticeShown) notify('LocalDevDesk', tx('Bekleyen {0} hatırlatman var. Görmek için giriş yap.', due.length))
    lockedNoticeShown = true
    return
  }
  log('info', 'reminder', `${due.length} hatırlatma gönderildi`)
  for (const item of due) {
    notify(item.title, decrypt(item.body_enc), () => send('app:open', item.view, item.workspaceId, item.itemId))
    item.done()
  }
}

function checkIdle(): void {
  const minutes = getSettings().autoLockMinutes
  if (minutes && isUnlocked() && powerMonitor.getSystemIdleTime() >= minutes * 60) send('app:lockRequest')
}

function checkBackup(): void {
  if (!autoDue()) return
  backup(getSettings().backupDir, 'auto')
    .then(() => log('info', 'backup', 'Otomatik yedek alındı'))
    .catch((error: Error) => {
      log('error', 'backup', 'Otomatik yedek alınamadı', error.message)
      notify(tx('Otomatik yedek alınamadı'), error.message)
    })
}

let quitApp = (): void => {}
const hint = (id: ShortcutId): string => (getSettings().shortcuts[id] ? `  (${getSettings().shortcuts[id]})` : '')
const widgetAction = (): void => (isUnlocked() ? toggleWidget() : showWindow())
const lockAction = (): void => void (isUnlocked() && send('app:lockRequest'))

/** Dil veya kısayol değişince tepsi menüsü yeniden kurulur. */
export function refreshTray(): void {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: tx('Aç'), click: showWindow },
      { label: tx('Hızlı not') + hint('quickNote'), click: quickNote },
      { label: tx('Widget göster / gizle') + hint('widget'), click: widgetAction },
      { label: tx('Kilitle'), click: () => isUnlocked() && send('app:lockRequest') },
      { type: 'separator' },
      { label: tx('Çıkış'), click: quitApp }
    ])
  )
}

export function startBackground(quit: () => void): void {
  const icon = nativeImage.createFromPath(join(app.getAppPath(), 'build/icon.png')).resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.setToolTip('LocalDevDesk')
  quitApp = quit
  refreshTray()
  tray.on('click', showWindow)
  applyShortcuts({ quickNote, widget: widgetAction, showApp: showWindow, lock: lockAction })

  // Bilgisayar kilitlenince veya uykuya geçince kasayı da kilitle.
  for (const event of ['lock-screen', 'suspend'] as const) {
    powerMonitor.on(event as 'suspend', () => {
      // Bilgisayar başında değilken süre işlemez.
      log('info', 'app', 'Bilgisayar kilitlendi veya uykuya geçti')
      stopTimer()
      broadcast('app:changed')
      if (getSettings().autoLockMinutes && isUnlocked()) send('app:lockRequest')
    })
  }

  // Vault henüz kurulmadıysa yedeklenecek bir şey yoktur.
  const hasVault = () => all("SELECT 1 FROM meta WHERE key = 'wrapped'").length > 0
  const slow = () => hasVault() && checkBackup()
  setInterval(() => {
    beat()
    checkReminders()
    checkIdle()
  }, 10_000)
  setInterval(slow, 15 * 60_000)
  setTimeout(slow, 30_000)
}
