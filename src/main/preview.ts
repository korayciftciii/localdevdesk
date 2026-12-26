// Web sitesi önizlemesi: sayfa görünmeyen, yalıtılmış bir pencerede açılır ve görüntüsü alınır.
import { BrowserWindow, session } from 'electron'
import type { LinkPreview } from '../shared/types'
import { tx } from './i18n'

export function assertWebUrl(value: string): string {
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`)
  } catch {
    throw new Error(tx('Geçerli bir adres gir'))
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(tx('Yalnızca http ve https adresleri açılır'))
  return url.toString()
}

const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export async function preview(address: string): Promise<LinkPreview> {
  const url = assertWebUrl(address)
  // Bellekte tutulan ayrı oturum: çerezler uygulamaya veya diske karışmaz.
  const isolated = session.fromPartition('preview')
  isolated.setPermissionRequestHandler((_wc, _permission, done) => done(false))
  isolated.removeAllListeners('will-download')
  isolated.on('will-download', (event) => event.preventDefault())

  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 800,
    webPreferences: { session: isolated, offscreen: true, sandbox: true }
  })
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    let timer: NodeJS.Timeout | undefined
    await Promise.race([
      win.loadURL(url),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(tx('Sayfa zamanında yüklenmedi'))), 20000)))
    ]).finally(() => clearTimeout(timer))
    await delay(1200)
    const meta = (await win.webContents.executeJavaScript(`({
      title: document.title,
      description: (document.querySelector('meta[name="description"], meta[property="og:description"]') || {}).content || ''
    })`)) as { title: unknown; description: unknown }
    const shot = await win.webContents.capturePage()
    return {
      url,
      title: String(meta.title).slice(0, 200),
      description: String(meta.description).slice(0, 500),
      image: shot.isEmpty() ? '' : `data:image/jpeg;base64,${shot.resize({ width: 480 }).toJPEG(75).toString('base64')}`
    }
  } catch (error) {
    throw new Error(tx('Önizleme alınamadı: {0}', (error as Error).message))
  } finally {
    win.destroy()
  }
}
