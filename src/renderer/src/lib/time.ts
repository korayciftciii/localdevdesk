import type { TimeEntry } from '@shared/types'
import { toDay } from './date'
import { tx } from './i18n'

export const minutesOf = (e: TimeEntry, now = Date.now()) =>
  Math.max(0, ((e.endedAt ? Date.parse(e.endedAt) : now) - Date.parse(e.startedAt)) / 60_000)

export const totalMinutes = (entries: TimeEntry[]) => entries.reduce((sum, e) => sum + minutesOf(e), 0)

export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  return h ? `${h} ${tx('sa')} ${total % 60} ${tx('dk')}` : `${total} ${tx('dk')}`
}

/** Kayıt, başladığı güne yazılır. */
export const dayOf = (e: TimeEntry) => toDay(new Date(e.startedAt))
