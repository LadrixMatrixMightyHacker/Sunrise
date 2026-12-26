import { Lock, LockOpen, Pencil, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { alive, patch, remove } from '../../db/repo'
import { METRICS } from '../../domain/metrics'
import { confirmAsk, Empty, Page, Segmented } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ByExercise } from '../historique/HistoryPage'
import { EXERCISE_IMAGES } from '../../db/exerciseImages'
import { ANIMATION_CREDIT } from '../../db/animations'
import { ExerciseForm } from './ExerciseForm'

type Tab = 'about' | 'results'

/** Fiche exercice : À propos (mouvement, puis l'essentiel) et Résultats, le même bilan que dans Historique. */
export function ExercisePage() {
  const { id = '' } = useParams()
  // Retour vers la bibliothèque telle qu'on l'a laissée (catégorie, recherche).
  const back = (useLocation().state as { from?: string } | null)?.from ?? '/programme/exercices'
  const nav = useNavigate()
  const library = useLibrary()
  const settings = useSettings()
  const [tab, setTab] = useState<Tab>('about')
  const [editing, setEditing] = useState(false)
  const data = useLiveQuery(async () => ({
    logs: alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
    sets: alive(await db.setLogs.where('exerciseId').equals(id).toArray()).filter((s) => s.done),
  }), [id])
  const animation = useLiveQuery(async () => (await db.animations.get(id))?.data ?? null, [id])
  if (!library || !data || animation === undefined) return null
  const exercise = library.byId.get(id)
  if (!exercise || exercise.deleted) return <Page title="Exercice introuvable" back={back}><p className="muted">Cet exercice a été supprimé.</p></Page>
  const category = library.categoryById.get(exercise.categoryId)
  const finished = new Set(data.logs.map((l) => l.id))
  const sets = data.sets.filter((s) => finished.has(s.sessionLogId))
  const own = !exercise.builtin

  const del = async () => {
    if (!(await confirmAsk({ title: 'Supprimer l’exercice ?', text: `« ${exercise.name} » disparaîtra de la bibliothèque. Les séances déjà enregistrées le gardent.`, confirm: 'Supprimer l’exercice', danger: true }))) return
    nav('/programme/exercices')
    await remove('exercises', [exercise.id])
  }

  return (
    <Page title={exercise.name} back={back}
      action={own && !exercise.locked ? <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}><Pencil size={18} /> Modifier</button> : undefined}>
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
          {own && (
            <div className="stack">
              {exercise.locked
                ? <button type="button" className="btn" onClick={() => patch('exercises', exercise.id, { locked: 0 })}><LockOpen size={18} /> Défiger pour modifier</button>
                : <button type="button" className="btn" onClick={() => patch('exercises', exercise.id, { locked: 1 })}><Lock size={18} /> Figer l’exercice</button>}
              <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> Supprimer</button>
            </div>
          )}
        </>
      )}

      {tab === 'results' && (sets.length
        ? <ByExercise sets={sets} logs={data.logs} exercise={exercise} settings={settings} library={library} />
        : <Empty title="Pas encore de résultat"><p>Courbes, records et séances s’afficheront après ta première série validée.</p></Empty>)}

      {editing && <ExerciseForm library={library} exercise={exercise} onClose={() => setEditing(false)} />}
    </Page>
  )
}
