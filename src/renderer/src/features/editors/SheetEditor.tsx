import { useEffect, useRef, useState } from 'react'
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react'
import '@fortune-sheet/react/dist/index.css'
import { transformExcelToFortune, transformFortuneToExcel } from '@corbe30/fortune-excel'
import type { Sheet } from '@fortune-sheet/core'
import { tx } from '@/lib/i18n'
import { attempt } from '@/lib/utils'
import type { EditorProps } from './types'

export default function SheetEditor({ data, onDirty, register }: EditorProps) {
  const workbook = useRef<WorkbookInstance>(null)
  const [sheets, setSheets] = useState<Sheet[]>()
  const [key, setKey] = useState(0)
  const touched = useRef(false)
  // Tablo veri değişmeden de onChange üretir; içerik son kaydedilenle karşılaştırılır.
  const latest = useRef('')
  const saved = useRef('')
  // Dışa aktarma verinin kendisini de değiştirir; o bildirimler kullanıcı değişikliği değildir.
  const exporting = useRef(false)
  const changed = (next: Sheet[]) => {
    latest.current = JSON.stringify(next.map((s) => [s.name, s.data, s.config]))
    if (!touched.current || exporting.current) saved.current = latest.current
    else if (latest.current !== saved.current) onDirty()
  }

  useEffect(() => {
    const file = new File([data.slice()], 'belge.xlsx')
    void attempt(() => transformExcelToFortune(file, setSheets, setKey, workbook))
    register(async () => {
      exporting.current = true
      const blob = await transformFortuneToExcel(workbook, undefined, false).finally(() => (exporting.current = false))
      saved.current = latest.current
      return new Uint8Array(await blob.arrayBuffer())
    })
  }, [])

  if (!sheets) return <p className="p-6 text-muted-foreground">{tx('Yükleniyor...')}</p>
  return (
    // Hesap tablosu kendi açık renkli teması ile çizilir.
    <div className="h-full bg-white text-black [color-scheme:light]" onPointerDownCapture={() => (touched.current = true)} onKeyDownCapture={() => (touched.current = true)}>
      <Workbook key={key} ref={workbook} data={sheets} onChange={changed} />
    </div>
  )
}
