import { useEffect, useState } from 'react'
import { Toaster } from 'sonner'
import type { VaultStatus } from '@shared/types'
import { attempt } from '@/lib/utils'
import { setLanguage, useLanguage } from '@/lib/i18n'
import { LockScreen, SetupScreen } from './features/LockScreen'
import { Shell } from './features/Shell'
import { flushDocument } from './lib/docs'

export function App() {
  const [status, setStatus] = useState<VaultStatus>()
  useEffect(() => {
    void attempt(async () => setStatus(await window.api.vault.status()))
  }, [])

  // Kilitlerken önce Shell kaldırılır (bekleyen notlar kaydedilir), sonra kasa kilitlenir.
  const lock = () =>
    // Otomatik kilitte açık belgedeki değişiklikler kaybolmasın.
    void flushDocument().finally(() => {
      setStatus({ state: 'locked' })
      setTimeout(() => void attempt(() => window.api.vault.lock()))
    })

  useLanguage()
  useEffect(() => {
    void attempt(async () => setLanguage(await window.api.ui.language()))
  }, [status?.state])
  const unlocked = status?.state === 'unlocked'
  useEffect(() => (unlocked ? window.api.events.onLockRequest(lock) : undefined), [unlocked])

  return (
    <>
      {status?.state === 'unlocked' && <Shell onLock={lock} />}
      {status?.state === 'locked' && <LockScreen onUnlocked={() => setStatus({ state: 'unlocked' })} />}
      {status?.state === 'new' && <SetupScreen onDone={() => setStatus({ state: 'unlocked' })} />}
      <Toaster theme="system" position="bottom-right" richColors />
    </>
  )
}
