import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { ANALYSES } from '../../analyses'
import { ExerciseProgress, mainMetric } from '../../analyses/progress'
import { capitalize, fmtFull } from '../../domain/dates'
import { formatValues } from '../../domain/metrics'
import type { Exercise, SessionLog, SetLog, Settings } from '../../domain/types'
import type { Library } from '../../ui/data'

/**
 * Bilan d'un exercice, le même dans Analyse > Exercices, dans la fiche et pendant une séance : courbes, records,
 * puis séances. `links` à false : les séances ne s'ouvrent pas, pour ne pas quitter la séance en cours.
 */
export function ByExercise({ sets, logs, exercise, settings, library, links = true }: { sets: SetLog[]; logs: SessionLog[]; exercise: Exercise; settings: Settings; library: Library; links?: boolean }) {
  const unit = exercise.distanceUnit
  const sessions = logs.map((log) => ({ log, sets: sets.filter((s) => s.sessionLogId === log.id).sort((a, b) => a.index - b.index) })).filter((x) => x.sets.length)
  // Avec une charge, « Charge et 1RM » montre déjà la progression.
  const loaded = mainMetric(exercise, sets) === 'load'
  return (
    <>
      {!loaded && <section className="card"><h2>Progression</h2><ExerciseProgress exercise={exercise} sets={sets} /></section>}
      {ANALYSES.map((a) => a.scope === 'exercise' && a.applies(exercise) && (loaded || a.id !== 'charge-1rm') && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} exercise={exercise} settings={settings} library={library} /></section>
      ))}
      <h2 className="section-title">Séances</h2>
      <div className="list">
        {sessions.map(({ log, sets: own }) => {
          const row = (
            <span className="grow">
              <span className="muted small" style={{ display: 'block' }}>{capitalize(fmtFull(log.date))}, {log.name}</span>
              <span className="num" style={{ fontWeight: 600 }}>{own.map((s) => formatValues(s.actual, unit)).join('  /  ')}</span>
            </span>
          )
          return links
            ? <Link key={log.id} to={`/historique/${log.id}`} className="item">{row}<ChevronRight size={20} className="muted" /></Link>
            : <div key={log.id} className="item">{row}</div>
        })}
      </div>
    </>
  )
}
