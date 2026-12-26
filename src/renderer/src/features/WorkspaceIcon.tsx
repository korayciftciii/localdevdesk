import {
  Briefcase, Building2, Car, Cloud, Code, Database, Globe, GraduationCap, Heart, Home, Landmark, Rocket, Server,
  Shield, ShoppingCart, Star, Wrench, Zap, Upload, type LucideIcon
} from 'lucide-react'
import type { Workspace } from '@shared/types'
import { squareImage } from '@/lib/image'
import { attempt, cn } from '@/lib/utils'
import { tx } from '@/lib/i18n'

const ICONS: Record<string, LucideIcon> = {
  briefcase: Briefcase, building: Building2, shield: Shield, code: Code, rocket: Rocket, globe: Globe,
  server: Server, database: Database, cloud: Cloud, car: Car, home: Home, heart: Heart, cart: ShoppingCart,
  bank: Landmark, school: GraduationCap, tool: Wrench, star: Star, zap: Zap
}

export function WorkspaceBadge({ workspace, className }: { workspace: Pick<Workspace, 'name' | 'color' | 'icon'>; className?: string }) {
  const box = cn('flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md font-semibold text-black', className)
  if (workspace.icon.startsWith('data:')) return <img src={workspace.icon} alt="" className={cn(box, 'object-cover')} />
  const Icon = ICONS[workspace.icon.slice(5)]
  return (
    <span className={box} style={{ background: workspace.color }}>
      {Icon ? <Icon className="size-[55%]" /> : workspace.name.slice(0, 1).toLocaleUpperCase('tr')}
    </span>
  )
}

export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const tile = 'flex size-9 items-center justify-center rounded-md border hover:bg-accent'
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{tx('İkon veya görsel')}</span>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" title={tx('Baş harf')} className={cn(tile, value === '' && 'border-primary bg-primary/15')} onClick={() => onChange('')}>A</button>
        {Object.entries(ICONS).map(([key, Icon]) => (
          <button
            type="button"
            key={key}
            title={key}
            className={cn(tile, value === `icon:${key}` && 'border-primary bg-primary/15')}
            onClick={() => onChange(`icon:${key}`)}
          >
            <Icon className="size-4" />
          </button>
        ))}
        <label title={tx('Görsel yükle')} className={cn(tile, 'cursor-pointer', value.startsWith('data:') && 'border-primary')}>
          {value.startsWith('data:') ? <img src={value} alt={tx('Seçilen görsel')} className="size-full rounded-md object-cover" /> : <Upload className="size-4" />}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void attempt(async () => onChange(await squareImage(file, 128, 'image/png')))
            }}
          />
        </label>
      </div>
    </div>
  )
}
