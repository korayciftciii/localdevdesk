// Ana pencere ile masaüstündeki yapışkan notlar ve widget.
import { app, BrowserWindow, nativeTheme, screen } from 'electron'
import { join } from 'node:path'
import { all, get, getMeta, run, setMeta } from './db'
import { isUnlocked } from './vault'

let main: BrowserWindow | null = null
const stickies = new Map<number, BrowserWindow>()
let widget: BrowserWindow | null = null
let quitting = false
app.on('before-quit', () => (quitting = true))

export const setMain = (win: BrowserWindow): void => void (main = win)

export function showWindow(): void {
  if (!main || main.isDestroyed()) return
  if (main.isMinimized()) main.restore()
  main.show()
  main.focus()
}
export const sendMain = (channel: string, ...args: unknown[]): void => main?.webContents.send(channel, ...args)

/** Gönderen dışındaki tüm pencerelere olay yollar. */
export function broadcast(channel: string, except?: Electron.WebContents, ...args: unknown[]): void {
  for (const win of BrowserWindow.getAllWindows()) if (win.webContents !== except) win.webContents.send(channel, ...args)
}

type Bounds = { x: number; y: number; width: number; height: number }

/** Kayıtlı konum ekran dışında kaldıysa (monitör çıkarıldıysa) yok sayılır. */
function visible(json: string | null | undefined): Partial<Bounds> {
  if (!json) return {}
  const b = JSON.parse(json) as Bounds
  const inside = screen.getAllDisplays().some(({ workArea: a }) =>
    b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y >= a.y - 10 && b.y < a.y + a.height - 40)
  return inside ? b : { width: b.width, height: b.height }
}

function float(hash: string, bounds: Partial<Bounds>, size: { width: number; height: number }, save: (b: string) => void): BrowserWindow {
  const win = new BrowserWindow({
    ...size,
    ...bounds,
    minWidth: 220,
    minHeight: 180,
    frame: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#18181b' : '#ffffff',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true }
  })
  let timer: NodeJS.Timeout
  const remember = (): void => {
    clearTimeout(timer)
    timer = setTimeout(() => !win.isDestroyed() && save(JSON.stringify(win.getBounds())), 400)
  }
  win.on('moved', remember)
  win.on('resized', remember)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  return win
}

export function openSticky(noteId: number): void {
  const existing = stickies.get(noteId)
  if (existing) return existing.show()
  const note = get<{ bounds: string | null }>('SELECT bounds FROM notes WHERE id = ?', noteId)
  if (!note) return
  run('UPDATE notes SET sticky = 1 WHERE id = ?', noteId)
  // Üst üste açılmasınlar diye her yeni not biraz kaydırılır.
  const area = screen.getPrimaryDisplay().workArea
  const step = (stickies.size % 8) * 28
  const win = float(`sticky/${noteId}`, { x: area.x + area.width - 340 - step, y: area.y + 40 + step, ...visible(note.bounds) },
    { width: 300, height: 320 }, (b) => run('UPDATE notes SET bounds = ? WHERE id = ?', b, noteId))
  stickies.set(noteId, win)
  win.on('closed', () => stickies.delete(noteId))
}

/** Masaüstünden kaldırır; not silinmez. */
export function closeSticky(noteId: number): void {
  run('UPDATE notes SET sticky = 0 WHERE id = ?', noteId)
  stickies.get(noteId)?.destroy()
}

export function openWidget(): void {
  if (widget) return widget.show()
  setMeta('widgetOpen', '1')
  const area = screen.getPrimaryDisplay().workArea
  widget = float('widget', { x: area.x + area.width - 340, y: area.y + area.height - 500, ...visible(getMeta('widgetBounds')) },
    { width: 320, height: 480 }, (b) => setMeta('widgetBounds', b))
  widget.on('closed', () => {
    widget = null
  })
}
export function closeWidget(): void {
  setMeta('widgetOpen', '0')
  widget?.destroy()
}
export const toggleWidget = (): void => (widget ? closeWidget() : openWidget())

/** Girişten sonra masaüstünde duranlar geri gelir. */
export function restoreFloating(): void {
  if (quitting || !isUnlocked()) return
  if (getMeta('widgetOpen') === '1') openWidget()
  for (const { id } of all<{ id: number }>('SELECT id FROM notes WHERE sticky = 1')) openSticky(id)
}

/** Silinen notların açık pencereleri kapatılır. */
export function dropMissing(): void {
  for (const [id, win] of stickies) if (!get('SELECT 1 FROM notes WHERE id = ?', id)) win.destroy()
}
