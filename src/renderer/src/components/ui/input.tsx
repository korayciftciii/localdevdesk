import { useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { attempt, cn } from '@/lib/utils'

const field =
  'w-full rounded-md border bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(field, 'h-9', className)} {...props} />
}

/** Maskeli alan; göz düğmesi gösterir. onReveal, alan boşken kayıtlı değeri getirir. */
export function PasswordInput({ className, onReveal, ...props }: ComponentProps<'input'> & { onReveal?: () => Promise<unknown> }) {
  const [shown, setShown] = useState(false)
  const label = shown ? tx('Şifreyi gizle') : tx('Şifreyi göster')
  return (
    <div className="relative">
      <Input {...props} type={shown ? 'text' : 'password'} spellCheck={false} className={cn('pr-9', className)} />
      <button
        type="button"
        title={label}
        aria-label={label}
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:text-foreground"
        onClick={() => {
          setShown(!shown)
          if (!shown && !props.value && onReveal) void attempt(onReveal)
        }}
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(field, 'min-h-20 py-2', className)} {...props} />
}

export function Field({ label, children, className, group }: ComponentProps<'label'> & { label: string; group?: boolean }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </Tag>
  )
}
