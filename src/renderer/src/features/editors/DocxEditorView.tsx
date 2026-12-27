import { useEffect, useRef, useState } from 'react'
import { DocxEditor, type DocxEditorRef } from '@eigenpal/docx-editor-react'
import '@eigenpal/docx-editor-react/styles.css'
import turkish from '@eigenpal/docx-editor-i18n/tr'
import { locale, tx } from '@/lib/i18n'
import type { EditorProps } from './types'

export default function DocxEditorView({ data, onDirty, register }: EditorProps) {
  const editor = useRef<DocxEditorRef>(null)
  const [buffer] = useState(() => data.slice().buffer)
  // Açılışta editörün kendi düzenlemeleri de onChange üretir; ilk kullanıcı girdisinden sonra sayılır.
  const touched = useRef(false)

  useEffect(() => {
    register(async () => {
      const saved = await editor.current!.save()
      if (!saved) throw new Error(tx('Belge kaydedilemedi'))
      return new Uint8Array(saved)
    })
  }, [])

  return (
    <div className="h-full bg-white text-black [color-scheme:light]" onPointerDownCapture={() => (touched.current = true)} onKeyDownCapture={() => (touched.current = true)}>
      <DocxEditor ref={editor} documentBuffer={buffer} mode="editing" showFileOpen={false} i18n={locale() === 'tr-TR' ? turkish : undefined} onChange={() => touched.current && onDirty()} />
    </div>
  )
}
