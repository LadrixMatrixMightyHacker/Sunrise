import { expect, it } from 'vitest'
import { buildPhases, phaseAt, totalSeconds } from '../src/domain/timer'

const t = (o: object) => ({ prepare: 0, steps: [{ id: 'a', name: 'Effort', seconds: 20 }], rest: 10, rounds: 1, roundRest: 0, cycles: 1, cycleRest: 0, cooldown: 0, ...o })

it('déroule un Tabata : 8 × (20 s + 10 s), sans repos final', () => {
  const p = buildPhases(t({ prepare: 10, rounds: 8 }))
  expect(p.map((x) => x.kind).slice(0, 4)).toEqual(['prepare', 'work', 'rest', 'work'])
  expect(p.filter((x) => x.kind === 'work')).toHaveLength(8)
  expect(p.at(-1)!.kind).toBe('work')
  expect(totalSeconds(p)).toBe(10 + 8 * 20 + 7 * 10)
})

it('enchaîne plusieurs étapes, rounds et cycles avec leurs repos', () => {
  const p = buildPhases(t({ steps: [{ id: 'a', name: 'A', seconds: 30 }, { id: 'b', name: 'B', seconds: 30 }], rest: 15, rounds: 2, roundRest: 45, cycles: 2, cycleRest: 120, cooldown: 60 }))
  expect(p.map((x) => `${x.kind}:${x.label}`)).toEqual([
    'work:A', 'rest:Repos', 'work:B', 'roundRest:Repos entre rounds', 'work:A', 'rest:Repos', 'work:B', 'cycleRest:Repos entre cycles',
    'work:A', 'rest:Repos', 'work:B', 'roundRest:Repos entre rounds', 'work:A', 'rest:Repos', 'work:B', 'cooldown:Récupération',
  ])
  expect(p[8]).toMatchObject({ round: 1, cycle: 2 })
})

it('trouve la phase en cours et le temps restant', () => {
  const p = buildPhases(t({ rounds: 2 }))
  expect(phaseAt(p, 0)).toEqual({ index: 0, left: 20 })
  expect(phaseAt(p, 25)).toEqual({ index: 1, left: 5 })
  expect(phaseAt(p, 50)).toBeNull()
})

it('attend « Fait » sur une étape à valider, puis enchaîne le repos', () => {
  const p = buildPhases(t({ steps: [{ id: 'a', name: 'A', seconds: 20 }, { id: 'b', name: 'B', seconds: 0, manual: true }], rest: 30, rounds: 2 }))
  expect(p.map((x) => `${x.kind}:${x.label}${x.manual ? '?' : ''}`)).toEqual(['work:A', 'rest:Repos', 'work:B?', 'rest:Repos', 'work:A', 'rest:Repos', 'work:B?'])
  expect(phaseAt(p, 50)).toEqual({ index: 2, left: 0, waiting: true })
  expect(phaseAt(p, 500)).toEqual({ index: 2, left: 0, waiting: true })
})

it('prend le repos propre à un exercice, ou aucun repos', () => {
  const p = buildPhases(t({ steps: [{ id: 'a', name: 'A', seconds: 30, rest: 45 }, { id: 'b', name: 'B', seconds: 30, rest: 0 }, { id: 'c', name: 'C', seconds: 30 }, { id: 'd', name: 'D', seconds: 30 }], rest: 15 }))
  expect(p.map((x) => `${x.kind}:${x.seconds}`)).toEqual(['work:30', 'rest:45', 'work:30', 'work:30', 'rest:15', 'work:30'])
})

it('prépare la bande-son écran verrouillé : bips au bon moment, arrêt à « Fait ? »', async () => {
  const { schedule, renderWav } = await import('../src/features/timer/track')
  const p = buildPhases(t({ prepare: 5, rounds: 2 })) // 5 + 20 + 10 + 20
  const s = schedule(p, 0)
  expect(s.end).toBeCloseTo(56.2, 1)
  expect(s.beeps.filter((b) => b.at === 5)).toHaveLength(1) // départ de l'effort
  expect(s.beeps.some((b) => b.at === 2 && b.freq === 880)).toBe(true) // 3 s avant
  expect(schedule(p, 30).beeps.every((b) => b.at >= 0)).toBe(true)
  const manual = buildPhases(t({ steps: [{ id: 'a', name: 'A', seconds: 20 }, { id: 'b', name: 'B', seconds: 0, manual: true }] }))
  expect(schedule(manual, 0).end).toBe(30)
  expect(renderWav(s.beeps, s.end).size).toBe(44 + Math.ceil(56.2 * 8000))
})
