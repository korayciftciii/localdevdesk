import { useRef, useState } from 'react'
import { MarkdownPane } from './MarkdownEditor'
import TextEditor from './TextEditor'

/** Markdown türündeki notun editörü; gövde düz markdown metnidir. */
export default function MarkdownNote({
  body, onChange, compact, onWiki
}: {
  body: string
  onChange: (body: string) => void
  compact?: boolean
  onWiki?: (name: string) => unknown
}) {
  const [data] = useState(() => new TextEncoder().encode(body))
  const [text, setText] = useState(body)
  const stored = useRef(body)
  stored.current = body
  const typed = useRef(body)

  return (
    <div className="min-h-0 flex-1 overflow-hidden rounded-md border bg-card">
      <MarkdownPane text={text} compact={compact} onWiki={onWiki}>
        <TextEditor
          name="note.md"
          data={data}
          external={body}
          onDirty={() => {}}
          register={() => {}}
          onText={(value) => {
            setText(value)
            // Açılış ve dışarıdan gelen içerik yeniden kaydedilmez.
            if (value !== typed.current && value !== stored.current) onChange(value)
            typed.current = value
          }}
        />
      </MarkdownPane>
    </div>
  )
}
