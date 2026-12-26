const pad = (n: number) => String(n).padStart(2, '0')

/** Yerel saatle YYYY-MM-DD */
export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** <input type="datetime-local"> biçimi */
export const toLocal = (value: string | Date) => {
  const d = new Date(value)
  return `${toDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const today = () => toDay(new Date())
/** İki YYYY-MM-DD arasındaki gün sayısı. */
export const daysUntil = (day: string) => Math.round((Date.parse(day) - Date.parse(today())) / 86_400_000)
