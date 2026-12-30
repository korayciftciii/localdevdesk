import { useEffect, useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { attempt } from '@/lib/utils'
import { tx } from '@/lib/i18n'

export function LockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await attempt(() => window.api.vault.unlock(username, password))
    setBusy(false)
    if (ok) onUnlocked()
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form onSubmit={submit} className="flex w-80 flex-col gap-4">
        <KeyRound className="size-8 text-primary" />
        <h1 className="text-xl font-semibold">{tx('Giriş')}</h1>
        <Field label={tx('Kullanıcı adı')}>
          <Input autoFocus value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label={tx('Şifre')}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy || !username || !password}>{tx('Giriş yap')}</Button>
      </form>
    </div>
  )
}

/** İlk açılış: kullanıcı adı ve şifre belirlenir. */
export function SetupScreen({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ username: '', password: '', repeat: '' })
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const mismatch = form.repeat !== '' && form.password !== form.repeat
  const [folder, setFolder] = useState('')
  useEffect(() => {
    void attempt(async () => setFolder(await window.api.dataFolder.get()))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await attempt(() => window.api.vault.create(form.username, form.password))
    setBusy(false)
    if (ok) onDone()
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form onSubmit={submit} className="flex w-80 flex-col gap-4">
        <KeyRound className="size-8 text-primary" />
        <div>
          <h1 className="text-xl font-semibold">{tx('İlk kurulum')}</h1>
          <p className="mt-1 text-muted-foreground">
            {tx('Verilerin bu bilgilerle bu bilgisayarda şifrelenir. Şifreni unutursan veriler geri getirilemez ve şifre sıfırlanamaz.')}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-md border p-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{tx('Veri klasörü')}</p>
            <p className="break-all text-xs">{folder}</p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void attempt(() => window.api.dataFolder.choose())}>{tx('Değiştir')}</Button>
        </div>
        <Field label={tx('Kullanıcı adı')}>
          <Input autoFocus value={form.username} onChange={(e) => set({ username: e.target.value })} />
        </Field>
        <Field label={tx('Şifre (en az 10 karakter)')}>
          <Input type="password" value={form.password} onChange={(e) => set({ password: e.target.value })} />
        </Field>
        <Field label={tx('Şifre (tekrar)')}>
          <Input type="password" value={form.repeat} onChange={(e) => set({ repeat: e.target.value })} />
        </Field>
        {mismatch && <p className="text-destructive">{tx('Şifreler eşleşmiyor.')}</p>}
        <Button type="submit" disabled={busy || !form.username.trim() || form.password.length < 10 || form.password !== form.repeat}>
          {tx('Oluştur')}
        </Button>
        <Button variant="ghost" onClick={() => void attempt(() => window.api.backup.restoreNew())}>{tx('Yedekten geri yükle')}</Button>
      </form>
    </div>
  )
}
