import { useState } from 'react'
import { CreditCard, ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Subscription, SubscriptionInput } from '@shared/types'
import { Button } from '@/components/ui/button'
import { ConfirmButton, FormDialog } from '@/components/ui/dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Empty, PageHeader } from '@/components/page'
import { daysUntil, today } from '@/lib/date'
import { useList } from '@/lib/hooks'
import { attempt, cn } from '@/lib/utils'
import { tx, locale } from '@/lib/i18n'

const CATEGORIES = [
  { value: 'subscription', get label() { return tx('Abonelik') } },
  { value: 'domain', label: 'Domain' },
  { value: 'ssl', get label() { return tx('SSL sertifikası') } },
  { value: 'server', get label() { return tx('Sunucu') } },
  { value: 'other', get label() { return tx('Diğer') } }
]
const CYCLES = [
  { value: 'monthly', get label() { return tx('Aylık') } },
  { value: 'yearly', get label() { return tx('Yıllık') } },
  { value: 'once', get label() { return tx('Tek seferlik (bitiş tarihi)') } }
]
const money = (amount: number, currency: string) => amount.toLocaleString(locale(), { style: 'currency', currency })

export function Subscriptions({ workspaceId }: { workspaceId: number }) {
  const [items, reload] = useList(() => window.api.subscriptions.list(workspaceId), [workspaceId])
  const [draft, setDraft] = useState<(Omit<SubscriptionInput, 'amount'> & { amount: string }) | null>(null)
  const set = (patch: Partial<NonNullable<typeof draft>>) => setDraft((d) => d && { ...d, ...patch })

  // Para birimine göre aylık karşılık; tek seferlikler sayılmaz.
  const monthly = new Map<string, number>()
  for (const s of items) {
    if (s.cycle === 'once') continue
    monthly.set(s.currency, (monthly.get(s.currency) ?? 0) + (s.cycle === 'yearly' ? s.amount / 12 : s.amount))
  }
  const summary = [...monthly].map(([currency, total]) => tx('{0} / ay', money(total, currency))).join(' · ')

  const blank = { workspaceId, name: '', category: 'subscription' as const, amount: '', currency: 'TRY', cycle: 'monthly' as const, renewsOn: today(), remindDays: 7, url: '', notes: '' }

  const due = (s: Subscription) => {
    const days = daysUntil(s.renewsOn)
    const text = days < 0 ? tx('{0} gün geçti', -days) : days === 0 ? tx('Bugün') : tx('{0} gün kaldı', days)
    return <span className={cn('text-xs', days < 0 ? 'text-destructive' : days <= s.remindDays ? 'text-warning' : 'text-muted-foreground')}>{text}</span>
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={tx('Abonelikler')} subtitle={summary || tx('Abonelik, domain, SSL ve sunucu yenilemeleri')}>
        <Button onClick={() => setDraft(blank)}><Plus /> {tx('Ekle')}</Button>
      </PageHeader>
      <div className="flex-1 overflow-y-auto p-6">
        {items.length === 0 ? (
          <Empty icon={CreditCard} text={tx('Henüz kayıt yok.')} />
        ) : (
          <ul aria-label={tx('Abonelik listesi')} className="divide-y rounded-lg border bg-card">
            {items.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {CATEGORIES.find((c) => c.value === s.category)?.label} · {CYCLES.find((c) => c.value === s.cycle)?.label}
                    {s.notes && ` · ${s.notes}`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium">{s.amount > 0 ? money(s.amount, s.currency) : '—'}</p>
                  <p className="text-xs text-muted-foreground">{new Date(s.renewsOn + 'T00:00').toLocaleDateString(locale(), { dateStyle: 'medium' })}</p>
                </div>
                <div className="w-24 text-right">{due(s)}</div>
                {s.cycle !== 'once' && (
                  <ConfirmButton
                    title={tx('"{0}" yenilendi mi?', s.name)}
                    description={tx('Tarih bir sonraki döneme alınır.')}
                    confirmLabel={tx('Yenilendi')}
                    onConfirm={async () => {
                      await window.api.subscriptions.renew(s.id)
                      await reload()
                      toast.success(tx('Sonraki döneme alındı'))
                    }}
                  >
                    <Button variant="ghost" size="icon" title={tx('Yenilendi olarak işaretle')}><RefreshCw /></Button>
                  </ConfirmButton>
                )}
                {s.url && (
                  <Button variant="ghost" size="icon" title={tx('Siteyi aç')} onClick={() => void attempt(() => window.api.links.open(s.url))}><ExternalLink /></Button>
                )}
                <Button variant="ghost" size="icon" title={tx('Düzenle')} onClick={() => setDraft({ ...s, amount: String(s.amount) })}><Pencil /></Button>
                <ConfirmButton
                  title={tx('"{0}" silinsin mi?', s.name)}
                  description={tx('Kayıt kalıcı olarak silinir.')}
                  onConfirm={async () => {
                    await window.api.subscriptions.remove(s.id)
                    await reload()
                  }}
                >
                  <Button variant="ghost" size="icon" title={tx('Sil')}><Trash2 /></Button>
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? tx('Kaydı düzenle') : tx('Yeni abonelik / yenileme')}
        onSubmit={async () => {
          await window.api.subscriptions.save({ ...draft!, amount: Number(draft!.amount.replace(',', '.') || 0) })
          await reload()
        }}
      >
        {draft && (
          <>
            <Field label={tx('Ad')}>
              <Input autoFocus value={draft.name} placeholder={tx('ornek.com')} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={tx('Tür')}>
                <Select value={draft.category} onChange={(v) => set({ category: v as Subscription['category'] })} options={CATEGORIES} />
              </Field>
              <Field label={tx('Dönem')}>
                <Select value={draft.cycle} onChange={(v) => set({ cycle: v as Subscription['cycle'] })} options={CYCLES} />
              </Field>
              <Field label={tx('Tutar')}>
                <Input inputMode="decimal" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
              <Field label={tx('Para birimi')}>
                <Select value={draft.currency} onChange={(v) => set({ currency: v })} options={['TRY', 'USD', 'EUR', 'GBP'].map((c) => ({ value: c, label: c }))} />
              </Field>
              <Field group label={tx('Yenileme / bitiş tarihi')}>
                <DatePicker clearable={false} label={tx('Yenileme tarihi')} value={draft.renewsOn} onChange={(v) => set({ renewsOn: v })} />
              </Field>
              <Field label={tx('Kaç gün önce uyar')}>
                <Input type="number" min={0} value={draft.remindDays} onChange={(e) => set({ remindDays: Math.max(0, Math.floor(Number(e.target.value))) })} />
              </Field>
            </div>
            <Field label={tx('Web adresi')}>
              <Input value={draft.url} onChange={(e) => set({ url: e.target.value })} />
            </Field>
            <Field label={tx('Not')}>
              <Textarea value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}
