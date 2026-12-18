import type { Muscle, MuscleInfo } from '../../db/muscles'
import { MUSCLE_NAMES } from '../../db/muscles'
import { anteriorData, posteriorData, type BodyZone } from './data'

/** free-exercise-db → zones du schéma (correspondance de l'étude « Bibliothèque de schémas corporels »). */
const ZONES: Record<Muscle, BodyZone[]> = {
  abdominals: ['abs', 'obliques'], abductors: ['abductors'], adductors: ['adductor'], biceps: ['biceps'],
  calves: ['calves', 'left-soleus', 'right-soleus'], chest: ['chest'], forearms: ['forearm'], glutes: ['gluteal'],
  hamstrings: ['hamstring'], lats: ['upper-back'], 'lower back': ['lower-back'], 'middle back': ['upper-back'], neck: ['neck'],
  quadriceps: ['quadriceps'], shoulders: ['front-deltoids', 'back-deltoids'], traps: ['trapezius'], triceps: ['triceps'],
}

/** Schéma face et dos : muscles principaux en rouge signal, secondaires en graphite, le reste en gris. */
export function BodyMap({ muscles }: { muscles: MuscleInfo }) {
  const level = new Map<BodyZone, 'primary' | 'secondary'>()
  for (const m of muscles.secondary) for (const z of ZONES[m]) level.set(z, 'secondary')
  for (const m of muscles.primary) for (const z of ZONES[m]) level.set(z, 'primary')
  const view = (data: typeof anteriorData, label: string) => (
    <figure className="body-view">
      <svg viewBox="0 0 100 200" role="img" aria-label={`Vue de ${label}`}>
        {data.map((zone) => zone.svgPoints.map((points, i) => (
          <polygon key={zone.muscle + i} points={points} className={`zone zone-${level.get(zone.muscle) ?? 'rest'}`} />
        )))}
      </svg>
      <figcaption>{label === 'face' ? 'Face' : 'Dos'}</figcaption>
    </figure>
  )
  return (
    <div className="body-map">
      <div className="body-views">{view(anteriorData, 'face')}{view(posteriorData, 'dos')}</div>
      <dl className="body-legend">
        <div><dt><i className="zone-primary" />Principaux</dt><dd>{muscles.primary.map((m) => MUSCLE_NAMES[m]).join(', ') || '–'}</dd></div>
        {muscles.secondary.length > 0 && <div><dt><i className="zone-secondary" />Secondaires</dt><dd>{muscles.secondary.map((m) => MUSCLE_NAMES[m]).join(', ')}</dd></div>}
      </dl>
    </div>
  )
}
