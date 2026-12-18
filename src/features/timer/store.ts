import { useEffect, useState, useSyncExternalStore } from 'react'
import { buildPhases, phaseAt, totalSeconds, type Phase } from '../../domain/timer'
import type { IntervalTimer } from '../../domain/types'

/**
 * États du timer fractionné et du chronomètre. Comme le chrono de repos, on garde des heures
 * (départ, pause) et pas des compteurs : tout reste juste après un verrouillage ou un rechargement.
 */
function persisted<T>(key: string) {
  const subs = new Set<() => void>()
  let value: T | null = (() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
    } catch {
      return null
    }
  })()
  return {
    get: () => value,
    set(next: T | null) {
      value = next
      try {
        if (next) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
      } catch {
        // Stockage indisponible : l'état vit seulement le temps de la visite.
      }
      subs.forEach((fn) => fn())
    },
    use: () => useSyncExternalStore((fn) => (subs.add(fn), () => void subs.delete(fn)), () => value),
  }
}

interface Clock { startedAt: number; pausedAt: number | null; pausedTotal: number }
const elapsedOf = (c: Clock, now: number) => ((c.pausedAt ?? now) - c.startedAt - c.pausedTotal) / 1000
const pause = (c: Clock): Clock => (c.pausedAt ? c : { ...c, pausedAt: Date.now() })
const resume = (c: Clock): Clock => (c.pausedAt ? { ...c, pausedAt: null, pausedTotal: c.pausedTotal + Date.now() - c.pausedAt } : c)

/* ---------- Timer fractionné ---------- */

export interface Run extends Clock { name: string; phases: Phase[] }
export const run = persisted<Run>('sunrise-timer')

export function startRun(timer: IntervalTimer) {
  run.set({ name: timer.name, phases: buildPhases(timer), startedAt: Date.now(), pausedAt: null, pausedTotal: 0 })
}
export const pauseRun = () => { const r = run.get(); if (r) run.set({ ...r, ...pause(r) }) }
export const resumeRun = () => { const r = run.get(); if (r) run.set({ ...r, ...resume(r) }) }
export const stopRun = () => run.set(null)
/** Passe à la phase suivante (ou revient au début de la phase en cours si `back`). */
export function skip(back = false) {
  const r = run.get()
  if (!r) return
  const now = Date.now()
  const at = phaseAt(r.phases, elapsedOf(r, now))
  if (!at) return
  const startOf = (i: number) => r.phases.slice(0, i).reduce((s, p) => s + p.seconds, 0)
  const target = back ? startOf(at.index) : startOf(at.index + 1)
  // On décale le départ pour que le temps écoulé tombe pile sur la phase voulue.
  run.set({ ...r, startedAt: (r.pausedAt ?? now) - r.pausedTotal - target * 1000 })
}
/** « Fait » sur une étape à valider : on enchaîne aussitôt sur la phase suivante. */
export function validateStep() {
  const r = run.get()
  if (!r) return
  if (r.pausedAt) resumeRun()
  skip()
}

export function useNow(on: boolean, every = 200): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!on) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [on, every])
  return now
}

export function runState(r: Run, now: number) {
  const elapsed = elapsedOf(r, now)
  const total = totalSeconds(r.phases)
  const at = phaseAt(r.phases, elapsed)
  // Pendant une étape à valider, le temps écoulé s'arrête au début de l'étape.
  const startOf = at ? r.phases.slice(0, at.index).reduce((s, p) => s + p.seconds, 0) : total
  return { elapsed: at?.waiting ? startOf : Math.min(elapsed, total), total, done: !at, index: at?.index ?? r.phases.length - 1, left: at?.left ?? 0, paused: !!r.pausedAt, waiting: !!at?.waiting }
}

/* ---------- Chronomètre ---------- */

export interface Watch extends Clock { laps: number[] }
export const watch = persisted<Watch>('sunrise-chrono')
export const watchElapsed = (w: Watch, now: number) => elapsedOf(w, now)
export const startWatch = () => {
  const w = watch.get()
  watch.set(w ? { ...w, ...resume(w) } : { startedAt: Date.now(), pausedAt: null, pausedTotal: 0, laps: [] })
}
export const pauseWatch = () => { const w = watch.get(); if (w) watch.set({ ...w, ...pause(w) }) }
export const lapWatch = () => { const w = watch.get(); if (w && !w.pausedAt) watch.set({ ...w, laps: [...w.laps, elapsedOf(w, Date.now())] }) }
export const resetWatch = () => watch.set(null)
