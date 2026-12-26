import { useCallback, useEffect, useState } from 'react'
import { attempt } from './utils'

export function useList<T>(load: () => Promise<T[]>, deps: unknown[]): [T[], () => Promise<void>] {
  const [items, setItems] = useState<T[]>([])
  const reload = useCallback(async () => {
    await attempt(async () => setItems(await load()))
  }, deps)
  useEffect(() => {
    void reload()
    // Başka pencerede yapılan değişiklikler de yansısın.
    return window.api.events.onChanged(() => void reload())
  }, [reload])
  return [items, reload]
}
