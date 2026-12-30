import { useEffect, useState, type ReactNode } from 'react'
import { HardDrive, KeyRound, Upload, User } from 'lucide-react'
import { toast } from 'sonner'
import type { Drive, Profile as ProfileData, Settings } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { squareImage } from '@/lib/image'
import { ShortcutSettings } from './ShortcutSettings'
import { setLanguage } from '@/lib/i18n'
import { attempt, formatDate, formatSize } from '@/lib/utils'
import { tx } from '@/lib/i18n'

const SITE = 'https://localdevdesk.korayciftci.com'

export function Avatar({ photo, className = 'size-7' }: { photo?: string; className?: string }) {
  return photo ? (
    <img src={photo} alt={tx('Profil fotoğrafı')} className={`${className} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${className} flex shrink-0 items-center justify-center rounded-full bg-secondary`}><User className="size-1/2" /></span>
  )
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-3 rounded-lg border bg-card p-5">
    <h2 className="font-semibold">{title}</h2>
    {children}
  </section>
)

export function Profile({ profile, onSaved, onChangePassword }: { profile: ProfileData; onSaved: () => Promise<void>; onChangePassword: () => void }) {
  const [form, setForm] = useState(profile)
  useEffect(() => setForm(profile), [profile])
  const set = (patch: Partial<ProfileData>) => setForm((f) => ({ ...f, ...patch }))

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Profil ve ayarlar')} />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <Card title={tx('Bilgilerim')}>
            <div className="flex items-center gap-4">
              <Avatar photo={form.photo} className="size-20" />
              <label className="cursor-pointer rounded-md border px-3 py-1.5 hover:bg-accent">
                <span className="flex items-center gap-2"><Upload className="size-4" /> {tx('Fotoğraf yükle')}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void attempt(async () => set({ photo: await squareImage(file, 256, 'image/jpeg') }))
                  }}
                />
              </label>
              {form.photo && <Button variant="ghost" size="sm" onClick={() => set({ photo: '' })}>{tx('Kaldır')}</Button>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {([['name', tx('Ad soyad')], ['title', tx('Unvan')], ['company', tx('Şirket')], ['email', tx('E-posta')], ['phone', tx('Telefon')]] as const).map(([key, label]) => (
                <Field key={key} label={label}>
                  <Input value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
                </Field>
              ))}
            </div>
            <Field label={tx('Hakkımda')}>
              <Textarea value={form.about} onChange={(e) => set({ about: e.target.value })} />
            </Field>
            <Button
              className="self-end"
              onClick={() => void attempt(async () => {
                await window.api.profile.save(form)
                await onSaved()
                toast.success(tx('Profil kaydedildi'))
              })}
            >
              {tx('Profili kaydet')}
            </Button>
          </Card>
          <SettingsCards onChangePassword={onChangePassword} />
        </div>
      </div>
    </div>
  )
}

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) => (
  <label className="flex cursor-pointer items-center gap-2">
    <Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />
    {label}
  </label>
)

const KINDS = { get auto() { return tx('Otomatik') }, get manual() { return tx('Elle') }, get restore() { return tx('Geri yükleme öncesi') } }

