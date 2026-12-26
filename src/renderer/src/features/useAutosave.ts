import { useEffect, useRef } from 'react'
import type { NotePatch } from '@shared/types'
import { attempt } from '@/lib/utils'

/** Not değişikliklerini biriktirip kaydeder; görünüm veya pencere kapanırken bekleyeni yazar. */
export function useAutosave(noteId: number, onSaved: () => unknown) {
  const pending = useRef<NotePatch>({})
  const timer = useRef<number>(undefined)

  const flush = () => {
    window.clearTimeout(timer.current)
    const patch = pending.current
    if (!Object.keys(patch).length) return
    pending.current = {}
    void attempt(async () => {
      await window.api.notes.update(noteId, patch)
      await onSaved()
    })
  }
  const change = (patch: NotePatch) => {
    pending.current = { ...pending.current, ...patch }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }
  const cancel = () => {
    window.clearTimeout(timer.current)
    pending.current = {}
  }
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])
  return { change, cancel }
}
