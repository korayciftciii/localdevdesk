import { app, nativeTheme } from 'electron'
import { join } from 'node:path'
import { getMeta, setMeta } from './db'
import { dataDir } from './paths'
import type { Settings } from '../shared/types'
import { defaultShortcuts } from '../shared/shortcuts'

// Gizli değil; kasa kilitliyken de (yedek, bildirim) okunması gerekir.
const defaults = (): Settings => ({
  // Veri klasörü elle yönlendirildiyse (deneme ortamı) yedek de onun yanında kalır.
  backupDir: join(process.env.IS_YONETIM_DATA ? join(dataDir, '..') : app.getPath('documents'), 'IsYonetim-Yedek'),
  backupEveryHours: 24,
  autoLockMinutes: 15,
  closeAction: 'ask',
  theme: 'dark',
  language: 'tr',
  openAtLogin: false,
  shortcuts: defaultShortcuts()
})

export function getSettings(): Settings {
  const saved = JSON.parse(getMeta('settings') ?? '{}') as Partial<Settings>
  // Sonradan eklenen kısayollar varsayılanını alsın.
  return { ...defaults(), ...saved, shortcuts: { ...defaultShortcuts(), ...saved.shortcuts } }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch }
  setMeta('settings', JSON.stringify(next))
  nativeTheme.themeSource = next.theme
  if (app.isPackaged && !process.windowsStore) app.setLoginItemSettings({ openAtLogin: next.openAtLogin, args: ['--hidden'] })
  return next
}
