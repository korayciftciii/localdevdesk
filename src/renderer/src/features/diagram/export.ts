// Diyagramı SVG ve Mermaid metnine çevirir. SVG, ekrandaki temadan bağımsız olarak açık zeminlidir.
import { getBezierPath, getSmoothStepPath, getStraightPath, Position } from '@xyflow/react'
import { isTable, labelPlace, LINE, linkStyle, markerDefs, markerId, PATHS, type Link, type Shape, type ShapeNodeType } from './model'

export interface Renderers {
  measure: (text: string, size: number, bold?: boolean) => number
  /** Kart bileşeninin 24x24 ikonu (SVG); ikonsuz bileşende boş */
  icon: (shape: Shape) => string
}

const INK = '#18181b'
const FONT = 'Segoe UI, system-ui, sans-serif'
const SIDES: Record<string, Position> = { t: Position.Top, r: Position.Right, b: Position.Bottom, l: Position.Left }

const xml = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const box = (n: ShapeNodeType) => ({ x: n.position.x, y: n.position.y, w: n.width ?? 160, h: n.height ?? 70 })

/** SVG satır kaydırmadığı için metin ölçülerek bölünür. */
function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines = ['']
    for (const word of paragraph.split(' ')) {
      const last = lines[lines.length - 1]
      const joined = last ? `${last} ${word}` : word
      if (measure(joined) <= width || !last) lines[lines.length - 1] = joined
      else lines.push(word)
    }
    // Boşluksuz uzun metin harf harf bölünür.
    return lines.flatMap((line) => {
      const parts = ['']
      for (const char of line) {
        if (parts[parts.length - 1] && measure(parts[parts.length - 1] + char) > width) parts.push(char)
        else parts[parts.length - 1] += char
      }
      return parts
    })
  })
}

function drawNode(node: ShapeNodeType, { measure, icon }: Renderers): string {
  const { x, y, w, h } = box(node)
  const data = node.data
  const { shape, text } = data
  const stroke = data.stroke || LINE
  const framed = shape === 'frame'
  const table = isTable(shape)
  const size = data.fontSize ?? 14
  const lineHeight = size > 14 ? size * 1.4 : 20
  const ink = data.textColor || INK
  const align = data.align ?? (framed || table ? 'left' : 'center')
  const pen = `stroke="${stroke}" stroke-width="${data.strokeWidth ?? 1.5}"${data.dashed || framed ? ' stroke-dasharray="6 4"' : ''}`
  // Saydam dolgular beyaz zeminin üzerine bindirilir.
  const fill = data.fill || (framed ? '' : '#ffffff')
  let out = ''

  const paths = PATHS[shape]
  if (paths) {
    const place = `transform="translate(${x} ${y}) scale(${w / 100} ${h / 100})" vector-effect="non-scaling-stroke"`
    if (fill !== 'transparent') out += `<path d="${paths[0]}" fill="#ffffff" ${place}/>`
    out += paths.map((d, i) => `<path d="${d}" fill="${i ? 'none' : fill}" ${pen} ${place}/>`).join('')
  } else if (shape === 'image') {
    if (data.src) out += `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${xml(data.src)}"/>`
  } else if (shape !== 'text') {
    const rect = `x="${x}" y="${y}" width="${w}" height="${h}" rx="${shape === 'pill' ? h / 2 : table ? 6 : 8}"`
    if (framed && !data.fill) out += `<rect ${rect} fill="${stroke}" fill-opacity="0.08" ${pen}/>`
    else out += `${fill === 'transparent' ? '' : `<rect ${rect} fill="#ffffff"/>`}<rect ${rect} fill="${fill}" ${pen}/>`
  } else if (data.fill) out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${data.fill}"/>`

  const style = `fill="${ink}" font-size="${size}"${data.bold || (framed && data.bold !== false) ? ' font-weight="600"' : ''}${data.italic ? ' font-style="italic"' : ''}${data.underline ? ' text-decoration="underline"' : ''}`
  const anchor = (pad: number) =>
    align === 'left' ? `x="${x + pad}"` : align === 'right' ? `x="${x + w - pad}" text-anchor="end"` : `x="${x + w / 2}" text-anchor="middle"`

  if (table) {
    const [title, ...rows] = text.split('\n')
    out += `<text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" fill="${ink}" font-size="${size}" font-weight="600"${data.underline ? ' text-decoration="underline"' : ''}>${xml(title)}</text>`
    out += `<path d="M${x} ${y + 30}H${x + w}" stroke="${stroke}"/>`
    out += rows.map((row, i) => {
      const top = y + 34 + i * 20
      return row.trim() === '---' ? `<path d="M${x + 8} ${top + 10}H${x + w - 8}" stroke="${stroke}"/>` : `<text ${anchor(8)} y="${top + 15}" xml:space="preserve" ${style}>${xml(row)}</text>`
    }).join('')
    return out
  }

  const lines = text ? wrap(text, framed ? w - 24 : w * 0.88, (s) => measure(s, size, data.bold)) : []
  const glyph = icon(shape)
  const iconSpace = glyph ? 28 : 0
  const content = lines.length * lineHeight + iconSpace
  const place = labelPlace(shape)
  let top = place === 'top' ? y + 8 : place === 'bottom' ? y + h - content : y + (h - content) / 2
  if (glyph) {
    out += `<g transform="translate(${x + w / 2 - 12} ${top})" color="${stroke}">${glyph}</g>`
    top += iconSpace
  }
  out += lines.map((line, i) => `<text ${anchor(framed ? 12 : 10)} y="${top + i * lineHeight + lineHeight / 2 + size * 0.35}" ${style}>${xml(line)}</text>`).join('')
  return out
}

