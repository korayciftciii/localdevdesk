import type { ReactNode } from 'react'
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignLeft, AlignRight,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Bold, BringToFront, Copy, Group, Italic, SendToBack, Trash2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { linkStyle, PRESETS, tint, type Link, type LinkData, type Marker, type ShapeData, type ShapeNodeType } from './model'

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'spreadX' | 'spreadY'

const ALIGN: [AlignMode, () => string, typeof AlignLeft][] = [
  ['left', () => tx('Sola hizala'), AlignStartVertical], ['center', () => tx('Yatayda ortala'), AlignCenterVertical], ['right', () => tx('Sağa hizala'), AlignEndVertical],
  ['top', () => tx('Üste hizala'), AlignStartHorizontal], ['middle', () => tx('Dikeyde ortala'), AlignCenterHorizontal], ['bottom', () => tx('Alta hizala'), AlignEndHorizontal],
  ['spreadX', () => tx('Yatayda eşit dağıt'), AlignHorizontalSpaceAround], ['spreadY', () => tx('Dikeyde eşit dağıt'), AlignVerticalSpaceAround]
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <div className="flex flex-wrap items-center gap-1">{children}</div>
    </div>
  )
}

function Tool({ title, on, onClick, children }: { title: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="icon" className={cn('size-7 [&_svg]:size-3.5', on && 'bg-accent')} title={title} aria-label={title} aria-pressed={on} onClick={onClick}>
      {children}
    </Button>
  )
}

/** Hazır renkler ve serbest renk seçici. live: seçici sürüklenirken geri alma noktası biriktirmez. */
function Colors({ title, value, options, onPick, onStart }: {
  title: string
  value: string
  options: string[]
  onPick: (color: string, live?: boolean) => void
  onStart: () => void
}) {
  return (
    <Section title={title}>
      {options.map((color) => (
        <button
          key={color}
          aria-label={`${title} ${color || '-'}`}
          title={color === '' ? tx('Varsayılan') : color === 'transparent' ? tx('Saydam') : color}
          className={cn('size-5 rounded-full border', value === color && 'ring-2 ring-foreground')}
          style={{ background: color === 'transparent' ? 'linear-gradient(135deg, transparent 45%, var(--destructive) 45% 55%, transparent 55%)' : color || 'var(--card)' }}
          onClick={() => onPick(color)}
        />
      ))}
      <input type="color" aria-label={`${title}: ${tx('özel renk')}`} title={tx('özel renk')} className="size-6 cursor-pointer bg-transparent" value={/^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7) : '#888888'} onFocus={onStart} onChange={(e) => onPick(e.target.value, true)} />
    </Section>
  )
}

