import type { Terminal } from '@xterm/xterm'
import { attempt } from './utils'

/** SSH ve yerel terminallerin ortak görünümü. */
export const TERMINAL_OPTIONS = {
  cursorBlink: true,
  fontFamily: "'Cascadia Mono', Consolas, monospace",
  fontSize: 14,
  scrollback: 5000,
  theme: { background: '#09090b' }
}

/** Ctrl+C seçim varsa kopyalar, Ctrl+V / Ctrl+Shift+V yapıştırır. */
export function clipboardKeys(term: Terminal): void {
  const { clipboard } = window.api
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== 'keydown' || !e.ctrlKey) return true
    const key = e.key.toLowerCase()
    if (key === 'c' && (term.hasSelection() || e.shiftKey)) {
      e.preventDefault()
      if (term.hasSelection()) void attempt(() => clipboard.write(term.getSelection()))
      term.clearSelection()
      return false
    }
    if (key === 'v') {
      e.preventDefault()
      void attempt(async () => term.paste(await clipboard.read()))
      return false
    }
    return true
  })
}
