/** Dates locales au format AAAA-MM-JJ : jamais de décalage de fuseau. */
export function isoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
export function addDays(iso: string, n: number): string {
  const d = parseDate(iso)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}
/** 0 = lundi … 6 = dimanche. */
export const weekday = (iso: string) => (parseDate(iso).getDay() + 6) % 7
export const mondayOf = (iso: string) => addDays(iso, -weekday(iso))

export const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('fr-FR', o)
  return (iso: string) => f.format(parseDate(iso))
}
export const fmtDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtShort = fmt({ day: 'numeric', month: 'short' })
export const fmtFull = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
export const fmtMonth = fmt({ month: 'long', year: 'numeric' })
export const fmtWeek = (monday: string) => `${fmtShort(monday)} – ${fmtShort(addDays(monday, 6))}`
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)