import { app, dialog } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

declare const __PROJECT_DIR__: string

/** İlk kurulumda kullanıcının seçtiği veri klasörü burada tutulur. */
const locationFile = join(app.getPath('userData'), 'location.json')

// Kaynaktan derleyen kendi proje klasöründeki veriyi kullanmaya devam eder (yol build sırasında gömülür).
// Store ve GitHub sürümünü kuranda o klasör yoktur; veri kullanıcının AppData klasörüne yazılır.
const projectData = join(app.isPackaged ? __PROJECT_DIR__ : app.getAppPath(), 'data')
const useProject = !app.isPackaged || existsSync(join(projectData, 'app.db'))
const fallback = useProject ? projectData : join(app.getPath('userData'), 'data')

function chosen(): string | null {
  if (!existsSync(locationFile)) return null
  const { dataDir } = JSON.parse(readFileSync(locationFile, 'utf8')) as { dataDir: string }
  if (existsSync(dataDir)) return dataDir
  // Sürücü takılı değil ya da klasör taşınmış: sessizce boş veriyle açılmasın.
  dialog.showErrorBox('LocalDevDesk', `Veri klasörü bulunamadı, bu açılışta varsayılan klasör kullanılacak.\nData folder not found, using the default one for now.\n\n${dataDir}`)
  return null
}

export const dataDir = process.env.IS_YONETIM_DATA ?? chosen() ?? fallback

/** Yeni klasör bir sonraki açılışta geçerli olur. */
export const rememberDataDir = (path: string): void => writeFileSync(locationFile, JSON.stringify({ dataDir: path }))