export function toSvg(nodes: ShapeNodeType[], edges: Link[], renderers: Renderers): { svg: string; width: number; height: number } {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const point = (node: ShapeNodeType, side: string) => {
    const { x, y, w, h } = box(node)
    return side === 't' ? [x + w / 2, y] : side === 'b' ? [x + w / 2, y + h] : side === 'l' ? [x, y + h / 2] : [x + w, y + h / 2]
  }

  const xs: number[] = []
  const ys: number[] = []
  for (const n of nodes) {
    const { x, y, w, h } = box(n)
    xs.push(x, x + w)
    ys.push(y, y + h)
  }

  const colors = new Set<string>()
  const links = edges.map((e) => {
    const source = byId.get(e.source)
    const target = byId.get(e.target)
    if (!source || !target) return ''
    const from = e.sourceHandle ?? 'b'
    const to = e.targetHandle ?? 't'
    const [sourceX, sourceY] = point(source, from)
    const [targetX, targetY] = point(target, to)
    const { start, end, line, color, width, dashed } = linkStyle(e.data)
    colors.add(color)
    const ends = { sourceX, sourceY, sourcePosition: SIDES[from], targetX, targetY, targetPosition: SIDES[to] }
    const [path, labelX, labelY] = line === 'straight' ? getStraightPath(ends) : line === 'curve' ? getBezierPath(ends) : getSmoothStepPath(ends)
    let out = `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}"${dashed ? ' stroke-dasharray="6 4"' : ''}${end === 'none' ? '' : ` marker-end="url(#${markerId(end, color)})"`}${start === 'none' ? '' : ` marker-start="url(#${markerId(start, color)})"`}/>`
    const label = String(e.label ?? '')
    if (label) {
      const size = renderers.measure(label, 14) + 12
      xs.push(labelX - size / 2, labelX + size / 2)
      out += `<rect x="${labelX - size / 2}" y="${labelY - 11}" width="${size}" height="22" rx="4" fill="#ffffff"/><text x="${labelX}" y="${labelY + 5}" text-anchor="middle" fill="${INK}">${xml(label)}</text>`
    }
    return out
  })

  // Okların bileşenlerin dışına taşan dönüşleri için pay bırakılır.
  const pad = 40
  const minX = Math.min(...xs) - pad
  const minY = Math.min(...ys) - pad
  const width = Math.ceil(Math.max(...xs) + pad - minX)
  const height = Math.ceil(Math.max(...ys) + pad - minY)
  // Katman sırası ekrandaki gibi: arkadakiler, oklar, sonra diğerleri.
  const ordered = [...nodes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
  const draw = (list: ShapeNodeType[]) => list.map((n) => drawNode(n, renderers)).join('')

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}" font-family="${FONT}" font-size="14">` +
    `<defs>${markerDefs([...colors], '#ffffff')}</defs>` +
    `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff"/>` +
    draw(ordered.filter((n) => (n.zIndex ?? 0) < 0)) +
    links.join('') +
    draw(ordered.filter((n) => (n.zIndex ?? 0) >= 0)) +
    '</svg>'
  return { svg, width, height }
}

