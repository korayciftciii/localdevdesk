// Kullanım: npx electron scripts/icon.js  →  build/icon.png ve Store karoları (build/appx)
const { app, BrowserWindow } = require('electron')
const { mkdirSync, writeFileSync } = require('node:fs')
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
  const build = join(__dirname, '..', 'build')
  writeFileSync(join(build, 'icon.png'), Buffer.from(url.split(',')[1], 'base64'))

  // Store karoları: simge ortalanarak her boyuta çizilir.
  mkdirSync(join(build, 'appx'), { recursive: true })
  for (const [name, width, height] of [['StoreLogo', 50, 50], ['Square44x44Logo', 44, 44], ['Square150x150Logo', 150, 150], ['Wide310x150Logo', 310, 150]]) {
    const tile = await win.webContents.executeJavaScript(`new Promise((done) => {
      const image = new Image()
      image.onload = () => {
        const c = document.createElement('canvas'); c.width = ${width}; c.height = ${height}
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'
        const size = ${Math.min(width, height)}
        g.drawImage(image, (${width} - size) / 2, (${height} - size) / 2, size, size)
        done(c.toDataURL('image/png'))
      }
      image.src = '${url}'
    })`)
    writeFileSync(join(build, 'appx', `${name}.png`), Buffer.from(tile.split(',')[1], 'base64'))
  }
  app.quit()
})
