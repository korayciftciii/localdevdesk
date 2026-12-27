export type ShortcutId = 'quickNote' | 'widget' | 'showApp' | 'lock' | 'sidebar' | 'search'
export type Shortcuts = Record<ShortcutId, string>

/** Boş dize: kısayol kapalı. "global" olanlar uygulama arka plandayken de çalışır. */
export const SHORTCUTS: { id: ShortcutId; global: boolean; label: string; default: string }[] = [
  { id: 'quickNote', global: true, label: 'Hızlı yapışkan not', default: 'Ctrl+Alt+Shift+N' },
  { id: 'widget', global: true, label: 'Widget göster / gizle', default: 'Ctrl+Alt+Shift+W' },
  { id: 'showApp', global: true, label: 'Uygulamayı öne getir', default: '' },
  { id: 'lock', global: true, label: 'Kilitle', default: '' },
  { id: 'search', global: false, label: 'Her şeyde ara', default: 'Ctrl+K' },
  { id: 'sidebar', global: false, label: 'Menüyü daralt / aç', default: 'Ctrl+B' }
]

export const defaultShortcuts = (): Shortcuts => Object.fromEntries(SHORTCUTS.map((s) => [s.id, s.default])) as Shortcuts

/** Basılan tuşları Electron biçimine çevirir; yalnızca Ctrl/Alt içeren birleşimler (ve F tuşları) kabul edilir. */
export function accelerator(e: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; keyCode: number; key: string }): string | null {
  // keyCode klavye düzenine (Q / F) uyar; AltGr ile üretilen karakterlerden etkilenmez.
  const c = e.keyCode
  const key =
    (c >= 65 && c <= 90) || (c >= 48 && c <= 57) ? String.fromCharCode(c)
    : c >= 112 && c <= 123 ? `F${c - 111}`
    : c === 32 ? 'Space'
    : null
  if (!key || (!e.ctrlKey && !e.altKey && !key.startsWith('F'))) return null
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+')
}