// Listede olmayan bileşenler düz kutu olur.
const WRAP: Partial<Record<Shape, [string, string]>> = {
  pill: ['([', '])'], ellipse: ['((', '))'], diamond: ['{', '}'], database: ['[(', ')]'], cache: ['[(', ')]'], storage: ['[(', ')]'],
  cloud: ['(', ')'], server: ['[[', ']]'], subprocess: ['[[', ']]'], queue: ['[[', ']]'], user: ['([', '])'], actor: ['([', '])'],
  hexagon: ['{{', '}}'], balancer: ['{{', '}}'], parallelogram: ['[/', '/]']
}

const label = (text: string): string => `"${text.replace(/#/g, '#35;').replace(/"/g, '#quot;').replace(/\r?\n/g, '<br/>') || ' '}"`

export function toMermaid(nodes: ShapeNodeType[], edges: Link[]): string {
  const ids = new Map(nodes.map((n, i) => [n.id, `${n.data.shape === 'frame' ? 'g' : 'n'}${i + 1}`]))
  const center = (n: ShapeNodeType) => ({ x: box(n).x + box(n).w / 2, y: box(n).y + box(n).h / 2 })
  const area = (n: ShapeNodeType) => box(n).w * box(n).h
  const frames = nodes.filter((n) => n.data.shape === 'frame')
  // Her öğe, merkezini içeren en küçük çerçeveye aittir.
  const parent = new Map(nodes.map((n) => {
    const c = center(n)
    const holder = frames
      .filter((f) => f !== n && area(f) > area(n) && c.x >= box(f).x && c.x <= box(f).x + box(f).w && c.y >= box(f).y && c.y <= box(f).y + box(f).h)
      .sort((a, b) => area(a) - area(b))[0]
    return [n.id, holder?.id]
  }))

  const tree = (holder: string | undefined, indent: string): string[] =>
    nodes.filter((n) => parent.get(n.id) === holder).flatMap((n) => {
      const id = ids.get(n.id)!
      if (n.data.shape === 'frame') return [`${indent}subgraph ${id}[${label(n.data.text)}]`, ...tree(n.id, indent + '  '), `${indent}end`]
      const [open, close] = WRAP[n.data.shape] ?? ['[', ']']
      return [`${indent}${id}${open}${label(n.data.text)}${close}`]
    })

  // Bağlantılar ağırlıkla yataysa soldan sağa, değilse yukarıdan aşağı.
  let spread = 0
  const links = edges.flatMap((e) => {
    const source = nodes.find((n) => n.id === e.source)
    const target = nodes.find((n) => n.id === e.target)
    if (!source || !target) return []
    spread += Math.abs(center(target).x - center(source).x) - Math.abs(center(target).y - center(source).y)
    const { start, end, dashed } = linkStyle(e.data)
    // Mermaid akış şemasında yalnızca ok var/yok bilgisi taşınır; ER ve UML uçları oka döner.
    const both = start !== 'none' && end !== 'none'
    const line = start === 'none' && end === 'none' ? (dashed ? '-.-' : '---') : `${both ? '<' : ''}${dashed ? '-.->' : '-->'}`
    const [from, to] = start !== 'none' && end === 'none' ? [e.target, e.source] : [e.source, e.target]
    const text = String(e.label ?? '')
    return [`  ${ids.get(from)} ${line}${text ? `|${label(text)}|` : ''} ${ids.get(to)}`]
  })
  const styles = nodes.flatMap((n) => {
    const rules = [n.data.fill && n.data.fill !== 'transparent' && `fill:${n.data.fill}`, n.data.stroke && n.data.stroke !== 'transparent' && `stroke:${n.data.stroke},stroke-width:2px`].filter(Boolean)
    return rules.length ? [`  style ${ids.get(n.id)} ${rules.join(',')}`] : []
  })

  return [`flowchart ${spread > 0 ? 'LR' : 'TD'}`, ...tree(undefined, '  '), ...links, ...styles].join('\n')
}
