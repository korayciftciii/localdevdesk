import { useState, type FormEvent, type ReactNode } from 'react'
import { AlertDialog, Dialog } from 'radix-ui'
import { Button } from './button'
import { attempt } from '@/lib/utils'
import { tx } from '@/lib/i18n'

const overlay = 'fixed inset-0 z-40 bg-black/70'
const content =
  'fixed left-1/2 top-1/2 z-40 max-h-[90vh] w-[min(30rem,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-card p-5 shadow-2xl'

/** Açıldığında içeriği sıfırdan kurulan form penceresi. */
export function FormDialog({
  open, onClose, title, onSubmit, children
}: {
  open: boolean
  onClose: () => void
  title: string
  onSubmit: () => Promise<unknown>
  children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await attempt(onSubmit)) onClose()
    setBusy(false)
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={content} aria-describedby={undefined}>
          <Dialog.Title className="mb-4 text-base font-semibold">{title}</Dialog.Title>
          <form onSubmit={submit} className="flex flex-col gap-3">
            {children}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>{tx('Vazgeç')}</Button>
              <Button type="submit" disabled={busy}>{tx('Kaydet')}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function ConfirmButton({
  children, ...props
}: {
  confirmLabel?: string
  title: string
  description: string
  onConfirm: () => Promise<unknown>
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <ConfirmDialog {...props} open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>{children}</AlertDialog.Trigger>
    </ConfirmDialog>
  )
}

export function ConfirmDialog({
  open, onOpenChange, title, description, onConfirm, confirmLabel = tx('Sil'), children
}: {
  confirmLabel?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  onConfirm: () => Promise<unknown>
  children?: ReactNode
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      {children}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={content}>
          <AlertDialog.Title className="text-base font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted-foreground">{description}</AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="ghost">{tx('Vazgeç')}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="destructive" onClick={() => void attempt(onConfirm)}>{confirmLabel}</Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
