/**
 * Fausses données de démonstration, calculées à partir d'aujourd'hui : environ 6 mois d'historique
 * (force, course, kick-boxing, mobilité, avec séances sautées et séries manquées) et un cycle en cours
 * avec ses séances prévues. Aucun import : ce fichier sert aussi au script `npm run demo`.
 */
export interface DemoBackup {
  app: 'meso'
  version: 1
  exportedAt: string
  tables: Record<string, Record<string, unknown>[]>
}

export function buildDemo(now = new Date()): DemoBackup {
  let seed = 42
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const id = () => Array.from({ length: 4 }, () => Math.floor(rnd() * 2 ** 32).toString(16).padStart(8, '0')).join('')
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const at = (d: Date, h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime()
  const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  const weekday = (d: Date) => (d.getDay() + 6) % 7
  const base = (t: number) => ({ updatedAt: t, deleted: 0, dirty: 1 })
  const created = now.getTime()

  type Plan = [exerciseId: string, fields: string[], sets: Record<string, number>[], rest: number | null]
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monday = plus(today, -weekday(today))
  const start = plus(monday, -26 * 7)
  const lift = (from: number, gain: number, w: number) => Math.round((from + gain * w + (rnd() - 0.5) * 4) / 2.5) * 2.5

  /** Programme type d'une semaine `w` (0 = il y a 26 semaines). */
  const program = (day: number, w: number): [string, Plan[]] | null => {
    // VTT (cardio) un samedi sur trois, sinon mobilité.
    const reps = [5, 5, 5, 5]
    if (day === 0) return ['Force bas du corps', [
      ['ex-squat', ['sets', 'reps', 'load', 'rest'], reps.map((r) => ({ reps: r, load: lift(100, 1.2, w) })), 180],
      ['ex-deadlift', ['sets', 'reps', 'load', 'rest'], [3, 3, 3].map((r) => ({ reps: r, load: lift(130, 1.5, w) })), 180],
      ['ex-lunge', ['sets', 'reps', 'load', 'rest'], [10, 10, 10].map((r) => ({ reps: r, load: lift(20, 0.3, w) })), 90],
    ]]
    if (day === 1 || day === 4 || day === 5) {
      // Types de course variés : seuil ou fractionné le mardi, récupération le vendredi, sortie longue ou trail le samedi.
      const kind = day === 1 ? (w % 2 ? 'ex-fractionne' : 'ex-tempo') : day === 4 ? 'ex-recup' : w % 4 === 3 ? 'ex-trail' : 'ex-sortie-longue'
      if (day === 4 && rnd() < 0.6) return null
      const names: Record<string, string> = { 'ex-fractionne': 'Fractionné 6 × 1 km', 'ex-tempo': 'Course au seuil', 'ex-recup': 'Footing de récupération', 'ex-trail': 'Trail', 'ex-sortie-longue': 'Sortie longue' }
      const dist = { 'ex-fractionne': 8, 'ex-tempo': 9, 'ex-recup': 5, 'ex-trail': 14, 'ex-sortie-longue': 15 }[kind]! + rnd() * 3 + w * 0.08
      const speed = { 'ex-fractionne': -25, 'ex-tempo': -10, 'ex-recup': 35, 'ex-trail': 60, 'ex-sortie-longue': 25 }[kind]!
      const pace = Math.round(330 + speed - w * 0.8 + (rnd() - 0.5) * 16)
      return [names[kind]!, [[kind, ['duration', 'distance', 'pace'], [{ distance: Math.round(dist * 1000), pace, duration: Math.round(dist * pace) }], null]]]
    }
    if (day === 2) return ['Force haut du corps', [
      ['ex-bench', ['sets', 'reps', 'load', 'rest'], reps.map((r) => ({ reps: r, load: lift(75, 0.7, w) })), 150],
      ['ex-press', ['sets', 'reps', 'load', 'rest'], [8, 8, 8].map((r) => ({ reps: r, load: lift(40, 0.4, w) })), 120],
      ['ex-row', ['sets', 'reps', 'load', 'rest'], [8, 8, 8].map((r) => ({ reps: r, load: lift(60, 0.5, w) })), 120],
    ]]
    if (day === 3) return ['Kick-boxing', [
      ['ex-sac', ['sets', 'duration', 'rest'], [180, 180, 180, 180, 180].map((duration) => ({ duration })), 60],
      ['ex-burpees', ['sets', 'reps', 'rest'], [15, 15, 15].map((reps) => ({ reps })), 45],
      ['ex-gainage', ['sets', 'duration', 'rest'], [60, 60, 60].map((duration) => ({ duration })), 30],
    ]]
    if (day === 6 && w % 3 === 1) return ['VTT', [['ex-vtt', ['duration', 'distance'], [{ duration: 5400 + Math.round(rnd() * 1800), distance: 30000 + Math.round(rnd() * 10000) }], null]]]
    if (day === 6) return ['Mobilité et étirements', [
      ['ex-hanches', ['sets', 'duration'], [120, 120].map((duration) => ({ duration })), null],
      ['ex-ischios', ['sets', 'duration'], [60, 60].map((duration) => ({ duration })), null],
    ]]
    return null
  }
  const item = (plan: Plan) => ({ id: id(), exerciseId: plan[0], fields: plan[1], rest: plan[3], note: '', sets: plan[2].map((target) => ({ id: id(), target })) })

  // Cycle en cours : la semaine passée, celle-ci et les deux suivantes.
  const mesocycles = [{ ...base(created), id: id(), name: 'Bloc force hiver', goal: '+5 kg au squat et 10 km sous 50 min' }]
  const weeks: Record<string, unknown>[] = []
  const plannedSessions: Record<string, unknown>[] = []
  const plannedByDate = new Map<string, string>()
  for (let i = -1; i <= 2; i++) {
    const wStart = plus(monday, i * 7)
    const week = { ...base(created), id: id(), mesocycleId: mesocycles[0]!.id, name: `Semaine ${i + 2}`, startDate: iso(wStart) }
    weeks.push(week)
    for (let day = 0; day < 7; day++) {
      const p = program(day, 26 + i)
      if (!p) continue
      const ps = { ...base(created), id: id(), weekId: week.id, name: p[0], day, order: 0, note: '', items: p[1].map(item) }
      plannedSessions.push(ps)
      plannedByDate.set(iso(plus(wStart, day)), ps.id)
    }
  }

  // Autres cycles de l'année (semaines vides), pour la vue Année : deux passés, deux à venir,
  // avec des semaines de décharge (`deloads` : rang des décharges dans le cycle).
  const cycle = (name: string, goal: string, from: number, count: number, deloads: number[] = []) => {
    const m = { ...base(created), id: id(), name, goal }
    mesocycles.push(m)
    let n = 0
    for (let i = 0; i < count; i++) {
      const deload = deloads.includes(i)
      weeks.push({ ...base(created), id: id(), mesocycleId: m.id, name: deload ? 'Décharge' : `Semaine ${++n}`, startDate: iso(plus(monday, (from + i) * 7)), ...(deload ? { deload: true } : {}) })
    }
  }
  cycle('Base endurance', 'Courir 1 h sans s’arrêter', -24, 8, [3])
  cycle('Force et puissance', 'Squat à 120 kg', -14, 10, [4, 9])
  cycle('Préparation 10 km', '10 km sous 48 min', 4, 8, [7])
  cycle('Bloc été', 'Entretien et trail', 20, 6)

  // Un timer et un modèle de timer à soi, pour montrer la page Timer.
  const step = (name: string, seconds: number) => ({ id: id(), name, seconds })
  const timers = [
    { ...base(created), id: id(), name: 'Fractionné 30/30', prepare: 10, steps: [step('Vite', 30)], rest: 30, rounds: 10, roundRest: 0, cycles: 2, cycleRest: 180, cooldown: 0 },
    { ...base(created), id: id(), name: 'Circuit maison', model: 1, prepare: 10, steps: [step('Burpees', 40), step('Squats sautés', 40), step('Gainage', 40)], rest: 20, rounds: 3, roundRest: 60, cycles: 1, cycleRest: 0, cooldown: 60 },
  ]

  // Historique, jusqu'à hier.
  const sessionLogs: Record<string, unknown>[] = []
  const setLogs: Record<string, unknown>[] = []
  for (let d = start, w = 0; d < today; d = plus(d, 1)) {
    if (weekday(d) === 0 && d > start) w++
    const p = program(weekday(d), w)
    if (!p || rnd() < 0.08 || (weekday(d) === 6 && rnd() < 0.5)) continue
    const t0 = at(d, 18)
    const items = p[1].map(item)
    const log = { ...base(t0), id: id(), plannedSessionId: plannedByDate.get(iso(d)) ?? null, name: p[0], date: iso(d), startedAt: t0, finishedAt: 0, items }
    let t = t0
    items.forEach((it) => it.sets.forEach((s, index) => {
      t += ((it.rest ?? 60) + (s.target.duration ?? 60)) * 1000
      // Une course (série unique) est toujours faite : sa trace GPS doit avoir ses chiffres.
      const done = it.sets.length === 1 || rnd() > 0.04
      setLogs.push({ ...base(t), id: id(), sessionLogId: log.id, itemId: it.id, exerciseId: it.exerciseId, index, date: log.date, target: s.target, actual: done ? s.target : {}, done, doneAt: done ? t : null, extra: false })
    }))
    log.finishedAt = t + 5 * 60000
    // Tracé GPS factice (boucle déformée) pour les courses des 6 dernières semaines.
    const run = items[0]!.sets[0]!.target
    if (run.distance && run.pace && d >= plus(today, -42)) {
      const n = Math.round(run.distance / 20)
      const phase = rnd() * Math.PI
      const loop = (r: number) => Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * 2 * Math.PI
        const wob = 1 + 0.25 * Math.sin(3 * a + phase)
        return [48.85 + r * wob * Math.sin(a), 2.35 + (r * wob * (1 - Math.cos(a))) / Math.cos((48.85 * Math.PI) / 180)] as const
      })
      // La déformation allonge la boucle : on la remet à l'échelle pour qu'elle mesure la distance de la série.
      const lengthOf = (ps: ReturnType<typeof loop>) => ps.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - ps[i - 1]![0], (q[1] - ps[i - 1]![1]) * Math.cos((48.85 * Math.PI) / 180)) * 111320 : 0), 0)
      const r0 = run.distance / (2 * Math.PI) / 111320
      const pts = loop(r0 * (run.distance / lengthOf(loop(r0))))
      // Horodatage proportionnel à la distance parcourue, avec une allure qui varie un peu.
      const cum = [0]
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], (pts[i]![1] - pts[i - 1]![1]) * Math.cos((48.85 * Math.PI) / 180)) * (0.92 + rnd() * 0.16))
      ;(log as Record<string, unknown>).track = pts.map((p, i) => [p[0], p[1], t0 + Math.round((cum[i]! / cum.at(-1)!) * run.duration! * 1000)])
    }
    sessionLogs.push(log)
  }

  // Séances test (squat, développé couché, soulevé de terre) : le 1RM estimé vient d'elles.
  for (const [ago, name, lifts] of [[20, 'Test de max', [['ex-squat', 120], ['ex-bench', 90], ['ex-deadlift', 155]]], [10, 'Test de max', [['ex-squat', 132.5], ['ex-bench', 97.5], ['ex-deadlift', 170]]], [2, 'Test de max', [['ex-squat', 145], ['ex-bench', 102.5], ['ex-deadlift', 182.5]]]] as [number, string, [string, number][]][]) {
    const d = plus(monday, -ago * 7 - 1)
    const t0 = at(d, 10)
    const items = lifts.map(([ex, max], n) => ({ id: `demo-test-${ago}-${n}`, exerciseId: ex, fields: ['reps', 'load'], rest: null, note: '', sets: [], max }))
    const logId = `demo-test-${ago}`
    items.forEach((it, n) => [[3, 0.85], [2, 0.93], [1, 1]].forEach(([reps, share], index) => {
      const t = t0 + (n * 3 + index + 1) * 240000
      setLogs.push({ ...base(t), id: `${it.id}-${index}`, sessionLogId: logId, itemId: it.id, exerciseId: it.exerciseId, index, date: iso(d), target: {}, actual: { reps, load: Math.round((it.max * share!) / 2.5) * 2.5 }, done: true, doneAt: t, extra: true, test: true })
    }))
    sessionLogs.push({ ...base(t0), id: logId, plannedSessionId: null, name, date: iso(d), startedAt: t0, finishedAt: t0 + 45 * 60000, items: items.map(({ max: _, ...it }) => it), test: true })
  }

  // Pesées, deux par semaine environ, qui descendent de 80 vers 76,5 kg ; objectif 75 kg.
  const weighIns: Record<string, unknown>[] = []
  for (let n = 26 * 7; n > 0; n -= 3 + Math.floor(rnd() * 2)) {
    const d = plus(today, -n)
    weighIns.push({ ...base(at(d, 8)), id: `poids-${iso(d)}`, date: iso(d), weight: Math.round((76.5 + (3.5 * n) / 182 + (rnd() - 0.5) * 0.8) * 10) / 10 })
  }
  // Fourchettes : le mois en cours et le suivant, puis 4 semaines passées, la semaine en cours et 2 à venir.
  const range = (scope: 'week' | 'month', d: Date, min: number, max: number) => ({ ...base(created), id: `fourchette-${scope}-${iso(d)}`, scope, start: iso(d), min, max })
  const weightRanges = [
    range('month', new Date(today.getFullYear(), today.getMonth(), 1), 76, 77.5),
    range('month', new Date(today.getFullYear(), today.getMonth() + 1, 1), 75.5, 76.5),
    ...[-4, -3, -2, -1, 0, 1, 2].map((n) => range('week', plus(monday, n * 7), Math.round((76.4 - n * 0.1) * 10) / 10, Math.round((76.9 - n * 0.1) * 10) / 10)),
  ]
  const settings = [{ ...base(created), id: 'settings', formula: 'epley', restSound: true, weightGoal: 75 }]

  return { app: 'meso', version: 1, exportedAt: now.toISOString(), tables: { mesocycles, weeks, plannedSessions, sessionLogs, setLogs, timers, weighIns, weightRanges, settings } }
}
