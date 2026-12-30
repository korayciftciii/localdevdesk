// Diyagramın veri modeli ve ekranla dışa aktarmanın ortak çizim kuralları.
import type { Edge, Node } from '@xyflow/react'

export type Shape =
  | 'box' | 'pill' | 'ellipse' | 'diamond' | 'document' | 'parallelogram' | 'subprocess' | 'hexagon' | 'triangle' | 'note' | 'text' | 'frame' | 'image'
  | 'database' | 'cloud' | 'server' | 'user' | 'api' | 'service' | 'queue' | 'cache' | 'balancer' | 'firewall' | 'container' | 'web' | 'mobile' | 'storage' | 'func'
  | 'table' | 'class' | 'actor'

export type ShapeData = {
  shape: Shape
  text: string
  /** Boşsa temanın varsayılanı */
  fill?: string
  stroke?: string
  textColor?: string
  strokeWidth?: number
  dashed?: boolean
  fontSize?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: 'left' | 'center' | 'right'
  /** Görsel bileşeni (data URL) */
  src?: string
}
export type ShapeNodeType = Node<ShapeData, 'shape'>

export type Marker = 'none' | 'arrow' | 'open' | 'triangle' | 'diamond' | 'diamondOpen' | 'one' | 'many'
export type LineType = 'step' | 'straight' | 'curve'
export type LinkData = { start?: Marker; end?: Marker; line?: LineType; color?: string; width?: number; dashed?: boolean }
export type Link = Edge<LinkData>

export const LINE = '#8b8b93'
/** Hazır renkler; dolgu için yarı saydam hali kullanılır. */
export const PRESETS = ['#34d399', '#60a5fa', '#a78bfa', '#f472b6', '#fbbf24', '#f87171', '#94a3b8']
export const tint = (color: string): string => `${color}38`

// 100x100 kutuya göre çizilip bileşen boyutuna esnetilir. İlk yol dolguludur, diğerleri yalnızca çizgi.
export const PATHS: Partial<Record<Shape, string[]>> = {
  ellipse: ['M50 1C77 1 99 23 99 50S77 99 50 99 1 77 1 50 23 1 50 1Z'],
  diamond: ['M50 1L99 50L50 99L1 50Z'],
  document: ['M1 1H99V86C76 72 62 72 50 86S22 100 1 86Z'],
  parallelogram: ['M18 1H99L82 99H1Z'],
  subprocess: ['M1 1H99V99H1Z', 'M10 1V99M90 1V99'],
  hexagon: ['M18 1H82L99 50L82 99H18L1 50Z'],
  triangle: ['M50 1L99 99H1Z'],
  note: ['M1 1H84L99 18V99H1Z', 'M84 1V18H99'],
  database: ['M1 14C1 -3 99 -3 99 14V86C99 103 1 103 1 86Z', 'M1 14C1 31 99 31 99 14'],
  cloud: ['M24 88C2 88 -4 56 18 50C12 26 40 14 52 30C62 4 98 16 86 46C106 52 100 88 78 88Z'],
  actor: ['M50 2C60 2 66 8 66 15S60 28 50 28 34 22 34 15 40 2 50 2Z', 'M50 28V56M22 40H78M50 56L26 78M50 56L74 78']
}

/** İlk satırı başlık, diğerleri satır olan bileşenler; "---" satırı ayraç çizer. */
export const isTable = (shape: Shape): boolean => shape === 'table' || shape === 'class'
export const tableHeight = (text: string): number => 30 + Math.max(text.split('\n').length - 1, 1) * 20 + 10

export const labelPlace = (shape: Shape): 'top' | 'center' | 'bottom' =>
  shape === 'frame' ? 'top' : shape === 'actor' || shape === 'image' || shape === 'triangle' ? 'bottom' : 'center'

/** Ok uçları; "auto-start-reverse" ile aynı tanım iki uçta da kullanılır. */
export const markerId = (marker: Marker, color: string): string => `dg-${marker}-${color.replace('#', '')}`
export function markerDefs(colors: string[], background: string): string {
  return colors.flatMap((color) => {
    const stroke = `fill="none" stroke="${color}" stroke-width="1.5"`
    const hollow = `fill="${background}" stroke="${color}" stroke-width="1.2"`
    const shapes: [Marker, string][] = [
      ['arrow', `<path d="M2 1L12 6L2 11Z" fill="${color}"/>`],
      ['open', `<path d="M3 1L12 6L3 11" ${stroke}/>`],
      ['triangle', `<path d="M1 1L11 6L1 11Z" ${hollow}/>`],
      ['diamond', `<path d="M0 6L6 2L12 6L6 10Z" fill="${color}"/>`],
      ['diamondOpen', `<path d="M1 6L6 2.5L11 6L6 9.5Z" ${hollow}/>`],
      ['one', `<path d="M7 1V11" ${stroke}/>`],
      ['many', `<path d="M12 1L2 6L12 11M2 6H12" ${stroke}/>`]
    ]
    return shapes.map(([marker, body]) =>
      `<marker id="${markerId(marker, color)}" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${body}</marker>`
    )
  }).join('')
}

export const linkStyle = (data: LinkData | undefined) => ({
  start: data?.start ?? 'none',
  end: data?.end ?? 'arrow',
  line: data?.line ?? 'step',
  color: data?.color || LINE,
  width: data?.width ?? 1.5,
  dashed: !!data?.dashed
})

export type Body = { nodes: ShapeNodeType[]; edges: Link[] }

/** İlk sürümde kaydedilen renk ve ok yönü alanları yeni biçime çevrilir. */
export function parse(body: string): Body {
  if (!body) return { nodes: [], edges: [] }
  const { nodes, edges } = JSON.parse(body) as Body
  return {
    nodes: nodes.map((n) => {
      const { color, ...data } = n.data as ShapeData & { color?: string }
      return { ...n, data: color ? { ...data, stroke: color, fill: tint(color) } : data }
    }),
    edges: edges.map((e) => {
      const { arrow, dashed, ...data } = (e.data ?? {}) as LinkData & { arrow?: 'end' | 'both' | 'none' }
      return { ...e, data: { ...data, dashed, ...(arrow === 'both' ? { start: 'arrow' as const } : arrow === 'none' ? { end: 'none' as const } : {}) } }
    })
  }
}
