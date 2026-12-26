import type { Task, TaskInput } from '@shared/types'
import { toLocal } from './date'
import { tx, locale } from '@/lib/i18n'

export const PRIORITIES = [
  { value: '0', get label() { return tx('Düşük') }, color: '#71717a' },
  { value: '1', label: 'Normal', color: '#60a5fa' },
  { value: '2', get label() { return tx('Yüksek') }, color: '#f87171' }
]

// Eski kayıtlarda saat yok: gün sonu kabul edilir.
export const withTime = (due: string) => (due.includes('T') ? due : `${due}T23:59`)
/** Son tarihten 1 saat öncesi. */
const hourBefore = (due: string) => new Date(new Date(due).getTime() - 3600_000).toISOString()

/** Son tarih değişince: hatırlatma boşsa veya önceki otomatik değerse güncellenir; elle girilen korunur. */
export function withDue<T extends Pick<TaskInput, 'dueDate' | 'remindAt'>>(task: T, value: string): T {
  const automatic = !task.remindAt || (task.dueDate !== null && task.remindAt === hourBefore(withTime(task.dueDate)))
  return { ...task, dueDate: value || null, remindAt: automatic ? (value ? hourBefore(value) : null) : task.remindAt }
}

export const isOverdue = (t: Task) => !t.completedAt && t.dueDate !== null && new Date(withTime(t.dueDate)) < new Date()
export const dueLabel = (due: string) =>
  new Date(withTime(due)).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const reminderInput = (iso: string | null) => (iso ? toLocal(iso) : '')

/**
 * Proje ilerlemesi: her ana görev eşit ağırlıktadır. Bitmemiş ama alt görevli bir görev,
 * biten alt görevlerinin oranı kadar sayılır.
 */
export function progress(tasks: Task[], projectId: number) {
  const own = tasks.filter((t) => t.projectId === projectId && t.parentId === null)
  let score = 0
  for (const task of own) {
    const subs = tasks.filter((t) => t.parentId === task.id)
    score += task.completedAt ? 1 : subs.length ? subs.filter((s) => s.completedAt).length / subs.length : 0
  }
  return {
    total: own.length,
    done: own.filter((t) => t.completedAt).length,
    percent: own.length ? Math.round((score / own.length) * 100) : 0
  }
}