function SettingsCards({ onChangePassword }: { onChangePassword: () => void }) {
  const [settings, setSettings] = useState<Settings>()
  const [history, reload] = useList(() => window.api.backup.history(), [])
  const [drives, setDrives] = useState<Drive[]>()
  const [busy, setBusy] = useState(false)
  const [isStore, setIsStore] = useState(true)

  useEffect(() => {
    void attempt(async () => setIsStore(await window.api.ui.isStore()))
    void attempt(async () => setSettings(await window.api.settings.get()))
  }, [])
  if (!settings) return null

  const save = (patch: Partial<Settings>) => void attempt(async () => setSettings(await window.api.settings.save(patch)))
  const run = async (target: string) => {
    setBusy(true)
    if (await attempt(() => window.api.backup.run(target))) toast.success(tx('Yedek alındı'))
    setBusy(false)
    await reload()
  }

  return (
    <>
      <Card title={tx('Yedekleme')}>
        <p className="text-muted-foreground">{tx('Yedekler şifreli kalır; açmak için yedeğin alındığı andaki kullanıcı adı ve şifre gerekir.')}</p>
        <div className="flex items-end gap-2">
          <Field label={tx('Otomatik yedek klasörü')} className="min-w-0 flex-1">
            <Input readOnly value={settings.backupDir} />
          </Field>
          <Button variant="outline" onClick={() => void attempt(async () => {
            const folder = await window.api.backup.pickFolder()
            if (folder) save({ backupDir: folder })
          })}>
            {tx('Değiştir')}
          </Button>
        </div>
        <Field label={tx('Otomatik yedek sıklığı')} className="w-60">
          <Select
            value={String(settings.backupEveryHours)}
            onChange={(v) => save({ backupEveryHours: Number(v) })}
            options={[{ value: '0', label: tx('Kapalı') }, { value: '1', label: tx('Saatte bir') }, { value: '6', label: tx('6 saatte bir') }, { value: '24', label: tx('Günde bir') }]}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void run(settings.backupDir)}>{tx('Şimdi yedekle')}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void attempt(async () => setDrives(await window.api.backup.drives()))}>
            <HardDrive /> {tx('Flash belleğe yedekle')}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void attempt(async () => {
            const folder = await window.api.backup.pickFolder()
            if (folder) await run(folder)
          })}>
            {tx('Başka klasöre yedekle')}
          </Button>
          <Button variant="ghost" onClick={() => void attempt(() => window.api.backup.restoreFromFolder())}>{tx('Klasörden geri yükle')}</Button>
        </div>
        {drives && (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            {drives.length === 0 && <p className="text-muted-foreground">{tx('Takılı flash bellek bulunamadı. Takıp düğmeye tekrar bas.')}</p>}
            {drives.map((d) => (
              <Button key={d.path} variant="outline" className="justify-start" disabled={busy} onClick={() => void run(d.path)}>
                <HardDrive /> {d.label || tx('Flash bellek')} ({d.path}) · {formatSize(d.free)} {tx('boş')}
              </Button>
            ))}
          </div>
        )}
        <h3 className="mt-2 text-xs font-medium text-muted-foreground">{tx('Yedekleme geçmişi')}</h3>
        {history.length === 0 ? (
          <p className="text-muted-foreground">{tx('Henüz yedek alınmadı.')}</p>
        ) : (
          <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p>{formatDate(h.createdAt)} · {KINDS[h.kind]}{!h.error && ` · ${formatSize(h.size)}`}</p>
                  <p className="select-text break-all text-xs text-muted-foreground">{h.path}</p>
                  {h.error ? <p className="text-xs text-destructive">{tx('Başarısız:')} {h.error}</p> : !h.exists && <p className="text-xs text-muted-foreground">{tx('Şu an erişilemiyor (flash takılı değil veya silinmiş)')}</p>}
                </div>
                {h.exists && (
                  <ConfirmButton
                    title={tx('Bu yedeğe dönülsün mü?')}
                    description={tx('Mevcut veriler bu yedektekilerle değiştirilir ve uygulama yeniden başlar. Önce şu anki halinin yedeği alınır.')}
                    confirmLabel={tx('Geri yükle')}
                    onConfirm={() => window.api.backup.restore(h.path)}
                  >
                    <Button variant="ghost" size="sm">{tx('Geri yükle')}</Button>
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={tx('Görünüm')}>
        <div className="flex gap-3">
          <Field label={tx('Tema')} className="w-52">
            <Select
              value={settings.theme}
              onChange={(v) => save({ theme: v as Settings['theme'] })}
              options={[{ value: 'dark', label: tx('Koyu') }, { value: 'light', label: tx('Açık') }, { value: 'system', label: tx('Sistem') }]}
            />
          </Field>
          <Field label={tx('Dil')} className="w-52">
            <Select
              value={settings.language}
              onChange={(v) => void attempt(async () => {
                setSettings(await window.api.settings.save({ language: v as Settings['language'] }))
                setLanguage(v as Settings['language'])
              })}
              options={[{ value: 'tr', label: 'Türkçe' }, { value: 'en', label: 'English' }]}
            />
          </Field>
        </div>
      </Card>

      <Card title={tx('Kısayollar')}>
        <ShortcutSettings value={settings.shortcuts} onChange={async (shortcuts) => setSettings(await window.api.settings.save({ shortcuts }))} />
      </Card>

      <Card title={tx('Güvenlik')}>
        <Field label={tx('Bilgisayar boşta kalınca kilitle (açık SSH oturumları kapanır)')} className="w-96">
          <Select
            value={String(settings.autoLockMinutes)}
            onChange={(v) => save({ autoLockMinutes: Number(v) })}
            options={[{ value: '0', label: tx('Kapalı') }, { value: '5', label: tx('5 dakika') }, { value: '15', label: tx('15 dakika') }, { value: '30', label: tx('30 dakika') }, { value: '60', label: tx('1 saat') }]}
          />
        </Field>
        <Button variant="outline" className="self-start" onClick={onChangePassword}><KeyRound /> {tx('Şifre değiştir')}</Button>
      </Card>

      <Card title={tx('Hakkında')}>
        <p className="text-sm text-muted-foreground">{tx('MIT lisanslı açık kaynak. Verilerin bu bilgisayarda kalır.')}</p>
        <div className="flex flex-wrap gap-2">
          {([
            ['Gizlilik politikası', `${SITE}${settings.language === 'en' ? '/en' : ''}/privacy/`],
            ['Kullanım koşulları', `${SITE}${settings.language === 'en' ? '/en' : ''}/terms/`],
            ['Kaynak kodu', 'https://github.com/korayciftciii/localdevdesk']
          ] as const).map(([label, url]) => (
            <Button key={label} variant="outline" onClick={() => void attempt(() => window.api.links.open(url))}>{tx(label)}</Button>
          ))}
        </div>
      </Card>

      <Card title={tx('Bildirimler ve arka plan')}>
        <Field label={tx('Çarpıya basınca')} className="w-72">
          <Select
            value={settings.closeAction}
            onChange={(v) => save({ closeAction: v as Settings['closeAction'] })}
            options={[{ value: 'ask', label: tx('Her seferinde sor') }, { value: 'tray', label: tx('Arka planda çalışsın') }, { value: 'quit', label: tx('Tamamen kapat') }]}
          />
        </Field>
        {/* Store paketinde açılışta başlatma Windows Ayarlar'dan yönetilir. */}
        {!isStore && <Check label={tx('Windows açılınca başlat')} checked={settings.openAtLogin} onChange={(v) => save({ openAtLogin: v })} />}
        <Button variant="outline" className="self-start" onClick={() => void attempt(() => window.api.settings.testNotification())}>
          {tx('Test bildirimi gönder')}
        </Button>
      </Card>
    </>
  )
}
