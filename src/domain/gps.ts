/** Calculs du suivi de course GPS : distance, allure, temps intermédiaires, tracé. */
export type Fix = [lat: number, lng: number, t: number, accuracy: number]

const R = 6371000
const rad = (d: number) => (d * Math.PI) / 180
/** Distance en mètres entre deux points (formule de haversine). */
export function haversine(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[0] - a[0])
  const dLng = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/**
 * Au-delà, une position est trop imprécise pour compter (mètres). 50 m plutôt que 35 : en ville ou au
 * départ, l'iPhone annonce souvent 40 à 50 m, et un seuil trop strict ne gardait rien sur une sortie courte.
 */
export const MAX_ACCURACY = 50
/** Vitesse impossible à pied ou en VTT : un saut de position, ignoré (m/s). */
const MAX_SPEED = 15
/** Sans position pendant ce délai (écran verrouillé, tunnel), on parle d'une coupure (ms). */
export const GAP = 20000
/** Positions cohérentes entre elles mais loin du point gardé : c'était ce point qui était faux. */
const RECOVER = 3

const speed = (a: Fix, b: Fix) => {
  const dt = (b[2] - a[2]) / 1000
  return dt > 0 ? haversine([a[0], a[1]], [b[0], b[1]]) / dt : Infinity
}

/**
 * Garde les positions fiables : précision suffisante, un vrai déplacement depuis le point précédent
 * (le GPS « tremble » à l'arrêt : au moins 3 m, et au moins le tiers de l'imprécision annoncée),
 * et pas de téléportation. Si plusieurs positions de suite s'accordent entre elles mais pas avec
 * le dernier point gardé (souvent le tout premier, imprécis), c'est ce point qui est écarté.
 */
export function cleanTrack(fixes: Fix[]): Fix[] {
  const out: Fix[] = []
  let jumped: Fix[] = []
  for (const f of fixes) {
    if (f[3] > MAX_ACCURACY) continue
    const last = out.at(-1)
    if (last) {
      const d = haversine([last[0], last[1]], [f[0], f[1]])
      if (d < Math.max(3, Math.min(f[3], last[3]) / 3)) continue
      if (speed(last, f) > MAX_SPEED && f[2] - last[2] < GAP) {
        const prev = jumped.at(-1)
        jumped = prev && speed(prev, f) <= MAX_SPEED ? [...jumped, f] : [f]
        if (jumped.length >= RECOVER) {
          if (out.length === 1) out.length = 0 // départ faux : on repart des bonnes positions
          out.push(...jumped)
          jumped = []
        }
        continue
      }
    }
    jumped = []
    out.push(f)
  }
  return out
}

export interface RunStats {
  distance: number
  /** Coupures de plus de GAP : pendant ce temps la position n'a pas été suivie (estimée en ligne droite). */
  gaps: number
  splits: { km: number; seconds: number }[]
}

/** Distance totale et temps de chaque kilomètre (temps de course `moving` hors pauses, en ms). */
export function runStats(track: Fix[] | [number, number, number][]): RunStats {
  let distance = 0
  let gaps = 0
  const splits: RunStats['splits'] = []
  let splitStart = track[0]?.[2] ?? 0
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1]!
    const b = track[i]!
    if (b[2] - a[2] > GAP) gaps++
    const d = haversine([a[0], a[1]], [b[0], b[1]])
    const before = distance
    distance += d
    // Passage d'un kilomètre : on interpole l'instant exact.
    for (let k = Math.floor(before / 1000) + 1; k <= Math.floor(distance / 1000); k++) {
      const t = a[2] + ((k * 1000 - before) / d) * (b[2] - a[2])
      splits.push({ km: k, seconds: Math.round((t - splitStart) / 1000) })
      splitStart = t
    }
  }
  return { distance, gaps, splits }
}

/** Allure du moment (s/km) sur les `window` dernières secondes, null si trop peu de mouvement. */
export function currentPace(track: Fix[], now: number, window = 30): number | null {
  const recent = track.filter((f) => now - f[2] <= window * 1000)
  if (recent.length < 2) return null
  const { distance } = runStats(recent)
  const seconds = (recent.at(-1)![2] - recent[0]![2]) / 1000
  return distance > 20 && seconds > 0 ? (seconds / distance) * 1000 : null
}

/** Allège le tracé à enregistrer : un point tous les `step` mètres environ. */
export function thin(track: Fix[], step = 10): [number, number, number][] {
  const out: [number, number, number][] = []
  for (const f of track) {
    const last = out.at(-1)
    if (!last || haversine([last[0], last[1]], [f[0], f[1]]) >= step || f === track.at(-1)) out.push([f[0], f[1], f[2]])
  }
  return out
}
