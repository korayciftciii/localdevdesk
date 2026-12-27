import { useEffect, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Empty } from '@/components/page'
import { setSlot } from '@/lib/docs'

/** Açılan belge bu alanın içine yerleşir (kod klasörü ve Markdown sayfası). */
export function DocumentSlot({ icon, text }: { icon: LucideIcon; text: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setSlot(host.current)
    return () => setSlot(null)
  }, [])
  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      <Empty icon={icon} text={text} />
      <div ref={host} />
    </div>
  )
}
