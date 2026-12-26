import type { ComponentProps } from 'react'
import { Checkbox as C } from 'radix-ui'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Checkbox({ className, ...props }: ComponentProps<typeof C.Root>) {
  return (
    <C.Root
      className={cn(
        'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded border border-muted-foreground/60 outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:opacity-50',
        className
      )}
      {...props}
    >
      <C.Indicator>
        <Check className="size-3 text-primary-foreground" strokeWidth={3} />
      </C.Indicator>
    </C.Root>
  )
}
