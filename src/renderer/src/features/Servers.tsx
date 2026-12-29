import { useState } from 'react'
import { Copy, KeyRound, Pencil, Plus, Server as ServerIcon, SquareTerminal, Trash2, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import type { Server, ServerInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { Field, Input, PasswordInput, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { useList } from '@/lib/hooks'
import { attempt, cn } from '@/lib/utils'
import { tx } from '@/lib/i18n'

// Port ayrı bir alan değil: 22 dışındaysa adrese "ip:port" olarak yazılır.
const address = (host: string, port: number) => (port === 22 ? host : `${host}:${port}`)
const parseAddress = (value: string) => {
  const match = /^([^:]+):(\d+)$/.exec(value.trim())
  return match ? { host: match[1], port: Number(match[2]) } : { host: value, port: 22 }
}

export function Servers({
  workspaceId, connected, onConnect, onDisconnect
}: {
  workspaceId: number
  /** Açık terminali olan sunucuların kimlikleri. */
  connected: Set<number>
  onConnect: (server: Server) => void
  onDisconnect: (serverId: number) => void
}) {
  const [servers, reload] = useList(() => window.api.servers.list(workspaceId), [workspaceId])
  const [projects] = useList(() => window.api.projects.list(workspaceId), [workspaceId])
  const [draft, setDraft] = useState<(ServerInput & { hasKey?: boolean; hasPassword?: boolean }) | null>(null)
  const set = (patch: Partial<ServerInput>) => setDraft((d) => d && { ...d, ...patch })

  const blank: ServerInput = { workspaceId, projectId: null, name: '', host: '', port: 22, username: 'root', auth: 'password', password: '', privateKey: '', passphrase: '', notes: '' }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Sunucular')} subtitle={tx('Bağlantı bilgileri şifreli saklanır')}>
        <Button onClick={() => setDraft(blank)}><Plus /> {tx('Sunucu ekle')}</Button>
      </PageHeader>
      <div className="flex-1 overflow-y-auto p-6">
        {servers.length === 0 ? (
          <Empty icon={ServerIcon} text={tx('Henüz sunucu eklenmedi.')} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-3">
            {servers.map((s) => (
              <article key={s.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                <div className="flex items-start gap-3">
                  <ServerIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{s.name}</h2>
                    <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
                      <span className="truncate">{s.username}@•••.•••.•••.•••</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 [&_svg]:size-3.5"
                        title={tx('IP adresini kopyala')}
                        onClick={() => void attempt(async () => {
                          await window.api.clipboard.write(s.host)
                          toast.success(tx('IP adresi kopyalandı'))
                        })}
                      >
                        <Copy />
                      </Button>
                    </div>
                    {s.hasKey && <p className="text-xs text-muted-foreground">{tx('SSH anahtarı ile giriş')}</p>}
                    {s.projectId && <p className="text-xs text-muted-foreground">{projects.find((p) => p.id === s.projectId)?.name}</p>}
                  </div>
                </div>
                {s.notes && <p className="line-clamp-3 select-text whitespace-pre-wrap text-muted-foreground">{s.notes}</p>}
                <div className="mt-auto flex items-center gap-1">
                  {connected.has(s.id) ? (
                    <Button size="sm" variant="destructive" onClick={() => onDisconnect(s.id)}><Unplug /> {tx('Bağlantıyı kes')}</Button>
                  ) : (
                    <Button size="sm" onClick={() => onConnect(s)}><SquareTerminal /> {tx('Bağlan')}</Button>
                  )}
                  <span className="flex-1" />
                  {s.hasPassword && (
                    <Button
                      variant="ghost"
                      size="icon"
                      title={tx('Şifreyi kopyala (30 sn sonra panodan silinir)')}
                      onClick={() => void attempt(async () => {
                        await window.api.servers.copyPassword(s.id)
                        toast.success(tx('Şifre kopyalandı, 30 saniye sonra panodan silinir'))
                      })}
                    >
                      <KeyRound />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" title={tx('Düzenle')} onClick={() => setDraft({ ...s, host: address(s.host, s.port), auth: s.hasKey ? 'key' : 'password', password: '', privateKey: '', passphrase: '' })}><Pencil /></Button>
                  <ConfirmButton
                    title={tx('"{0}" silinsin mi?', s.name)}
                    description={tx('Kayıtlı bağlantı bilgileri silinir.')}
                    onConfirm={async () => {
                      await window.api.servers.remove(s.id)
                      await reload()
                    }}
                  >
                    <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
                  </ConfirmButton>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('Sunucuyu düzenle') : tx('Yeni sunucu')}
        onSubmit={async () => {
          await window.api.servers.save({ ...draft!, ...parseAddress(draft!.host) })
          await reload()
        }}
      >
        {draft && (
          <>
            <Field label={tx('Ad')}>
              <Input autoFocus value={draft.name} placeholder={tx('CRM canlı')} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="IP / Host">
              <Input value={draft.host} onChange={(e) => set({ host: e.target.value })} />
            </Field>
            <Field label={tx('Kullanıcı')}>
              <Input value={draft.username} onChange={(e) => set({ username: e.target.value })} />
            </Field>
            <Field group label={tx('Giriş yöntemi')}>
              <div role="radiogroup" aria-label={tx('Giriş yöntemi')} className="flex gap-1 rounded-lg bg-secondary/50 p-1">
                {([['password', tx('Şifre')], ['key', tx('SSH anahtarı')]] as const).map(([auth, label]) => (
                  <Button key={auth} size="sm" variant="ghost" role="radio" aria-checked={draft.auth === auth} className={cn('flex-1', draft.auth === auth && 'bg-background')} onClick={() => set({ auth })}>
                    {label}
                  </Button>
                ))}
              </div>
              {draft.auth === 'key' && draft.hasPassword && <p className="text-xs text-amber-500">{tx('Kaydedince kayıtlı şifre silinir.')}</p>}
              {draft.auth === 'password' && draft.hasKey && <p className="text-xs text-amber-500">{tx('Kaydedince kayıtlı SSH anahtarı silinir.')}</p>}
            </Field>
            {draft.auth === 'password' ? (
              <Field group label={tx('Şifre')}>
                <PasswordInput
                  aria-label={tx('Şifre')}
                  value={draft.password}
                  placeholder={draft.hasPassword ? '••••••••' : ''}
                  onReveal={draft.hasPassword ? async () => set({ password: await window.api.servers.password(draft.id!) }) : undefined}
                  onChange={(e) => set({ password: e.target.value })}
                />
                {draft.hasPassword && <p className="text-xs text-muted-foreground">{tx('Değiştirmeyeceksen dokunma; kayıtlı şifre korunur.')}</p>}
              </Field>
            ) : (
              <>
                <Field group label={tx('SSH özel anahtarı')}>
                  <Textarea
                    aria-label={tx('SSH özel anahtarı')}
                    className="font-mono text-xs"
                    spellCheck={false}
                    value={draft.privateKey}
                    placeholder={draft.hasKey ? tx('Değişmeyecekse boş bırak') : '-----BEGIN OPENSSH PRIVATE KEY-----'}
                    onChange={(e) => set({ privateKey: e.target.value })}
                  />
                  <input
                    type="file"
                    aria-label={tx('Anahtar dosyası seç')}
                    className="text-xs text-muted-foreground file:mr-2 file:rounded-md file:border file:bg-transparent file:px-3 file:py-1 file:text-foreground"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void attempt(async () => set({ privateKey: await file.text() }))
                    }}
                  />
                </Field>
                {draft.privateKey && (
                  <Field group label={tx('Anahtar parolası (varsa)')}>
                    <PasswordInput aria-label={tx('Anahtar parolası (varsa)')} value={draft.passphrase} onChange={(e) => set({ passphrase: e.target.value })} />
                  </Field>
                )}
              </>
            )}
            <Field label={tx('Proje')}>
              <Select
                value={String(draft.projectId ?? 0)}
                onChange={(v) => set({ projectId: Number(v) || null })}
                options={[{ value: '0', label: tx('Projesiz') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]}
              />
            </Field>
            <Field label={tx('Açıklama')}>
              <Textarea value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}
