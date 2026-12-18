/** Formules de 1RM estimé. Pour en ajouter une : une entrée de plus ici, rien d'autre. */
export interface OneRmFormula {
  id: string
  name: string
  expression: string
  compute: (load: number, reps: number) => number
}

export const FORMULAS: OneRmFormula[] = [
  { id: 'epley', name: 'Epley', expression: 'charge × (1 + reps / 30)', compute: (w, r) => w * (1 + r / 30) },
  { id: 'brzycki', name: 'Brzycki', expression: 'charge × 36 / (37 − reps)', compute: (w, r) => (w * 36) / (37 - r) },
  { id: 'lombardi', name: 'Lombardi', expression: 'charge × reps^0,10', compute: (w, r) => w * r ** 0.1 },
  {
    id: 'mayhew',
    name: 'Mayhew',
    expression: '100 × charge / (52,2 + 41,9 × e^(−0,055 × reps))',
    compute: (w, r) => (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r)),
  },
]
export const DEFAULT_FORMULA = 'epley'

/** Au-delà, les formules deviennent trop imprécises pour être utiles. */
export const MAX_REPS_FOR_1RM = 12

export function estimateOneRm(load: number | undefined, reps: number | undefined, formulaId: string): number | null {
  if (!load || !reps || reps < 1 || reps > MAX_REPS_FOR_1RM) return null
  if (reps === 1) return load
  const formula = FORMULAS.find((f) => f.id === formulaId) ?? FORMULAS[0]!
  return formula.compute(load, reps)
}