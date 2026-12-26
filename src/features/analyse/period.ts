import { addDays, isoDate } from '../../domain/dates'

export type Period = '42' | '90' | '365' | 'all'
export const PERIODS: { value: Period; label: string }[] = [{ value: '42', label: '6 sem.' }, { value: '90', label: '3 mois' }, { value: '365', label: '1 an' }, { value: 'all', label: 'Tout' }]
/** Premier jour de la période, ou '' pour tout prendre. */
export const periodStart = (period: Period) => (period === 'all' ? '' : addDays(isoDate(), -Number(period)))
