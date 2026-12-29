import { useEffect, useRef, useState } from 'react'
import { basicSetup, EditorView } from 'codemirror'
import { Compartment, EditorState } from '@codemirror/state'
import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { oneDark } from '@codemirror/theme-one-dark'
import { tx } from '@/lib/i18n'
import type { EditorProps } from './types'

const BOM = [0xef, 0xbb, 0xbf]

/** Kod ve metin editörü; onText, canlı önizleme isteyenler içindir. */
export default function TextEditor({ name, data, onDirty, register, onText, external }: EditorProps & {
  onText?: (text: string) => void
  /** Başka pencerede değişen içerik; burada yazılmıyorsa editöre yansıtılır. */
  external?: string
}) {
  // UTF-8 olmayan dosya kaydedilirse Türkçe karakterler bozulur; o yüzden salt okunur açılır.
  const [{ text, readOnly }] = useState(() => {
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(data), readOnly: data.length > 2_000_000 }
    } catch {
      return { text: new TextDecoder('windows-1254').decode(data), readOnly: true }
    }
  })
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView>(null)
  useEffect(() => {
    const view = editor.current
    if (!view || external === undefined || view.hasFocus || external === view.state.doc.toString()) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: external } })
  }, [external])

  useEffect(() => {
    const language = new Compartment()
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const view = new EditorView({
      parent: host.current!,
      doc: text,
      extensions: [
        basicSetup,
        dark ? oneDark : [],
        EditorView.theme({ '&': { height: '100%', fontSize: '13px' } }),
        /\.(md|markdown|txt)$/i.test(name) ? EditorView.lineWrapping : [],
        EditorState.readOnly.of(readOnly),
        language.of([]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          onDirty()
          onText?.(update.state.doc.toString())
        })
      ]
    })
    editor.current = view
    onText?.(text)
    void LanguageDescription.matchFilename(languages, name)?.load().then((support) => view.dispatch({ effects: language.reconfigure(support) }))

    const crlf = text.includes('\r\n')
    const bom = BOM.every((b, i) => data[i] === b)
    register(async () => {
      const value = view.state.doc.toString()
      const body = new TextEncoder().encode(crlf ? value.replace(/\n/g, '\r\n') : value)
      return bom ? new Uint8Array([...BOM, ...body]) : body
    })
    return () => view.destroy()
  }, [])

  return (
    <div className="flex h-full min-h-0 flex-col">
      {readOnly && <p className="border-b px-4 py-1.5 text-xs text-amber-500">{tx('Bu dosya salt okunur açıldı (UTF-8 değil veya çok büyük).')}</p>}
      <div ref={host} aria-label={tx('Dosya içeriği')} className="min-h-0 flex-1 overflow-hidden" />
    </div>
  )
}
