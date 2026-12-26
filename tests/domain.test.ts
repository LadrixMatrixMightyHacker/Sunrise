import { describe, expect, it } from 'vitest'
import { addDays, mondayOf, weekday } from '../src/domain/dates'
import { editActual, resolveActual } from '../src/domain/execution'
import { formatValues, fromInput, maskTime, toInput } from '../src/domain/metrics'
import { estimateOneRm } from '../src/domain/oneRm'
import { personalRecords, weeklyVolume } from '../src/domain/stats'
import type { MetricKey, SetLog, Values } from '../src/domain/types'

const set = (date: string, actual: Values, done = true): SetLog => ({
  id: date + JSON.stringify(actual), updatedAt: 1, deleted: 0, dirty: 0, sessionLogId: 's', itemId: 'i', exerciseId: 'e', index: 0, date, target: {}, actual, done, doneAt: 1, extra: false,
})

describe('1RM estimé', () => {
  it('applique Epley par défaut', () => expect(estimateOneRm(100, 5, 'epley')).toBeCloseTo(116.67, 2))
  it('retient la charge telle quelle pour une répétition', () => expect(estimateOneRm(140, 1, 'epley')).toBe(140))
  it('applique la formule choisie', () => expect(estimateOneRm(100, 5, 'brzycki')).toBeCloseTo(112.5, 2))
  it('refuse les séries longues, vides ou sans charge', () => {
    expect(estimateOneRm(50, 20, 'epley')).toBeNull()
    expect(estimateOneRm(undefined, 5, 'epley')).toBeNull()
    expect(estimateOneRm(0, 5, 'epley')).toBeNull()
  })
})

describe('saisie des chiffres', () => {
  it('remplit les temps de droite à gauche', () => {
    expect(['5', '45', '300', '4530', '10530'].map(maskTime)).toEqual(['0:05', '0:45', '3:00', '45:30', '1:05:30'])
    expect(maskTime('45:301')).toBe('4:53:01')
    expect(maskTime('0:0')).toBe('')
  })
  it('accepte la virgule et rejette le texte vide', () => {
    expect(fromInput('load', '102,5', 'm')).toBe(102.5)
    expect(fromInput('load', '', 'm')).toBeUndefined()
    expect(fromInput('distance', '10,5', 'km')).toBe(10500)
    expect(fromInput('duration', '1:05:30', 'm')).toBe(3930)
  })
  it('fait l’aller-retour sans perte', () => {
    expect(toInput('distance', 10500, 'km')).toBe('10,5')
    expect(toInput('duration', 3930, 'm')).toBe('1:05:30')
  })
  it('résume une série', () => expect(formatValues({ reps: 5, load: 102.5 }, 'm')).toBe('5 × 102,5 kg'))
})

describe('validation d’une série', () => {
  const run: MetricKey[] = ['duration', 'distance', 'pace']
  it('reprend le prévu si rien n’est saisi', () => expect(resolveActual({}, { reps: 5, load: 100 }, undefined, ['reps', 'load'])).toEqual({ reps: 5, load: 100 }))
  it('donne priorité aux chiffres saisis', () => expect(resolveActual({ reps: 3 }, { reps: 5, load: 100 }, undefined, ['reps', 'load'])).toEqual({ reps: 3, load: 100 }))
  it('propose la charge de la série précédente si elle n’est pas prescrite', () => expect(resolveActual({}, { reps: 8 }, { reps: 6, load: 60 }, ['reps', 'load'])).toEqual({ reps: 8, load: 60 }))
  it('calcule l’allure réelle depuis la durée réelle', () => expect(resolveActual({ duration: 3120 }, { distance: 10000, pace: 300 }, undefined, run)).toEqual({ duration: 3120, distance: 10000, pace: 312 }))
  it('calcule la durée depuis distance et allure', () => expect(resolveActual({}, { distance: 10000, pace: 300 }, undefined, run)).toEqual({ distance: 10000, pace: 300, duration: 3000 }))
  it('n’invente pas une durée absente', () => expect(resolveActual({}, {}, { duration: 600 }, ['duration'])).toEqual({}))
  it('garde distance, durée et allure cohérentes lors d’une correction', () => {
    expect(editActual({ distance: 10000, duration: 3000, pace: 300 }, 'duration', 3100, true).pace).toBe(310)
    expect(editActual({ distance: 10000, duration: 3000, pace: 300 }, 'pace', 290, true).duration).toBe(2900)
  })
})

describe('statistiques', () => {
  it('ignore les séries non réalisées', () => {
    const r = personalRecords([set('2026-12-01', { reps: 5, load: 100 }), set('2026-12-08', { reps: 1, load: 200 }, false)], 'epley')
    expect(r.find((x) => x.id === 'load')?.point.value).toBe(100)
  })
  it('n’estime le 1RM que sur les séances test', () => {
    const sets = [set('2026-12-01', { reps: 5, load: 120 }), { ...set('2026-12-08', { reps: 3, load: 110 }), test: true }]
    expect(personalRecords(sets, 'epley').find((x) => x.id === 'e1rm')?.point.value).toBeCloseTo(121, 5)
    expect(personalRecords(sets.slice(0, 1), 'epley').some((x) => x.id === 'e1rm')).toBe(false)
  })
  it('prend l’allure la plus basse comme record', () => {
    const r = personalRecords([set('2026-12-01', { pace: 300 }), set('2026-12-08', { pace: 280 })], 'epley')
    expect(r.find((x) => x.id === 'pace')?.point.value).toBe(280)
  })
  it('compte les semaines vides', () => {
    const v = weeklyVolume([set('2026-12-01', { reps: 5, load: 100 }), set('2026-12-15', { reps: 2, load: 100 })], 'tonnage', '2026-12-20')
    expect(v).toEqual([{ week: '2026-11-30', value: 500 }, { week: '2026-12-07', value: 0 }, { week: '2026-12-14', value: 200 }])
  })
})

describe('dates', () => {
  it('fait commencer la semaine le lundi', () => {
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')
    expect(weekday('2026-12-14')).toBe(0)
  })
  it('traverse les changements d’heure', () => expect(addDays('2026-03-28', 2)).toBe('2026-03-30'))
})