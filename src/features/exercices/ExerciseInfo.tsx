import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { ANIMATION_CREDIT } from '../../db/animations'
import { db } from '../../db/db'
import { EXERCISE_IMAGES } from '../../db/exerciseImages'
import { alive } from '../../db/repo'
import { METRICS } from '../../domain/metrics'
import type { Exercise } from '../../domain/types'
import { Empty, Segmented } from '../../ui'
import { useSettings, type Library } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ByExercise } from './ByExercise'

type Tab = 'about' | 'results'

/**
 * Contenu de la fiche d'un exercice : À propos (mouvement, puis l'essentiel) et Résultats, le même bilan que dans
 * Analyse. Sert à la page de l'exercice et à la fenêtre ouverte pendant une séance (`links` à false : on n'en sort pas).
 */
export function ExerciseInfo({ exercise, library, links = true, children }: { exercise: Exercise; library: Library; links?: boolean; children?: ReactNode }) {
  const settings = useSettings()
  const [tab, setTab] = useState<Tab>('about')
  const data = useLiveQuery(async () => ({
    logs: alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
    sets: alive(await db.setLogs.where('exerciseId').equals(exercise.id).toArray()).filter((s) => s.done),
  }), [exercise.id])
  const animation = useLiveQuery(async () => (await db.animations.get(exercise.id))?.data ?? null, [exercise.id])
  if (!data || animation === undefined) return null
  const category = library.categoryById.get(exercise.categoryId)
  const finished = new Set(data.logs.map((l) => l.id))
  const sets = data.sets.filter((s) => finished.has(s.sessionLogId))

  return (
    <>
      <Segmented label="Partie de la fiche" value={tab} onChange={setTab}
        options={[{ value: 'about', label: 'À propos' }, { value: 'results', label: 'Résultats' }]} />

      {tab === 'about' && (
        <>
          {animation && (
            <section className="card">
              <h2>Animation</h2>
              <div className="ex-images ex-animation"><img src={animation} alt={`${exercise.name}, animation du mouvement`} /></div>
              <p className="muted small credit">{ANIMATION_CREDIT}</p>
            </section>
          )}
          {!animation && EXERCISE_IMAGES[exercise.id] && (() => {
            const img = EXERCISE_IMAGES[exercise.id]!
            return (
              <section className="card">
                <h2>Illustration</h2>
                <div className="ex-images">
                  <img src={`${import.meta.env.BASE_URL}exercices/${img.file}`} loading="lazy" alt={`${exercise.name}, illustration du mouvement`} />
                </div>
                <p className="muted small credit">{img.author === 'contributeur wger' ? 'wger.de' : `${img.author}, wger.de`}</p>
              </section>
            )
          })()}
          <section className="card">
            <div className="row">
              <ExerciseIcon exercise={exercise} color={category?.color} />
              <div className="grow">
                <p style={{ fontWeight: 600 }}>{category?.name ?? 'Sans catégorie'}</p>
                <p className="muted small">Mesure : {exercise.metrics.map((k) => METRICS[k].label + (k === 'distance' ? ` (${exercise.distanceUnit})` : '')).join(', ')}</p>
              </div>
            </div>
            <p className="muted">{sets.length ? `${new Set(sets.map((s) => s.sessionLogId)).size} séance${new Set(sets.map((s) => s.sessionLogId)).size > 1 ? 's' : ''}, ${sets.length} série${sets.length > 1 ? 's' : ''} réalisée${sets.length > 1 ? 's' : ''}.` : 'Jamais fait pour l’instant.'}</p>
          </section>
          {children}
        </>
      )}

      {tab === 'results' && (sets.length
        ? <ByExercise sets={sets} logs={data.logs} exercise={exercise} settings={settings} library={library} links={links} />
        : <Empty title="Pas encore de résultat"><p>Courbes, records et séances s’afficheront après ta première série validée.</p></Empty>)}
    </>
  )
}
