import { createContext, useContext, useEffect, useState, type CSSProperties } from 'react'
import { Handle, NodeResizer, Position, useReactFlow, type NodeProps } from '@xyflow/react'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CARD_ICONS } from './catalog'
import { isTable, labelPlace, LINE, PATHS, tableHeight, type ShapeNodeType } from './model'

/** Değişiklikten önce geri alma noktası alır. */
export const Snapshot = createContext<() => void>(() => {})

const HANDLES = [['t', Position.Top], ['r', Position.Right], ['b', Position.Bottom], ['l', Position.Left]] as const

export function ShapeNode({ id, data, selected }: NodeProps<ShapeNodeType>) {
  const { updateNode } = useReactFlow<ShapeNodeType>()
  const snapshot = useContext(Snapshot)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!selected) setEditing(false)
  }, [selected])

  const { shape, text } = data
  const stroke = data.stroke || LINE
  const fill = data.fill || (shape === 'text' ? 'transparent' : 'var(--card)')
  const strokeWidth = data.strokeWidth ?? 1.5
  const dash = data.dashed || shape === 'frame' ? '6 4' : undefined
  const paths = PATHS[shape]
  const Icon = CARD_ICONS[shape]
  const table = isTable(shape)
  const framed = shape === 'frame'
  const place = labelPlace(shape)
  const align = data.align ?? (framed || table ? 'left' : 'center')
  const font: CSSProperties = {
    color: data.textColor || undefined,
    fontSize: data.fontSize ?? 14,
    fontWeight: data.bold ? 700 : undefined,
    fontStyle: data.italic ? 'italic' : undefined,
    textDecoration: data.underline ? 'underline' : undefined,
    lineHeight: '20px',
    textAlign: align
  }
  if ((data.fontSize ?? 14) > 14) font.lineHeight = 1.4
  const [title, ...rows] = text.split('\n')

  const editor = editing && (
    <textarea
      autoFocus
      aria-label={tx('Yazı')}
      value={text}
      style={{ ...font, textAlign: align }}
      className={cn('nodrag nowheel relative resize-none bg-transparent outline-none [field-sizing:content]', table ? 'size-full whitespace-pre px-2 py-1' : 'w-[88%]')}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const value = e.target.value
        // Tablo ve sınıf, satır eklendikçe uzar.
        updateNode(id, (node) => ({
          data: { ...node.data, text: value },
          height: table ? Math.max(node.height ?? 0, tableHeight(value)) : node.height
        }))
      }}
      onBlur={() => setEditing(false)}
      // Tablolarda Enter yeni satırdır; diğerlerinde bitirir (Shift+Enter yeni satır).
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && !table)) setEditing(false)
      }}
    />
  )

  return (
    <div
      className={cn('relative flex size-full flex-col items-center gap-1', place === 'top' ? 'justify-start' : place === 'bottom' ? 'justify-end' : 'justify-center', table && 'justify-start gap-0')}
      onDoubleClick={() => {
        snapshot()
        setEditing(true)
      }}
    >
      <NodeResizer isVisible={selected} minWidth={40} minHeight={30} onResizeStart={snapshot} />
      {paths ? (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {paths.map((d, i) => <path key={d} d={d} style={{ fill: i ? 'none' : fill, stroke }} strokeWidth={strokeWidth} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />)}
        </svg>
      ) : shape === 'image' ? (
        data.src && <img src={data.src} alt={text} draggable={false} className="absolute inset-0 size-full object-contain" />
      ) : shape !== 'text' && (
        <div
          className={cn('absolute inset-0', shape === 'pill' ? 'rounded-full' : table ? 'rounded-md' : 'rounded-lg')}
          style={{ border: `${strokeWidth}px ${dash ? 'dashed' : 'solid'} ${stroke}`, background: framed && !data.fill ? `color-mix(in srgb, ${stroke} 8%, transparent)` : fill }}
        />
      )}
      {Icon && <Icon className="relative size-6 shrink-0" style={{ color: stroke }} />}
      {table ? (
        editor || (
          <div className="relative flex size-full flex-col overflow-hidden" style={font}>
            <div className="truncate border-b px-2 text-center font-semibold" style={{ borderColor: stroke, height: 30, lineHeight: '30px' }}>{title}</div>
            <div className="py-1">
              {rows.map((row, i) =>
                row.trim() === '---' ? <div key={i} className="flex h-5 items-center"><span className="w-full border-t" style={{ borderColor: stroke }} /></div>
                  : <div key={i} className="h-5 truncate whitespace-pre px-2">{row}</div>
              )}
            </div>
          </div>
        )
      ) : editor || (
        text && <span className={cn('relative max-w-[88%] whitespace-pre-wrap break-words', framed && 'w-full max-w-full px-3 pt-2 font-medium', shape === 'note' && 'w-full px-1')} style={font}>{text}</span>
      )}
      {!framed && shape !== 'text' && HANDLES.map(([side, position]) => <Handle key={side} id={side} type="source" position={position} />)}
    </div>
  )
}
