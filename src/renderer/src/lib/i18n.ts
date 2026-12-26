import { useSyncExternalStore } from 'react'
import { translate, type Language } from '@shared/i18n'

let language: Language = 'tr'
const listeners = new Set<() => void>()

export function setLanguage(next: Language): void {
  language = next
  document.documentElement.lang = next
  listeners.forEach((l) => l())
}
/** Kökte kullanılır: dil değişince ağaç yeniden çizilir, açık terminaller korunur. */
export const useLanguage = () =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  }, () => language)

export const tx = (key: string, ...args: unknown[]): string => translate(language, key, args)
export const locale = (): string => (language === 'en' ? 'en-GB' : 'tr-TR')
