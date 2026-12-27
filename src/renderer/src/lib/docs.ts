// Açık belge: ana alanın üzerinde tek bir görüntüleme/düzenleme sayfası.
import { useSyncExternalStore } from 'react'

/** path doluysa dosya diskte (projenin kod klasöründe) ve id proje kimliğidir. */
export type DocTarget = { id: number; name: string; attachment?: boolean; path?: string; /** Az önce uygulamada oluşturuldu */ fresh?: boolean }
export const targetKey = (t: DocTarget): string => (t.path === undefined ? `${t.attachment ? 't' : 'd'}-${t.id}` : `c-${t.id}-${t.path}`)
type State = {
  target: DocTarget | null
  /** Kaydedilmemiş değişiklik varken bekleyen geçiş */
  pending: (() => void) | null
  /** Belgenin yerleşeceği alan; yoksa ana alanın tamamı */
  slot: HTMLElement | null
}

let state: State = { target: null, pending: null, slot: null }
let dirty = false
let saver: (() => Promise<boolean>) | null = null
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

export const useDocument = (): State =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state)

export const setDirty = (value: boolean): void => void (dirty = value)
export const registerSaver = (fn: (() => Promise<boolean>) | null): void => void (saver = fn)

/** Kaydedilmemiş değişiklik varsa önce sorar, sonra geçişi yapar. */
export function leave(next: () => void): void {
  if (state.target && dirty) return set({ pending: next })
  dirty = false
  set({ target: null, pending: null })
  next()
}
export const setSlot = (slot: HTMLElement | null): void => set({ slot })
export function openDocument(target: DocTarget): void {
  if (state.target && targetKey(state.target) === targetKey(target)) return
  leave(() => set({ target }))
}

export function resolvePending(discard: boolean): void {
  const next = state.pending
  if (!discard) return set({ pending: null })
  dirty = false
  set({ target: null, pending: null })
  next?.()
}

/** Kilitlemeden önce: açık belgede değişiklik varsa kaydedilir, belge kapatılır. */
export async function flushDocument(): Promise<void> {
  if (dirty && saver) await saver()
  dirty = false
  set({ target: null, pending: null })
}
