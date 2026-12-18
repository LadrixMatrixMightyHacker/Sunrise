import type { DistanceUnit, FieldKey, MetricKey, PlannedItem, Values } from './types'

interface MetricDef {
  label: string
  /** « time » : saisie en chiffres qui se remplit de droite à gauche (4530 → 45:30). */
  kind: 'int' | 'decimal' | 'time'
  unit: string
  step: number
}

export const METRICS: Record<MetricKey, MetricDef> = {
  reps: { label: 'Répétitions', kind: 'int', unit: 'reps', step: 1 },
  load: { label: 'Charge', kind: 'decimal', unit: 'kg', step: 2.5 },
  duration: { label: 'Durée', kind: 'time', unit: 'min:s', step: 15 },
  distance: { label: 'Distance', kind: 'decimal', unit: 'm', step: 100 },
  pace: { label: 'Allure', kind: 'time', unit: '/km', step: 5 },
}
export const METRIC_KEYS = Object.keys(METRICS) as MetricKey[]

export const FIELD_LABELS: Record<FieldKey, string> = {
  sets: 'Séries',
  reps: 'Répétitions',
  load: 'Charge',
  duration: 'Durée',
  distance: 'Distance',
  pace: 'Allure',
  rest: 'Repos',
}
export const FIELD_KEYS = Object.keys(FIELD_LABELS) as FieldKey[]

const nf = (digits: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits })
export const formatNumber = (n: number, digits = 2) => nf(digits).format(n)

export function formatTime(seconds: number): string {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Durée d'une séance : « 48 min » ou « 1 h 12 ». */
export function formatLength(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`
}

export const unitOf = (key: MetricKey, unit: DistanceUnit) => (key === 'distance' ? unit : METRICS[key].unit)
export const stepOf = (key: MetricKey, unit: DistanceUnit) =>
  key === 'distance' ? (unit === 'km' ? 500 : 10) : METRICS[key].step

/** Valeur stockée → texte du champ de saisie. */
export function toInput(key: MetricKey, value: number | undefined, unit: DistanceUnit): string {
  if (value === undefined) return ''
  if (METRICS[key].kind === 'time') return formatTime(value)
  const shown = key === 'distance' && unit === 'km' ? value / 1000 : value
  return String(Math.round(shown * 1000) / 1000).replace('.', ',')
}

/** Ne garde que les chiffres et les présente en (h:)mm:ss, comme sur un minuteur de cuisine. */
export function maskTime(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(-6)
  if (!digits) return ''
  const p = digits.padStart(3, '0')
  const ss = p.slice(-2)
  const mm = p.slice(-4, -2)
  const hh = p.slice(0, -4)
  return hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`
}

/** Texte saisi → valeur stockée, ou undefined si vide ou illisible. */
export function fromInput(key: MetricKey, text: string, unit: DistanceUnit): number | undefined {
  const t = text.trim()
  if (!t) return undefined
  if (METRICS[key].kind === 'time') {
    const total = t.split(':').reduce((acc, part) => acc * 60 + Number(part), 0)
    return Number.isFinite(total) ? total : undefined
  }
  const n = Number(t.replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return undefined
  if (METRICS[key].kind === 'int') return Math.round(n)
  return key === 'distance' && unit === 'km' ? Math.round(n * 1000) : n
}

export function formatMetric(key: MetricKey, value: number, unit: DistanceUnit): string {
  switch (key) {
    case 'reps':
      return `${value} reps`
    case 'load':
      return `${formatNumber(value)} kg`
    case 'duration':
      return value < 60 ? `${Math.round(value)} s` : formatTime(value)
    case 'distance':
      // Moins d'un kilomètre : en mètres, plus parlant que « 0,35 km ».
      return unit === 'km' && value >= 1000 ? `${formatNumber(value / 1000)} km` : `${formatNumber(Math.round(value))} m`
    case 'pace':
      return `${formatTime(value)}/km`
  }
}

/** « 5 × 100 kg », « 10 km · 50:00 · 5:00/km »… */
export function formatValues(v: Values, unit: DistanceUnit): string {
  const parts: string[] = []
  if (v.reps !== undefined && v.load !== undefined) parts.push(`${v.reps} × ${formatMetric('load', v.load, unit)}`)
  else if (v.reps !== undefined) parts.push(formatMetric('reps', v.reps, unit))
  else if (v.load !== undefined) parts.push(formatMetric('load', v.load, unit))
  for (const k of ['distance', 'duration', 'pace'] as const) {
    const value = v[k]
    if (value !== undefined) parts.push(formatMetric(k, value, unit))
  }
  return parts.join(' · ')
}

/** Résumé d'un exercice prévu : « 4 × 5 × 100 kg · repos 3:00 ». */
export function summarizeItem(item: PlannedItem, unit: DistanceUnit): string {
  const texts = item.sets.map((s) => formatValues(s.target, unit))
  const same = texts.every((t) => t === texts[0])
  const n = item.sets.length
  const first = texts[0] ?? ''
  let out: string
  if (same) out = n > 1 ? (first ? `${n} × ${first}` : `${n} séries`) : first || '1 série'
  else out = `${n} séries : ${texts.map((t) => t || 'libre').join(' / ')}`
  if (item.rest) out += ` · repos ${formatMetric('duration', item.rest, unit)}`
  return out
}

export const metricsOf = (fields: FieldKey[]): MetricKey[] => METRIC_KEYS.filter((k) => fields.includes(k))
/** « 1 série réalisée sur 1 », « 3 séries réalisées sur 5 » : accord sur le nombre réalisé. */
export const doneLabel = (done: number, total: number): string => `${done} série${done > 1 ? 's' : ''} réalisée${done > 1 ? 's' : ''} sur ${total}`
