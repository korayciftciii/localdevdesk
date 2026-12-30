import { useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import {
  addEdge, Background, BackgroundVariant, ConnectionMode, Controls, MiniMap, ReactFlow, ReactFlowProvider,
  reconnectEdge, useEdgesState, useNodesState, useReactFlow
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { DropdownMenu } from 'radix-ui'
import { Download, Redo2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Resizable } from '@/components/resizable'
import { Button } from '@/components/ui/button'
import { fitImage } from '@/lib/image'
import { tx } from '@/lib/i18n'
import { attempt } from '@/lib/utils'
import { CanvasMenu } from './CanvasMenu'
import { CARD_ICONS, CATEGORIES, type Spec } from './catalog'
import { toMermaid, toSvg, type Renderers } from './export'
import { FormatPanel, type AlignMode } from './FormatPanel'
import { LINE, linkStyle, markerDefs, markerId, parse, type Link, type LinkData, type Shape, type ShapeData, type ShapeNodeType } from './model'
import { DRAG, Palette } from './Palette'
import { ShapeNode, Snapshot } from './ShapeNode'

const nodeTypes = { shape: ShapeNode }
const LINES = { step: 'smoothstep', straight: 'straight', curve: 'default' } as const
/** Ctrl+C ile kopyalananlar; başka diyagrama da yapıştırılabilir. */
let clipboard: { nodes: ShapeNodeType[]; edges: Link[] } | null = null

/** Yalnızca kalıcı alanlar yazılır; seçim ve ölçüm bilgisi atılır. */
const serialize = (nodes: ShapeNodeType[], edges: Link[]): string =>
  JSON.stringify({
    nodes: nodes.map(({ id, type, position, width, height, zIndex, data }) => ({ id, type, position, width, height, zIndex, data })),
    edges: edges.map(({ id, source, target, sourceHandle, targetHandle, label, data }) => ({ id, source, target, sourceHandle, targetHandle, label, data }))
  })

/** Kart ikonunu SVG metnine çevirir. */
function iconSvg(shape: Shape): string {
  const Icon = CARD_ICONS[shape]
  if (!Icon) return ''
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() => root.render(<Icon size={24} />))
  const svg = host.innerHTML
  root.unmount()
  return svg
}

const measure: Renderers['measure'] = (text, size, bold) => {
  const context = document.createElement('canvas').getContext('2d')!
  context.font = `${bold ? 600 : 400} ${size}px "Segoe UI", system-ui, sans-serif`
  return context.measureText(text).width
}

async function toPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    // İki kat çözünürlük; çok büyük çizimlerde tuval sınırı aşılmasın.
    const scale = Math.min(2, 8000 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
    if (!blob) throw new Error(tx('Görsel oluşturulamadı'))
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}

type Props = { name: string; body: string; onSave: (body: string) => Promise<unknown> }

export default function Canvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  )
}

