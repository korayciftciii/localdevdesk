import { Select as S } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Select({
  value, onChange, options, placeholder, className
}: {
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string; color?: string }[]
  placeholder?: string
  className?: string
}) {
  const dot = (color?: string) =>
    color && <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
  const selected = options.find((o) => o.value === value)
  return (
    <S.Root value={value} onValueChange={onChange}>
      <S.Trigger
        className={cn(
          'flex h-9 w-full items-center gap-2 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className
        )}
      >
        {dot(selected?.color)}
        <span className="flex-1 truncate text-left">
          <S.Value placeholder={placeholder} />
        </span>
        <ChevronDown className="size-4 opacity-60" />
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border bg-popover p-1 shadow-xl">
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="flex cursor-pointer items-center gap-2 rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none data-highlighted:bg-accent relative">
                {dot(o.color)}
                <S.ItemText>{o.label}</S.ItemText>
                <S.ItemIndicator className="absolute right-2">
                  <Check className="size-4" />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  )
}
