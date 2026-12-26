import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'
import { setLanguage, useLanguage } from '@/lib/i18n'
import { Locked, Sticky, Widget } from './features/Floating'

/** Yapışkan not ve widget pencerelerinin kökü. Kasa kilitlenince içerik kaldırılır. */
export function FloatingApp({ route }: { route: string }) {
  const [state, setState] = useState<'loading' | 'locked' | 'unlocked'>('loading')
  useLanguage()
  useEffect(() => {
    void window.api.vault.status().then((s) => setState(s.state === 'unlocked' ? 'unlocked' : 'locked'))
    return window.api.events.onVault(setState)
  }, [])
  useEffect(() => {
    void window.api.ui.language().then(setLanguage)
  }, [state])

  const note = route.match(/^#sticky\/(\d+)$/)
  return (
    <>
      {state === 'locked' && <Locked />}
      {state === 'unlocked' && (note ? <Sticky noteId={Number(note[1])} /> : <Widget />)}
      <Toaster theme="system" position="bottom-center" richColors />
    </>
  )
}
