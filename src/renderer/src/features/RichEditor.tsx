import { useEffect, useRef, type ReactNode } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Highlight from '@tiptap/extension-highlight'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { common, createLowlight } from 'lowlight'
import {
  Bold, Code, Heading1, Heading2, Highlighter, ImagePlus, Italic, List, ListChecks, ListOrdered, Minus, Quote,
  SquareCode, Strikethrough, Table, Trash2, Underline
} from 'lucide-react'
import type { Note } from '@shared/types'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

const lowlight = createLowlight(common)

/** Eski düz metin notlar satır satır paragrafa çevrilir; boşluklar aynen korunur. */
export function toDocument(note: Pick<Note, 'body' | 'format'>): JSONContent {
  if (note.format === 'json' && note.body) return JSON.parse(note.body) as JSONContent
  return {
    type: 'doc',
    content: note.body.split(/\r?\n/).map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }))
  }
}

/** Arama ve kopyalama için belgenin düz metni. */
export function plainText(note: Pick<Note, 'body' | 'format'>): string {
  if (note.format !== 'json') return note.body
  if (!note.body) return ''
  const walk = (n: JSONContent): string => {
    if (n.text !== undefined) return n.text
    if (n.type === 'hardBreak') return '\n'
    const inner = (n.content ?? []).map(walk)
    const block = n.content?.[0] && n.content[0].text === undefined && n.content[0].type !== 'hardBreak'
    return inner.join(block ? '\n' : '')
  }
  return walk(JSON.parse(note.body) as JSONContent)
}

export function RichEditor({
  noteId, note, onChange, compact
}: {
  noteId: number
  note: Pick<Note, 'body' | 'format'>
  onChange: (body: string) => void
  compact?: boolean
}) {
  const changed = useRef(onChange)
  changed.current = onChange

  const insertImages = (editor: Editor, files: File[]) =>
    void attempt(async () => {
      for (const file of files) {
        const src = await window.api.notes.addImage(noteId, new Uint8Array(await file.arrayBuffer()), file.type)
        editor.chain().focus().setImage({ src }).run()
      }
    })

  const ref = useRef<Editor | null>(null)
  const takeImages = (data: DataTransfer | null) => {
    const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'))
    if (files.length && ref.current) insertImages(ref.current, files)
    return files.length > 0
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false, link: { openOnClick: false } }),
      CodeBlockLowlight.configure({ lowlight }),
      Image,
      Highlight,
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: tx('Şifreler, sunucu bilgileri, aklına gelenler...') })
    ],
    content: toDocument(note),
    onUpdate: ({ editor }) => changed.current(JSON.stringify(editor.getJSON())),
    editorProps: {
      attributes: { class: 'note-content', spellcheck: 'false', 'aria-label': tx('Not içeriği') },
      handlePaste: (_view, event) => takeImages(event.clipboardData),
      handleDrop: (_view, event) => takeImages(event.dataTransfer)
    }
  })
  ref.current = editor

  // Başka pencerede değiştiyse ve burada yazılmıyorsa içeriği tazele.
  useEffect(() => {
    if (!editor || editor.isFocused) return
    const next = toDocument(note)
    if (JSON.stringify(next) !== JSON.stringify(editor.getJSON())) editor.commands.setContent(next, { emitUpdate: false })
  }, [note.body])

  if (!editor) return null
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-md border bg-card">
      <Toolbar editor={editor} compact={compact} onImages={(files) => insertImages(editor, files)} />
      <EditorContent editor={editor} className="min-h-0 flex-1 cursor-text overflow-y-auto p-4" onClick={(e) => e.target === e.currentTarget && editor.commands.focus('end')} />
    </div>
  )
}

function Toolbar({ editor, compact, onImages }: { editor: Editor; compact?: boolean; onImages: (files: File[]) => void }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'), italic: editor.isActive('italic'), underline: editor.isActive('underline'), strike: editor.isActive('strike'),
      highlight: editor.isActive('highlight'), h1: editor.isActive('heading', { level: 1 }), h2: editor.isActive('heading', { level: 2 }),
      bullet: editor.isActive('bulletList'), ordered: editor.isActive('orderedList'), task: editor.isActive('taskList'),
      quote: editor.isActive('blockquote'), code: editor.isActive('code'), codeBlock: editor.isActive('codeBlock'), table: editor.isActive('table')
    })
  })
  const chain = () => editor.chain().focus()
  const button = (title: string, icon: ReactNode, on: boolean, run: () => void) => (
    <button
      key={title}
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      className={cn('rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4', on && 'bg-accent text-foreground')}
      // Düzenleyicideki seçim kaybolmasın.
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {icon}
    </button>
  )
  return (
    <div role="toolbar" className="flex flex-wrap items-center gap-0.5 border-b p-1">
      {button(tx('Kalın'), <Bold />, active.bold, () => chain().toggleBold().run())}
      {button(tx('İtalik'), <Italic />, active.italic, () => chain().toggleItalic().run())}
      {!compact && button(tx('Altı çizili'), <Underline />, active.underline, () => chain().toggleUnderline().run())}
      {!compact && button(tx('Üstü çizili'), <Strikethrough />, active.strike, () => chain().toggleStrike().run())}
      {button(tx('Vurgula'), <Highlighter />, active.highlight, () => chain().toggleHighlight().run())}
      {!compact && button(tx('Büyük başlık'), <Heading1 />, active.h1, () => chain().toggleHeading({ level: 1 }).run())}
      {!compact && button(tx('Küçük başlık'), <Heading2 />, active.h2, () => chain().toggleHeading({ level: 2 }).run())}
      {button(tx('Madde listesi'), <List />, active.bullet, () => chain().toggleBulletList().run())}
      {!compact && button(tx('Numaralı liste'), <ListOrdered />, active.ordered, () => chain().toggleOrderedList().run())}
      {button(tx('Onay listesi'), <ListChecks />, active.task, () => chain().toggleTaskList().run())}
      {!compact && button(tx('Alıntı'), <Quote />, active.quote, () => chain().toggleBlockquote().run())}
      {!compact && button(tx('Satır içi kod'), <Code />, active.code, () => chain().toggleCode().run())}
      {button(tx('Kod bloğu'), <SquareCode />, active.codeBlock, () => chain().toggleCodeBlock().run())}
      {!compact && button(tx('Tablo ekle'), <Table />, active.table, () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {!compact && button(tx('Ayırıcı çizgi'), <Minus />, false, () => chain().setHorizontalRule().run())}
      <label title={tx('Görsel ekle')} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground">
        <ImagePlus className="size-4" />
        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple aria-label={tx('Görsel ekle')} className="hidden" onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onImages(files)
        }} />
      </label>
      {active.table && (
        <span className="ml-2 flex items-center gap-1 border-l pl-2 text-xs">
          <button type="button" className="rounded px-1.5 py-1 hover:bg-accent" onClick={() => chain().addRowAfter().run()}>+ {tx('Satır')}</button>
          <button type="button" className="rounded px-1.5 py-1 hover:bg-accent" onClick={() => chain().addColumnAfter().run()}>+ {tx('Sütun')}</button>
          <button type="button" className="rounded px-1.5 py-1 hover:bg-accent" onClick={() => chain().deleteRow().run()}>− {tx('Satır')}</button>
          <button type="button" className="rounded px-1.5 py-1 hover:bg-accent" onClick={() => chain().deleteColumn().run()}>− {tx('Sütun')}</button>
          {button(tx('Tabloyu sil'), <Trash2 />, false, () => chain().deleteTable().run())}
        </span>
      )}
    </div>
  )
}
