import { app, BrowserWindow, dialog, Menu, nativeTheme, protocol } from 'electron'
import { join } from 'node:path'
import { registerIpc } from './ipc'
import { clearTemp, collectGarbage } from './storage'
import { disconnectWhere } from './ssh'
import { killWhere } from './terminal'
import { startBackground } from './background'
import { setMain, showWindow } from './windows'
import { serveImages } from './notes'
import { closeStale, stopTimer } from './time'
import { captureProcessErrors, log } from './log'

captureProcessErrors()
import { getSettings, saveSettings } from './settings'
import { tx } from './i18n'

let quitting = false

protocol.registerSchemesAsPrivileged([{ scheme: 'appimg', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#09090b' : '#fafafa',
    title: 'LocalDevDesk',
    // Windows ile açılışta yalnızca tepside başlar.
    show: !process.argv.includes('--hidden'),
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true }
  })
  // Çarpıya basınca: tamamen kapat ya da hatırlatmalar gelsin diye tepside çalışmaya devam et.
  let asking = false
  win.on('close', (e) => {
    const { closeAction } = getSettings()
    if (quitting) return
    e.preventDefault()
    // Widget veya yapışkan not açıkken ana pencereyi kapatmak uygulamayı kapatmaya yetmez.
    if (closeAction === 'quit') return app.quit()
    if (closeAction === 'tray') return win.hide()
    if (asking) return
    asking = true
    void dialog
      .showMessageBox(win, {
        type: 'question',
        title: 'LocalDevDesk',
        message: tx('Uygulama tamamen kapatılsın mı?'),
        detail: tx('Arka planda çalışırsa hatırlatmalar gelmeye devam eder. Tamamen kapatırsan açık SSH oturumları da kapanır.'),
        buttons: [tx('Arka planda çalışsın'), tx('Tamamen kapat'), tx('Vazgeç')],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
        checkboxLabel: tx('Bir daha sorma')
      })
      .then(({ response, checkboxChecked }) => {
        asking = false
        if (response === 2) return
        if (checkboxChecked) saveSettings({ closeAction: response === 0 ? 'tray' : 'quit' })
        if (response === 0) win.hide()
        else app.quit()
      })
  })
  setMain(win)
  // Arayüz hataları da loga düşsün.
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error') log('error', 'ui', 'Arayüz hatası', e.message)
  })
  win.webContents.on('render-process-gone', (_e, details) => log('error', 'ui', `Arayüz süreci kapandı: ${details.reason}`))
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  // Store paketinde kimliği paket verir; elle atanırsa bildirimler kaybolur.
  if (!process.windowsStore) app.setAppUserModelId('io.github.korayciftciii.localdevdesk')
  app.on('second-instance', showWindow)
  app.on('before-quit', () => (quitting = true))
  app.whenReady().then(async () => {
    nativeTheme.themeSource = getSettings().theme
    // Varsayılan menünün Ctrl+W / Ctrl+R kısayolları terminalle çakışır.
    Menu.setApplicationMenu(null)
    log('info', 'app', `Uygulama başladı (v${app.getVersion()})`)
    closeStale()
    serveImages()
    await clearTemp()
    await collectGarbage()
    registerIpc()
    createWindow()
    startBackground(() => app.quit())
  })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    log('info', 'app', 'Uygulama kapandı')
    stopTimer()
    disconnectWhere()
    killWhere()
    void clearTemp()
  })
}
