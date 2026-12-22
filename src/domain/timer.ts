import type { IntervalTimer } from './types'

export type PhaseKind = 'prepare' | 'work' | 'rest' | 'roundRest' | 'cycleRest' | 'cooldown'

export interface Phase {
  kind: PhaseKind
  label: string
  seconds: number
  /** Round et cycle en cours, à partir de 1. */
  round: number
  cycle: number
  /** Étape « à valider » : pas de durée, le timer attend « Fait ». */
  manual?: boolean
}

export const PHASE_LABELS: Record<PhaseKind, string> = {
  prepare: 'Préparer',
  work: 'Effort',
  rest: 'Repos',
  roundRest: 'Repos entre rounds',
  cycleRest: 'Repos entre cycles',
  cooldown: 'Récupération',
}

type Settings = Pick<IntervalTimer, 'prepare' | 'steps' | 'rest' | 'rounds' | 'roundRest' | 'cycles' | 'cycleRest' | 'cooldown'>

/**
 * Déroulé complet d'un timer fractionné. Entre deux étapes d'un round : le repos propre à l'étape
 * (`step.rest`, 0 = aucun) ou, à défaut, `rest`. Entre deux rounds :
 * `roundRest`, ou `rest` s'il vaut 0 (Tabata : 20 s d'effort, 10 s de repos, 8 rounds). Entre deux
 * cycles : `cycleRest`, sinon le repos précédent. Les phases de 0 seconde sont omises ; jamais de
 * repos après le dernier effort, seulement la récupération.
 */
export function buildPhases(t: Settings): Phase[] {
  const out: Phase[] = []
  const add = (kind: PhaseKind, seconds: number, round: number, cycle: number, label = PHASE_LABELS[kind], manual = false) => {
    if (manual) out.push({ kind, label, seconds: 0, round, cycle, manual })
    else if (seconds > 0) out.push({ kind, label, seconds, round, cycle })
  }
  const steps = t.steps.filter((s) => s.manual || s.seconds > 0)
  if (!steps.length) return []
  const rounds = Math.max(1, t.rounds)
  const cycles = Math.max(1, t.cycles)
  add('prepare', t.prepare, 1, 1)
  for (let c = 1; c <= cycles; c++) {
    for (let r = 1; r <= rounds; r++) {
      steps.forEach((step, i) => {
        add('work', step.seconds, r, c, step.name.trim() || PHASE_LABELS.work, !!step.manual)
        if (i < steps.length - 1) add('rest', step.rest ?? t.rest, r, c)
      })
      const lastRound = r === rounds
      const lastCycle = c === cycles
      if (!lastRound) {
        if (t.roundRest > 0) add('roundRest', t.roundRest, r, c)
        else add('rest', t.rest, r, c)
      } else if (!lastCycle) {
        if (t.cycleRest > 0) add('cycleRest', t.cycleRest, r, c)
        else if (t.roundRest > 0) add('roundRest', t.roundRest, r, c)
        else add('rest', t.rest, r, c)
      }
    }
  }
  add('cooldown', t.cooldown, rounds, cycles)
  return out
}

export const totalSeconds = (phases: Phase[]): number => phases.reduce((s, p) => s + p.seconds, 0)

/**
 * Phase en cours après `elapsed` secondes, avec le temps restant dans cette phase. Une étape
 * « à valider » arrête le temps : on y reste (left = 0, waiting) jusqu'à ce qu'on la passe.
 */
export function phaseAt(phases: Phase[], elapsed: number): { index: number; left: number; waiting?: boolean } | null {
  let t = 0
  for (let i = 0; i < phases.length; i++) {
    if (phases[i]!.manual && elapsed >= t) return { index: i, left: 0, waiting: true }
    t += phases[i]!.seconds
    if (elapsed < t) return { index: i, left: t - elapsed }
  }
  return null
}

/** « 3:05 », « 45 s » pour les réglages ; « 03:05 » pour l'affichage du compte à rebours. */
export const clock = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const mm = String(m).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
