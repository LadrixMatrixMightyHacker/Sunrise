import { Check, MapPin, Play, Timer, Trophy } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { startSession } from '../../db/program'
import { alive } from '../../db/repo'
import { addDays, DAYS, mondayOf, weekday } from '../../domain/dates'
import { summarizeItem } from '../../domain/metrics'
import type { PlannedSession } from '../../domain/types'
import { Empty, Loader, Page, Sheet } from '../../ui'
import { useToday } from '../../ui/BrandBar'
import { startKeepingScreenOn } from './rest'
import { useLibrary, type Library } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'

export function TodayPage() {
  const nav = useNavigate()
  const library = useLibrary()
  const today = useToday()
  const [preview, setPreview] = useState<PlannedSession | null>(null)
  const data = useLiveQuery(async () => {
    const weeks = alive(await db.weeks.where('startDate').equals(mondayOf(today)).toArray())
    const planned = alive(await db.plannedSessions.where('weekId').anyOf(weeks.map((w) => w.id)).toArray()).sort((a, b) => a.day - b.day || a.order - b.order)
    const logs = alive(await db.sessionLogs.toArray())
    const following = alive(await db.weeks.where('startDate').equals(addDays(mondayOf(today), 7)).toArray())
    const nextWeek = alive(await db.plannedSessions.where('weekId').anyOf(following.map((w) => w.id)).toArray()).sort((a, b) => a.day - b.day || a.order - b.order)
    return {
      planned,
      nextWeek,
      running: logs.filter((l) => !l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
      doneBy: new Map(logs.filter((l) => l.finishedAt && l.plannedSessionId).map((l) => [l.plannedSessionId!, l.id])),
      templates: alive(await db.plannedSessions.toArray()).filter((s) => !s.weekId),
    }
  }, [today])
  if (!data || !library) return <Loader />
  const { planned, running, doneBy, templates } = data
  const runningIds = new Set(running.map((l) => l.plannedSessionId))
  const open = planned.filter((s) => !runningIds.has(s.id))
  const todays = open.filter((s) => s.day === weekday(today))
  const others = open.filter((s) => s.day !== weekday(today))
  // Jour sans séance : la suivante, cette semaine ou la semaine prochaine.
  const later = others.find((s) => s.day > weekday(today) && !doneBy.has(s.id))
  const following = later ?? data.nextWeek[0]
  const next = following && { name: following.name, when: `${DAYS[following.day]!.toLowerCase()}${later ? '' : ' prochain'}` }
  const start = async (s?: PlannedSession, test?: boolean) => { startKeepingScreenOn(); nav(`/seance/${(await startSession(s, test ?? s?.test)).id}`) }

  return (
    <Page brand title="Séance">
      <div className="quick-actions">
        <button type="button" className="btn" onClick={() => start()}><Play size={18} /> Séance</button>
        <Link to="/timer" className="btn"><Timer size={18} /> Timer</Link>
        <Link to="/course" className="btn"><MapPin size={18} /> Course</Link>
        <button type="button" className="btn" onClick={() => start(undefined, true)}><Trophy size={18} /> Test</button>
      </div>
      {running.map((l) => (
        <section key={l.id} className="card">
          <div><h2>{l.name}</h2><p className="muted small">Séance en cours</p></div>
          <Link to={`/seance/${l.id}`} className="btn btn-primary"><Play size={20} /> Reprendre la séance</Link>
        </section>
      ))}
      {todays.map((s) => (
        <section key={s.id} className="card">
          <div className="row">
            <h2 className="grow">{s.name}</h2>
            {doneBy.has(s.id) && <span className="badge badge-done"><Check size={14} /> Réalisée</span>}
          </div>
          <SessionSummary session={s} library={library} />
          {doneBy.has(s.id)
            ? <Link to={`/historique/${doneBy.get(s.id)}`} className="btn">Voir les résultats</Link>
            : <button type="button" className={running.length ? 'btn' : 'btn btn-primary'} onClick={() => start(s)}><Play size={20} /> Démarrer la séance</button>}
        </section>
      ))}
      {!todays.length && !running.length && (
        <Empty title={planned.length ? 'Rien de prévu aujourd’hui' : 'Aucune séance prévue cette semaine'}>
          {next && <p>Prochaine : {next.when}, {next.name}.</p>}
          {!planned.length && !next && <Link to="/programme" className="btn btn-primary">Créer ma programmation</Link>}
        </Empty>
      )}
      {others.length > 0 && (
        <>
          <h2>Cette semaine</h2>
          <div className="list">
            {others.map((s) => (
              <button key={s.id} type="button" className="item" onClick={() => (doneBy.has(s.id) ? nav(`/historique/${doneBy.get(s.id)}`) : setPreview(s))}>
                <span className="muted num" style={{ width: 34 }}>{DAYS[s.day]!.slice(0, 3)}.</span>
                <span className="grow" style={{ fontWeight: 600 }}>{s.name}</span>
                {doneBy.has(s.id) ? <span className="badge badge-done"><Check size={14} /> Réalisée</span>
                  : s.day < weekday(today) && <span className="badge">Non faite</span>}
              </button>
            ))}
          </div>
        </>
      )}
      {templates.length > 0 && (
        <>
          <h2>Modèles</h2>
          <div className="list">
            {templates.map((t) => <button key={t.id} type="button" className="item" onClick={() => setPreview(t)}><span className="grow" style={{ fontWeight: 600 }}>{t.name}</span></button>)}
          </div>
        </>
      )}
      {preview && (
        <Sheet title={preview.name} onClose={() => setPreview(null)}>
          <SessionSummary session={preview} library={library} />
          <button type="button" className="btn btn-primary" onClick={() => start(preview)}><Play size={20} /> Démarrer aujourd’hui</button>
        </Sheet>
      )}
    </Page>
  )
}

function SessionSummary({ session, library }: { session: PlannedSession; library: Library }) {
  return (
    <div className="stack">
      {session.note && <p className="muted">{session.note}</p>}
      {session.items.map((item) => {
        const exercise = library.byId.get(item.exerciseId)
        return (
          <div key={item.id} className="row">
            <ExerciseIcon exercise={exercise ?? { icon: 'dumbbell', image: null }} color={library.colorOf(exercise)} />
            <div className="grow">
              {/* Une sortie longue ne contient souvent que « Sortie longue » : inutile de l'écrire deux fois. */}
              {exercise?.name !== session.name && <p style={{ fontWeight: 600 }}>{exercise?.name ?? 'Exercice inconnu'}</p>}
              <p className="muted small">{summarizeItem(item, exercise?.distanceUnit ?? 'm')}</p>
            </div>
          </div>
        )
      })}
      {!session.items.length && <p className="muted">Aucun exercice prévu dans cette séance.</p>}
    </div>
  )
}