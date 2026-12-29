import {
  ArrowRightLeft, Box, BrickWall, Circle, Cloud, Cog, Container, Database, Diamond, FileText, Frame, Globe, HardDrive, Hexagon,
  Image, ListOrdered, PanelTop, RectangleHorizontal, Server, Shapes, Smartphone, Split, Square, SquareFunction, StickyNote,
  Table, Triangle, Type, User, Webhook, Workflow, Zap, type LucideIcon
} from 'lucide-react'
import { tx } from '@/lib/i18n'
import type { Shape, ShapeData } from './model'

export interface Spec {
  shape: Shape
  label: string
  icon: LucideIcon
  width: number
  height: number
  /** Eklenirken kullanılan başlangıç verisi */
  data?: Partial<ShapeData>
}

/** İkonlu kart olarak çizilen mimari bileşenleri. */
export const CARD_ICONS: Partial<Record<Shape, LucideIcon>> = {
  server: Server, user: User, api: Webhook, service: Cog, queue: ArrowRightLeft, cache: Zap, balancer: Split,
  firewall: BrickWall, container: Container, web: Globe, mobile: Smartphone, storage: HardDrive, func: SquareFunction
}

const card = (shape: Shape, label: string): Spec => ({ shape, label, icon: CARD_ICONS[shape]!, width: 120, height: 90 })

export const CATEGORIES = (): { name: string; icon: LucideIcon; items: Spec[] }[] => [
  {
    name: tx('Temel'), icon: Shapes, items: [
      { shape: 'box', label: tx('Kutu'), icon: Square, width: 160, height: 70 },
      { shape: 'ellipse', label: tx('Elips'), icon: Circle, width: 140, height: 90 },
      { shape: 'triangle', label: tx('Üçgen'), icon: Triangle, width: 120, height: 100 },
      { shape: 'hexagon', label: tx('Altıgen'), icon: Hexagon, width: 140, height: 80 },
      { shape: 'text', label: tx('Yazı'), icon: Type, width: 140, height: 40 },
      { shape: 'note', label: tx('Yapışkan not'), icon: StickyNote, width: 150, height: 120, data: { fill: '#fbbf2438', stroke: '#fbbf24', align: 'left' } },
      { shape: 'frame', label: tx('Çerçeve'), icon: Frame, width: 320, height: 220 },
      { shape: 'image', label: tx('Görsel'), icon: Image, width: 200, height: 150, data: { text: '' } }
    ]
  },
  {
    name: tx('Akış şeması'), icon: Workflow, items: [
      { shape: 'pill', label: tx('Başla / Bitir'), icon: RectangleHorizontal, width: 140, height: 50 },
      { shape: 'diamond', label: tx('Karar'), icon: Diamond, width: 140, height: 100 },
      { shape: 'parallelogram', label: tx('Girdi / Çıktı'), icon: RectangleHorizontal, width: 160, height: 70 },
      { shape: 'document', label: tx('Belge'), icon: FileText, width: 140, height: 90 },
      { shape: 'subprocess', label: tx('Alt süreç'), icon: PanelTop, width: 160, height: 70 }
    ]
  },
  {
    name: tx('Yazılım mimarisi'), icon: Box, items: [
      card('web', tx('Web istemci')), card('mobile', tx('Mobil')), card('user', tx('Kullanıcı')), card('api', 'API'),
      card('service', tx('Servis')), card('func', tx('Fonksiyon')), card('server', tx('Sunucu')), card('container', 'Container'),
      card('balancer', tx('Yük dengeleyici')), card('firewall', 'Firewall'), card('queue', tx('Kuyruk')), card('cache', tx('Önbellek')),
      card('storage', tx('Depolama')),
      { shape: 'database', label: tx('Veritabanı'), icon: Database, width: 110, height: 100 },
      { shape: 'cloud', label: tx('Bulut'), icon: Cloud, width: 160, height: 100 }
    ]
  },
  {
    name: 'ER / UML', icon: Table, items: [
      { shape: 'table', label: tx('Tablo'), icon: Table, width: 190, height: 110, data: { text: 'users\nPK  id\nname\nemail' } },
      { shape: 'class', label: tx('Sınıf'), icon: PanelTop, width: 200, height: 130, data: { text: `${tx('Sınıf')}\n- id: number\n---\n+ save(): void` } },
      { shape: 'actor', label: tx('Aktör'), icon: User, width: 80, height: 120 },
      { shape: 'ellipse', label: tx('Kullanım durumu'), icon: Circle, width: 170, height: 80 },
      { shape: 'frame', label: tx('Paket / Sistem'), icon: ListOrdered, width: 320, height: 240 }
    ]
  }
]
