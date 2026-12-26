// Kullanım: npx electron scripts/icon.js  →  build/icon.png
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false })
  await win.loadURL('data:text/html,<canvas></canvas>')
  const url = await win.webContents.executeJavaScript(`(() => {
    const c = document.querySelector('canvas'); c.width = c.height = 512
    const g = c.getContext('2d')
    g.fillStyle = '#111114'; g.beginPath(); g.roundRect(16, 16, 480, 480, 108); g.fill()
    g.strokeStyle = '#34c795'; g.lineWidth = 46; g.lineCap = g.lineJoin = 'round'
    g.beginPath(); g.moveTo(128, 164); g.lineTo(232, 256); g.lineTo(128, 348); g.stroke()
    g.beginPath(); g.moveTo(276, 356); g.lineTo(390, 356); g.stroke()
    return c.toDataURL('image/png')
  })()`)
  writeFileSync(join(__dirname, '..', 'build', 'icon.png'), Buffer.from(url.split(',')[1], 'base64'))
  app.quit()
})
