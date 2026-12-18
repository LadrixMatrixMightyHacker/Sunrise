import { Lock, LockOpen, Pencil, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ANALYSES } from '../../analyses'
import { db } from '../../db/db'
import { alive, patch, remove } from '../../db/repo'
import { METRIC_KEYS, METRICS } from '../../domain/metrics'
import { confirmAsk, Empty, Page, Segmented } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseIcon, Glyph } from '../../ui/icons'
import { ByExercise } from '../historique/HistoryPage'
import { MUSCLES, type MuscleInfo } from '../../db/muscles'
import { BodyMap } from '../../ui/body/BodyMap'
import { EXERCISE_IMAGES } from '../../db/exerciseImages'
import { ExerciseForm } from './ExerciseForm'

type Tab = 'about' | 'history' | 'progress'

/** Fiche exercice : À propos (champs figés visibles), Historique et Progrès de cet exercice. */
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
  if (!library || !data) return null
  const exercise = library.byId.get(id)
  if (!exercise || exercise.deleted) return <Page title="Exercice introuvable" back={back}><p className="muted">Cet exercice a été supprimé.</p></Page>
  const category = library.categoryById.get(exercise.categoryId)
  const finished = new Set(data.logs.map((l) => l.id))
  const sets = data.sets.filter((s) => finished.has(s.sessionLogId))
  const own = !exercise.builtin
  const muscles = (MUSCLES[exercise.id] ?? exercise.muscles) as MuscleInfo | undefined

  const del = async () => {
    if (!(await confirmAsk({ title: 'Supprimer l’exercice ?', text: `« ${exercise.name} » disparaîtra de la bibliothèque. Les séances déjà enregistrées le gardent.`, confirm: 'Supprimer l’exercice', danger: true }))) return
    nav('/programme/exercices')
    await remove('exercises', [exercise.id])
  }

  return (
    <Page title={exercise.name} back={back}
      action={own && !exercise.locked ? <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}><Pencil size={18} /> Modifier</button> : undefined}>
      <Segmented label="Partie de la fiche" value={tab} onChange={setTab}
        options={[{ value: 'about', label: 'À propos' }, { value: 'history', label: 'Historique' }, { value: 'progress', label: 'Progrès' }]} />

      {tab === 'about' && (
        <>
          <section className="card">
            <div className="row">
              <ExerciseIcon exercise={exercise} color={category?.color} large />
              <label className="field grow"><span>Nom</span><input className="input" value={exercise.name} disabled /></label>
            </div>
            <label className="field"><span>Catégorie</span><input className="input" value={category?.name ?? 'Sans catégorie'} disabled /></label>
            <div className="field">
              <span className="legend">Champs mesurés</span>
              <div className="wrap">{METRIC_KEYS.map((k) => <span key={k} className="chip chip-static" aria-pressed={exercise.metrics.includes(k)}>{METRICS[k].label}</span>)}</div>
            </div>
            {exercise.metrics.includes('distance') && <p className="muted small">Distance en {exercise.distanceUnit === 'km' ? 'kilomètres' : 'mètres'}.</p>}
            <div className="field">
              <span className="legend">Icône</span>
              <div className="icon-grid"><span className="icon-static"><Glyph name={exercise.icon} size={22} /></span></div>
            </div>
          </section>
          {EXERCISE_IMAGES[exercise.id] && (() => {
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
            <h2>Muscles sollicités</h2>
            {muscles && muscles.primary.length
              ? <>
                <BodyMap muscles={muscles} />
              </>
              : <p className="muted">{own ? 'Choisis les muscles de cet exercice avec « Modifier ».' : 'Muscles non renseignés.'}</p>}
          </section>
          <div className="figures card">
            <div className="figure"><b className="num">{new Set(sets.map((s) => s.sessionLogId)).size}</b><span>Séances</span></div>
            <div className="figure"><b className="num">{sets.length}</b><span>Séries réalisées</span></div>
          </div>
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

      {tab === 'history' && (sets.length
        ? <ByExercise sets={sets} logs={data.logs} unit={exercise.distanceUnit} formula={settings.formula} />
        : <Empty title="Pas encore de séance"><p>Les séries réalisées de cet exercice apparaîtront ici, séance par séance.</p></Empty>)}

      {tab === 'progress' && (sets.length
        ? ANALYSES.map((a) => a.scope === 'exercise' && a.applies(exercise) && (
          <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} exercise={exercise} settings={settings} library={library} /></section>
        ))
        : <Empty title="Pas encore de progrès à montrer"><p>Records, charge et 1RM estimé s’afficheront après les premières séances.</p></Empty>)}

      {editing && <ExerciseForm library={library} exercise={exercise} onClose={() => setEditing(false)} />}
    </Page>
  )
}