export function FormatPanel({
  nodes, edges, onStart, onNodes, onEdges, onLabel, onAlign, onLayer, onGroup, onDuplicate, onRemove
}: {
  /** Seçili bileşenler ve oklar */
  nodes: ShapeNodeType[]
  edges: Link[]
  onStart: () => void
  onNodes: (patch: Partial<ShapeData>, live?: boolean) => void
  onEdges: (patch: LinkData, live?: boolean) => void
  onLabel: (label: string) => void
  onAlign: (mode: AlignMode) => void
  onLayer: (front: boolean) => void
  onGroup: () => void
  onDuplicate: () => void
  onRemove: () => void
}) {
  const node = nodes[0]?.data
  const edge = edges[0] && linkStyle(edges[0].data)
  const markers: { value: Marker; label: string }[] = [
    { value: 'none', label: tx('Yok') }, { value: 'arrow', label: tx('Ok') }, { value: 'open', label: tx('Açık ok') },
    { value: 'triangle', label: tx('Kalıtım (UML)') }, { value: 'diamond', label: tx('Bileşim (UML)') }, { value: 'diamondOpen', label: tx('Toplama (UML)') },
    { value: 'one', label: tx('Bir (ER)') }, { value: 'many', label: tx('Çok (ER)') }
  ]
  const widths = (current: number, pick: (width: number) => void) =>
    [1, 1.5, 3, 5].map((width) => (
      <Tool key={width} title={`${tx('Kalınlık')} ${width}`} on={current === width} onClick={() => pick(width)}>
        <span className="w-4 rounded bg-current" style={{ height: width }} />
      </Tool>
    ))

  return (
    <aside aria-label={tx('Biçim')} className="flex w-56 shrink-0 flex-col gap-3 overflow-y-auto border-l p-3">
      {!node && !edge && <p className="text-xs text-muted-foreground">{tx('Biçimlendirmek için bir bileşen veya ok seç.')}</p>}
      {node && (
        <>
          <Colors title={tx('Dolgu')} value={node.fill ?? ''} options={['', 'transparent', ...PRESETS.map(tint)]} onStart={onStart} onPick={(fill, live) => onNodes({ fill: live ? tint(fill) : fill }, live)} />
          <Colors title={tx('Kenar')} value={node.stroke ?? ''} options={['', 'transparent', ...PRESETS]} onStart={onStart} onPick={(stroke, live) => onNodes({ stroke }, live)} />
          <Section title={tx('Kenar çizgisi')}>
            {widths(node.strokeWidth ?? 1.5, (strokeWidth) => onNodes({ strokeWidth }))}
            <Button size="sm" variant="ghost" className={cn('h-7 px-2 text-xs', node.dashed && 'bg-accent')} aria-pressed={!!node.dashed} onClick={() => onNodes({ dashed: !node.dashed })}>{tx('Kesikli')}</Button>
          </Section>
          <Colors title={tx('Yazı rengi')} value={node.textColor ?? ''} options={['', '#18181b', '#ffffff', ...PRESETS]} onStart={onStart} onPick={(textColor, live) => onNodes({ textColor }, live)} />
          <Section title={tx('Yazı')}>
            <Select className="w-20" value={String(node.fontSize ?? 14)} onChange={(v) => onNodes({ fontSize: Number(v) })} options={[11, 12, 14, 18, 24, 32].map((s) => ({ value: String(s), label: String(s) }))} />
            <Tool title={tx('Kalın')} on={!!node.bold} onClick={() => onNodes({ bold: !node.bold })}><Bold /></Tool>
            <Tool title={tx('İtalik')} on={!!node.italic} onClick={() => onNodes({ italic: !node.italic })}><Italic /></Tool>
            <Tool title={tx('Yazı sola')} on={node.align === 'left'} onClick={() => onNodes({ align: 'left' })}><AlignLeft /></Tool>
            <Tool title={tx('Yazı ortaya')} on={node.align === 'center'} onClick={() => onNodes({ align: 'center' })}><AlignCenter /></Tool>
            <Tool title={tx('Yazı sağa')} on={node.align === 'right'} onClick={() => onNodes({ align: 'right' })}><AlignRight /></Tool>
          </Section>
          {nodes.length > 1 && (
            <Section title={tx('Hizalama')}>
              {ALIGN.filter(([mode]) => nodes.length > 2 || !mode.startsWith('spread')).map(([mode, label, Icon]) => (
                <Tool key={mode} title={label()} onClick={() => onAlign(mode)}><Icon /></Tool>
              ))}
            </Section>
          )}
          <Section title={tx('Katman')}>
            <Tool title={tx('Öne getir')} onClick={() => onLayer(true)}><BringToFront /></Tool>
            <Tool title={tx('Arkaya gönder')} onClick={() => onLayer(false)}><SendToBack /></Tool>
            <Tool title={tx('Grupla (çerçeveye al)')} onClick={onGroup}><Group /></Tool>
          </Section>
        </>
      )}
      {edge && (
        <>
          <Section title={tx('Ok yazısı')}>
            <Input className="h-8" aria-label={tx('Ok yazısı')} value={String(edges[0].label ?? '')} onFocus={onStart} onChange={(e) => onLabel(e.target.value)} />
          </Section>
          <Section title={tx('Çizgi')}>
            {([['step', tx('Köşeli')], ['straight', tx('Düz')], ['curve', tx('Eğri')]] as const).map(([line, label]) => (
              <Button key={line} size="sm" variant="ghost" className={cn('h-7 px-2 text-xs', edge.line === line && 'bg-accent')} aria-pressed={edge.line === line} onClick={() => onEdges({ line })}>{label}</Button>
            ))}
          </Section>
          <Section title={tx('Başlangıç ucu')}>
            <Select className="w-full" value={edge.start} onChange={(v) => onEdges({ start: v as Marker })} options={markers} />
          </Section>
          <Section title={tx('Bitiş ucu')}>
            <Select className="w-full" value={edge.end} onChange={(v) => onEdges({ end: v as Marker })} options={markers} />
          </Section>
          <Colors title={tx('Çizgi rengi')} value={edges[0].data?.color ?? ''} options={['', ...PRESETS]} onStart={onStart} onPick={(color, live) => onEdges({ color }, live)} />
          <Section title={tx('Çizgi kalınlığı')}>
            {widths(edge.width, (width) => onEdges({ width }))}
            <Button size="sm" variant="ghost" className={cn('h-7 px-2 text-xs', edge.dashed && 'bg-accent')} aria-pressed={edge.dashed} onClick={() => onEdges({ dashed: !edge.dashed })}>{tx('Kesikli')}</Button>
          </Section>
        </>
      )}
      {(node || edge) && <div className="mt-auto flex gap-1 border-t pt-2">
        {node && <Button size="sm" variant="secondary" className="flex-1" title="Ctrl+D" onClick={onDuplicate}><Copy /> {tx('Çoğalt')}</Button>}
        <Button size="sm" variant="ghost" className="flex-1" title="Delete" onClick={onRemove}><Trash2 /> {tx('Sil')}</Button>
      </div>}
    </aside>
  )
}
