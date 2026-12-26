import { globalShortcut } from 'electron'
import { SHORTCUTS, type ShortcutId } from '../shared/shortcuts'
import { getSettings } from './settings'
import { log } from './log'

let actions: Partial<Record<ShortcutId, () => void>> = {}
let failed: ShortcutId[] = []

/** Ayarlardaki global kısayolları kaydeder; başka programın tuttuğu birleşimler "failed" olur. */
export function applyShortcuts(next = actions): void {
  actions = next
  globalShortcut.unregisterAll()
  failed = []
  const keys = getSettings().shortcuts
  for (const { id, global } of SHORTCUTS) {
    const action = actions[id]
    if (!global || !keys[id] || !action) continue
    let ok = false
    try {
      ok = globalShortcut.register(keys[id], action)
    } catch {
      ok = false
    }
    if (!ok) {
      failed.push(id)
      log('warn', 'app', `Kısayol kaydedilemedi: ${keys[id]}`)
    }
  }
}

export const failedShortcuts = (): ShortcutId[] => failed
/** Profilde yeni kısayol yakalanırken eskileri tetiklenmesin. */
export const suspendShortcuts = (): void => globalShortcut.unregisterAll()
