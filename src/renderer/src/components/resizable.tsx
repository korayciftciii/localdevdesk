import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** İç kenarından sürüklenerek boyutlanan panel. Boyut hatırlanır; çift tıklama varsayılana döndürür. */
export function Resizable({ side, storageKey, initial, min, max = 420, children }: {
  /** Panelin ana içeriğe göre yeri */
  side: 'left' | 'right' | 'bottom'
  storageKey: string
  initial: number
  min: number
  max?: number
  children: ReactNode
}) {
  const clamp = (value: number) => Math.min(max, Math.max(min, value))
  const [size, setSize] = useState(() => clamp(Number(localStorage.getItem(storageKey)) || initial))
  const resize = (value: number) => {
    const next = clamp(value)
    localStorage.setItem(storageKey, String(next))
    setSize(next)
  }
  const bottom = side === 'bottom'
  // Sağdaki ve alttaki panel içeriye doğru çekildikçe büyür.
  const sign = side === 'left' ? 1 : -1

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    const from = bottom ? event.clientY : event.clientX
    handle.setPointerCapture(event.pointerId)
    handle.onpointermove = (e) => resize(size + ((bottom ? e.clientY : e.clientX) - from) * sign)
    handle.onlostpointercapture = () => (handle.onpointermove = null)
  }
  const keyDown = (event: KeyboardEvent) => {
    const step = event.key === (bottom ? 'ArrowDown' : 'ArrowRight') ? 16 : event.key === (bottom ? 'ArrowUp' : 'ArrowLeft') ? -16 : 0
    if (!step) return
    event.preventDefault()
    resize(size + step * sign)
  }

  return (
    <div className={cn('relative flex shrink-0', bottom && 'flex-col')} style={bottom ? { height: size } : { width: size }}>
      {children}
      <div
        role="separator"
        aria-orientation={bottom ? 'horizontal' : 'vertical'}
        aria-label={bottom ? tx('Panel yüksekliği') : tx('Panel genişliği')}
        aria-valuenow={size}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        className={cn('absolute z-20 touch-none outline-none hover:bg-primary/50 focus-visible:bg-primary/50 active:bg-primary', bottom ? 'inset-x-0 -top-[3px] h-1.5 cursor-row-resize' : 'inset-y-0 w-1.5 cursor-col-resize', side === 'left' ? '-right-[3px]' : side === 'right' && '-left-[3px]')}
        onPointerDown={start}
        onDoubleClick={() => resize(initial)}
        onKeyDown={keyDown}
      />
    </div>
  )
}
