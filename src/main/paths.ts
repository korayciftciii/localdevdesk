import { app } from 'electron'
import { join } from 'node:path'

declare const __PROJECT_DIR__: string

// Kurulu uygulama da geliştirme modu da aynı proje klasörünü kullanır (yol build sırasında gömülür).
// Böylece uygulamayı güncellemek veya kaldırmak veriye dokunmaz.
const projectDir = app.isPackaged ? __PROJECT_DIR__ : app.getAppPath()

export const dataDir = process.env.IS_YONETIM_DATA ?? join(projectDir, 'data')
