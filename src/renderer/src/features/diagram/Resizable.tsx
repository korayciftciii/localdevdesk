import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { tx } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** İç kenarından sürüklenerek genişletilen yan panel. Genişlik hatırlanır; çift tıklama varsayılana döndürür. */
export function Resizable({ side, storageKey, initial, min, max = 420, children }: {
  /** Panelin tuvale göre yeri */
  side: 'left' | 'right'
  storageKey: string
  initial: number
  min: number
  max?: number
  children: ReactNode
}) {
  const clamp = (value: number) => Math.min(max, Math.max(min, value))
  const [width, setWidth] = useState(() => clamp(Number(localStorage.getItem(storageKey)) || initial))
  const resize = (value: number) => {
    const next = clamp(value)
    localStorage.setItem(storageKey, String(next))
    setWidth(next)
  }
  // Sağdaki panel sola çekildikçe genişler.
  const sign = side === 'left' ? 1 : -1

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    const from = event.clientX
    handle.setPointerCapture(event.pointerId)
    handle.onpointermove = (e) => resize(width + (e.clientX - from) * sign)
    handle.onlostpointercapture = () => (handle.onpointermove = null)
  }
  const keyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 16 : event.key === 'ArrowLeft' ? -16 : 0
    if (!step) return
    event.preventDefault()
    resize(width + step * sign)
  }

  return (
    <div className="relative flex shrink-0" style={{ width }}>
      {children}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={tx('Panel genişliği')}
        aria-valuenow={width}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        className={cn('absolute inset-y-0 z-20 w-1.5 cursor-col-resize touch-none outline-none hover:bg-primary/50 focus-visible:bg-primary/50 active:bg-primary', side === 'left' ? '-right-[3px]' : '-left-[3px]')}
        onPointerDown={start}
        onDoubleClick={() => resize(initial)}
        onKeyDown={keyDown}
      />
    </div>
  )
}