function Editor({ name, body, onSave }: Props) {
  const [initial] = useState(() => parse(body))
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Link>(initial.edges)
  const { screenToFlowPosition, deleteElements, getNodes, getEdges } = useReactFlow<ShapeNodeType, Link>()
  const host = useRef<HTMLDivElement>(null)

  // --- otomatik kayıt ---
  const saved = useRef(serialize(initial.nodes, initial.edges))
  const pending = useRef<string>(undefined)
  const timer = useRef<number>(undefined)
  const save = useRef(onSave)
  save.current = onSave
  const flush = () => {
    window.clearTimeout(timer.current)
    const next = pending.current
    if (next === undefined) return
    pending.current = undefined
    void attempt(() => save.current(next))
  }
  useEffect(() => {
    const next = serialize(nodes, edges)
    if (next === saved.current) return
    saved.current = pending.current = next
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }, [nodes, edges])
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  // --- geri al / yinele ---
  const past = useRef<string[]>([])
  const future = useRef<string[]>([])
  const current = () => serialize(getNodes(), getEdges())
  const snapshot = () => {
    const state = current()
    if (past.current.at(-1) !== state) past.current = [...past.current.slice(-99), state]
    future.current = []
  }
  const step = (from: string[], to: string[]) => {
    const now = current()
    let target = from.pop()
    // Değişiklik yapılmadan alınmış noktalar atlanır.
    while (target === now) target = from.pop()
    if (target === undefined) return
    to.push(now)
    const next = parse(target)
    // Seçim kayda geçmez; geri alınca korunur.
    const picked = new Set([...getNodes(), ...getEdges()].filter((x) => x.selected).map((x) => x.id))
    setNodes(next.nodes.map((n) => ({ ...n, selected: picked.has(n.id) })))
    setEdges(next.edges.map((e) => ({ ...e, selected: picked.has(e.id) })))
  }
  const undo = () => step(past.current, future.current)
  const redo = () => step(future.current, past.current)

  const insert = (spec: Spec, at: { x: number; y: number }, data: Partial<ShapeData> = {}, size = spec) => {
    snapshot()
    const position = { x: Math.round((at.x - size.width / 2) / 10) * 10, y: Math.round((at.y - size.height / 2) / 10) * 10 }
    setNodes((list) => [
      ...list.map((n) => ({ ...n, selected: false })),
      {
        id: crypto.randomUUID(), type: 'shape', position, width: size.width, height: size.height, selected: true,
        // Çerçeve diğer bileşenlerin arkasında kalır.
        zIndex: spec.shape === 'frame' ? -1 : 0,
        data: { shape: spec.shape, text: spec.label, ...spec.data, ...data }
      }
    ])
  }
  /** Görünen alanda ortaya en yakın boş yer; yoksa orta. */
  const freeSpot = (size: { width: number; height: number }) => {
    const rect = host.current!.getBoundingClientRect()
    // Üstte geri al çubuğu var.
    const from = screenToFlowPosition({ x: rect.x, y: rect.y + 56 })
    const to = screenToFlowPosition({ x: rect.right, y: rect.bottom })
    const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
    const solid = getNodes().filter((n) => n.data.shape !== 'frame')
    const free = (at: { x: number; y: number }) =>
      solid.every((n) => Math.abs(n.position.x + n.width! / 2 - at.x) >= (n.width! + size.width) / 2 + 20 || Math.abs(n.position.y + n.height! / 2 - at.y) >= (n.height! + size.height) / 2 + 20)
    const range = (start: number, end: number) => Array.from({ length: Math.max(0, Math.floor((end - start) / 30) + 1) }, (_, i) => start + i * 30)
    const distance = (p: { x: number; y: number }) => Math.hypot(p.x - center.x, p.y - center.y)
    const spots = range(from.x + size.width / 2 + 10, to.x - size.width / 2 - 10).flatMap((x) => range(from.y + size.height / 2, to.y - size.height / 2 - 10).map((y) => ({ x, y })))
    return [center, ...spots.sort((a, b) => distance(a) - distance(b))].find(free) ?? center
  }
  const addImage = (file: File) =>
    void attempt(async () => {
      const spec = CATEGORIES().flatMap((c) => c.items).find((s) => s.shape === 'image')!
      const { src, width, height } = await fitImage(file, 1200)
      const scale = Math.min(1, 320 / width)
      const size = { ...spec, width: Math.round(width * scale), height: Math.round(height * scale) }
      insert(spec, freeSpot(size), { src }, size)
    })
  const drop = (event: DragEvent) => {
    const label = event.dataTransfer.getData(DRAG)
    const spec = label && CATEGORIES().flatMap((c) => c.items).find((s) => s.label === label)
    if (!spec) return
    event.preventDefault()
    insert(spec, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
  }

  // Çerçeve sürüklenince içindekiler de taşınır.
  const carried = useRef<{ id: string; from: { x: number; y: number }; items: Map<string, { x: number; y: number }> }>(null)
  const dragStart = (node: ShapeNodeType, dragged: ShapeNodeType[]) => {
    snapshot()
    const moving = new Set(dragged.map((n) => n.id))
    const frames = dragged.filter((n) => n.data.shape === 'frame')
    const items = getNodes().filter((n) => !moving.has(n.id) && frames.some((f) => {
      const x = n.position.x + n.width! / 2
      const y = n.position.y + n.height! / 2
      return n.width! * n.height! < f.width! * f.height! && x >= f.position.x && x <= f.position.x + f.width! && y >= f.position.y && y <= f.position.y + f.height!
    }))
    carried.current = { id: node.id, from: node.position, items: new Map(items.map((n) => [n.id, n.position])) }
  }
  const drag = (node: ShapeNodeType) => {
    const state = carried.current
    if (!state?.items.size || state.id !== node.id) return
    const dx = node.position.x - state.from.x
    const dy = node.position.y - state.from.y
    setNodes((list) => list.map((n) => {
      const from = state.items.get(n.id)
      return from ? { ...n, position: { x: from.x + dx, y: from.y + dy } } : n
    }))
  }

  const pickedNodes = nodes.filter((n) => n.selected)
  const pickedEdges = edges.filter((e) => e.selected)

  /** Verilen öğeleri yeni kimliklerle, biraz kaydırarak ekler ve seçer. */
  const paste = (source: { nodes: ShapeNodeType[]; edges: Link[] }) => {
    if (!source.nodes.length) return
    snapshot()
    const ids = new Map(source.nodes.map((n) => [n.id, crypto.randomUUID()]))
    setNodes((list) => [
      ...list.map((n) => ({ ...n, selected: false })),
      ...source.nodes.map((n) => ({ ...n, id: ids.get(n.id)!, selected: true, position: { x: n.position.x + 20, y: n.position.y + 20 } }))
    ])
    setEdges((list) => [
      ...list.map((e) => ({ ...e, selected: false })),
      ...source.edges.map((e) => ({ ...e, id: crypto.randomUUID(), selected: false, source: ids.get(e.source)!, target: ids.get(e.target)! }))
    ])
  }
  const selection = () => {
    const picked = getNodes().filter((n) => n.selected)
    const ids = new Set(picked.map((n) => n.id))
    return { nodes: picked, edges: getEdges().filter((e) => ids.has(e.source) && ids.has(e.target)) }
  }
  const duplicate = () => paste(selection())
  const copy = () => {
    const next = selection()
    if (next.nodes.length) clipboard = next
  }
  const selectAll = () => {
    setNodes((list) => list.map((n) => ({ ...n, selected: true })))
    setEdges((list) => list.map((e) => ({ ...e, selected: true })))
  }

  const styleNodes = (patch: Partial<ShapeData>, live?: boolean) => {
    if (!live) snapshot()
    setNodes((list) => list.map((n) => (n.selected ? { ...n, data: { ...n.data, ...patch } } : n)))
  }
  const styleEdges = (patch: LinkData, live?: boolean) => {
    if (!live) snapshot()
    setEdges((list) => list.map((e) => (e.selected ? { ...e, data: { ...e.data, ...patch } } : e)))
  }
  const setLabel = (label: string) => setEdges((list) => list.map((e) => (e.selected ? { ...e, label } : e)))

  const align = (mode: AlignMode) => {
    const picked = getNodes().filter((n) => n.selected)
    snapshot()
    const horizontal = mode === 'left' || mode === 'center' || mode === 'right' || mode === 'spreadX'
    const start = (n: ShapeNodeType) => (horizontal ? n.position.x : n.position.y)
    const length = (n: ShapeNodeType) => (horizontal ? n.width! : n.height!)
    const min = Math.min(...picked.map(start))
    const max = Math.max(...picked.map((n) => start(n) + length(n)))
    const next = new Map<string, number>()
    if (mode === 'spreadX' || mode === 'spreadY') {
      // Aradaki boşluklar eşitlenir.
      const gap = (max - min - picked.reduce((sum, n) => sum + length(n), 0)) / (picked.length - 1)
      let at = min
      for (const n of [...picked].sort((a, b) => start(a) - start(b))) {
        next.set(n.id, at)
        at += length(n) + gap
      }
    } else {
      for (const n of picked) {
        next.set(n.id, mode === 'left' || mode === 'top' ? min : mode === 'right' || mode === 'bottom' ? max - length(n) : (min + max - length(n)) / 2)
      }
    }
    setNodes((list) => list.map((n) => (next.has(n.id) ? { ...n, position: { ...n.position, [horizontal ? 'x' : 'y']: next.get(n.id)! } } : n)))
  }
  const layer = (front: boolean) => {
    snapshot()
    const levels = getNodes().map((n) => n.zIndex ?? 0)
    const level = front ? Math.max(...levels) + 1 : Math.min(...levels) - 1
    setNodes((list) => list.map((n) => (n.selected ? { ...n, zIndex: level } : n)))
  }
  const group = () => {
    const picked = getNodes().filter((n) => n.selected)
    const x = Math.min(...picked.map((n) => n.position.x)) - 20
    const y = Math.min(...picked.map((n) => n.position.y)) - 40
    const width = Math.max(...picked.map((n) => n.position.x + n.width!)) + 20 - x
    const height = Math.max(...picked.map((n) => n.position.y + n.height!)) + 20 - y
    const level = Math.min(0, ...picked.map((n) => n.zIndex ?? 0)) - 1
    snapshot()
    setNodes((list) => [
      { id: crypto.randomUUID(), type: 'shape' as const, position: { x, y }, width, height, zIndex: level, selected: true, data: { shape: 'frame' as const, text: tx('Grup') } },
      ...list.map((n) => ({ ...n, selected: false }))
    ])
  }
  const remove = () => void deleteElements({ nodes: pickedNodes, edges: pickedEdges })

  const exportImage = (type: 'png' | 'svg') =>
    void attempt(async () => {
      const { svg, width, height } = toSvg(getNodes(), getEdges(), { measure, icon: iconSvg })
      const file = `${name.replace(/[\\/:*?"<>|]/g, '_').trim() || tx('diyagram')}.${type}`
      if (await window.api.saveText(file, type === 'svg' ? svg : await toPng(svg, width, height))) toast.success(tx('Kaydedildi'))
    })
  const copyMermaid = () =>
    void attempt(async () => {
      await window.api.clipboard.write(toMermaid(getNodes(), getEdges()))
      toast.success(tx('Mermaid kodu kopyalandı'))
    })
  const menuItem = 'cursor-pointer rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent'

  const pasteClipboard = () => {
    if (!clipboard) return
    paste(clipboard)
    // Arka arkaya yapıştırılanlar üst üste binmesin.
    clipboard = { ...clipboard, nodes: clipboard.nodes.map((n) => ({ ...n, position: { x: n.position.x + 20, y: n.position.y + 20 } })) }
  }
  const cut = () => {
    copy()
    remove()
  }

  // --- sağ tık ---
  const pointer = useRef({ x: 0, y: 0 })
  /** Sağ tıklanan öğe seçili değilse yalnızca o seçilir; zaten seçiliyse seçim korunur. */
  const contextMenu = (event: MouseEvent) => {
    const target = event.target as Element
    const hit = target.closest('.react-flow__node, .react-flow__edge, .react-flow__nodesselection, .react-flow__pane')
    // Yazı alanı, araç çubuğu ve küçük haritada menü açılmaz.
    if (!hit || target.closest('textarea')) return event.preventDefault()
    pointer.current = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    if (hit.matches('.react-flow__nodesselection')) return
    const id = hit.getAttribute('data-id')
    if ([...getNodes(), ...getEdges()].some((x) => x.id === id && x.selected)) return
    setNodes((list) => list.map((n) => ({ ...n, selected: n.id === id })))
    setEdges((list) => list.map((e) => ({ ...e, selected: e.id === id })))
  }
  /** Menüden yapıştırınca kopyalananlar tıklanan noktaya gelir. */
  const pasteAt = () => {
    if (!clipboard) return
    const dx = pointer.current.x - Math.min(...clipboard.nodes.map((n) => n.position.x)) - 20
    const dy = pointer.current.y - Math.min(...clipboard.nodes.map((n) => n.position.y)) - 20
    paste({ ...clipboard, nodes: clipboard.nodes.map((n) => ({ ...n, position: { x: n.position.x + dx, y: n.position.y + dy } })) })
  }

  const keys = useRef<Record<string, () => void>>({})
  keys.current = { z: undo, y: redo, d: duplicate, c: copy, a: selectAll, v: pasteClipboard, x: cut }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || (e.target as Element).closest('input, textarea, [role="dialog"]')) return
      const key = e.key.toLowerCase()
      const run = keys.current[e.shiftKey && key === 'z' ? 'y' : key]
      if (!run) return
      run()
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const drawn: Link[] = edges.map((e) => {
    const { start, end, line, color, width, dashed } = linkStyle(e.data)
    return {
      ...e,
      type: LINES[line],
      markerStart: start === 'none' ? undefined : markerId(start, color),
      markerEnd: end === 'none' ? undefined : markerId(end, color),
      style: { stroke: e.selected ? 'var(--primary)' : color, strokeWidth: width, strokeDasharray: dashed ? '6 4' : undefined }
    }
  })
  const colors = [...new Set([LINE, ...edges.map((e) => linkStyle(e.data).color)])]

  return (
    <Snapshot.Provider value={snapshot}>
      <div className="flex min-h-0 flex-1">
        <Resizable side="left" storageKey="diagramPaletteWidth" initial={176} min={140}>
          <Palette onAdd={(spec) => insert(spec, freeSpot(spec))} onImage={addImage} />
        </Resizable>
        <CanvasMenu
          nodes={pickedNodes.length}
          edges={pickedEdges.length}
          canPaste={!!clipboard}
          actions={{ cut, copy, paste: pasteAt, duplicate, front: () => layer(true), back: () => layer(false), group, selectAll, remove }}
        >
          <div
            ref={host}
            onContextMenu={contextMenu}
            className="diagram relative min-w-0 flex-1"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(DRAG)) e.preventDefault()
            }}
            onDrop={drop}
          >
            <svg aria-hidden className="absolute size-0"><defs dangerouslySetInnerHTML={{ __html: markerDefs(colors, 'var(--background)') }} /></svg>
            <ReactFlow
              nodes={nodes}
              edges={drawn}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={(connection) => {
                snapshot()
                setEdges((list) => addEdge({ ...connection, id: crypto.randomUUID(), data: {} }, list))
              }}
              onReconnect={(old, connection) => {
                snapshot()
                // Ekrana özel çizim alanları kayda geçmez; yalnızca uçlar değişir.
                setEdges((list) => reconnectEdge(old, connection, list))
              }}
              onNodeDragStart={(_e, node, dragged) => dragStart(node, dragged)}
              onNodeDrag={(_e, node) => drag(node)}
              onSelectionDragStart={snapshot}
              onBeforeDelete={async () => {
                snapshot()
                return true
              }}
              deleteKeyCode={['Delete', 'Backspace']}
              connectionMode={ConnectionMode.Loose}
              connectionRadius={30}
              elevateNodesOnSelect={false}
              zoomOnDoubleClick={false}
              snapToGrid
              snapGrid={[10, 10]}
              minZoom={0.2}
              fitView
              fitViewOptions={{ maxZoom: 1 }}
            >
              <Background variant={BackgroundVariant.Lines} gap={20} color="var(--border)" />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable />
            </ReactFlow>

            <div className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md border bg-card p-1 shadow-lg">
              <Button variant="ghost" size="icon" title={`${tx('Geri al')} (Ctrl+Z)`} aria-label={tx('Geri al')} onClick={undo}><Undo2 /></Button>
              <Button variant="ghost" size="icon" title={`${tx('Yinele')} (Ctrl+Y)`} aria-label={tx('Yinele')} onClick={redo}><Redo2 /></Button>
            </div>

            <div className="absolute right-2 top-2 z-10">
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button size="sm" variant="secondary" className="shadow-lg" disabled={nodes.length === 0}><Download /> {tx('Dışa aktar')}</Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-48 rounded-md border bg-popover p-1 shadow-xl">
                    <DropdownMenu.Item className={menuItem} onSelect={() => exportImage('png')}>{tx('PNG olarak kaydet')}</DropdownMenu.Item>
                    <DropdownMenu.Item className={menuItem} onSelect={() => exportImage('svg')}>{tx('SVG olarak kaydet')}</DropdownMenu.Item>
                    <DropdownMenu.Item className={menuItem} onSelect={copyMermaid}>{tx('Mermaid kodunu kopyala')}</DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>

            {nodes.length === 0 && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-muted-foreground">
                {tx('Soldan bir bileşen sürükle. Kenarındaki noktadan çekerek bağla, yazmak için çift tıkla.')}
              </p>
            )}
          </div>
        </CanvasMenu>
        {/* Panel hep yerinde durur: seçince açılsaydı tıklanan bileşeni kapatabilirdi. */}
        <Resizable side="right" storageKey="diagramFormatWidth" initial={224} min={200}>
          <FormatPanel
            nodes={pickedNodes}
            edges={pickedEdges}
            onStart={snapshot}
            onNodes={styleNodes}
            onEdges={styleEdges}
            onLabel={setLabel}
            onAlign={align}
          />
        </Resizable>
      </div>
    </Snapshot.Provider>
  )
}
