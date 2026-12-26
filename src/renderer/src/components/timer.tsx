import { useEffect, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { tx } from '@/lib/i18n'
import { formatMinutes, minutesOf } from '@/lib/time'
import { attempt, cn } from '@/lib/utils'
import type { TimeEntry } from '@shared/types'

const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

export const startTimer = (taskId: number) => attempt(() => window.api.time.start(taskId)).then(changed)
export const stopTimer = () => attempt(() => window.api.time.stop()).then(changed)

/** Çalışan sayaç; her 15 saniyede süre tazelenir. */
export function useRunning(): TimeEntry | null {
  const [running, setRunning] = useState<TimeEntry | null>(null)
  const [, tick] = useState(0)
  useEffect(() => {
    const load = () => void window.api.time.running().then(setRunning, () => setRunning(null))
    load()
    listeners.add(load)
    const off = window.api.events.onChanged(load)
    const timer = window.setInterval(() => tick((n) => n + 1), 15_000)
    return () => {
      listeners.delete(load)
      off()
      window.clearInterval(timer)
    }
  }, [])
  return running
}

export function TimerButton({ taskId, label, className }: { taskId: number; label?: boolean; className?: string }) {
  const running = useRunning()
  const active = running?.taskId === taskId
  const title = active ? tx('Sayacı durdur') : tx('Sayacı başlat')
  return (
    <Button
      type="button"
      variant={active ? 'default' : label ? 'secondary' : 'ghost'}
      size={label ? 'sm' : 'icon'}
      className={cn(!label && 'size-7', className)}
      title={title}
      aria-label={title}
      onClick={() => void (active ? stopTimer() : startTimer(taskId))}
    >
      {active ? <Square /> : <Play />}
      {label && (active ? `${tx('Durdur')} · ${formatMinutes(minutesOf(running!))}` : tx('Başlat'))}
    </Button>
  )
}

export function RunningTimer({ collapsed }: { collapsed: boolean }) {
  const running = useRunning()
  if (!running) return null
  return (
    <div className="flex w-full items-center gap-2 rounded-md border border-primary/50 bg-primary/10 p-2" title={running.title}>
      {!collapsed && (
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs">{running.title}</p>
          <p className="font-semibold">{formatMinutes(minutesOf(running))}</p>
        </div>
      )}
      <Button size="icon" className="size-7 shrink-0" title={tx('Sayacı durdur')} aria-label={tx('Sayacı durdur')} onClick={() => void stopTimer()}>
        <Square />
      </Button>
    </div>
  )
}
