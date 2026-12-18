import { Pencil, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { deleteLog } from '../../db/program'
import { alive, patch } from '../../db/repo'
import { capitalize, fmtFull } from '../../domain/dates'
import { formatLength, formatNumber, formatTime, formatValues } from '../../domain/metrics'
import { VOLUMES } from '../../domain/stats'
import { confirmAsk, Page, TimedTitle } from '../../ui'
import { useLibrary } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { RouteTrace } from '../course/RouteTrace'
import { runStats } from '../../domain/gps'

export function LogPage() {
  const { logId = '' } = useParams()
  const nav = useNavigate()
  const library = useLibrary()
  const data = useLiveQuery(async () => ({
    log: await db.sessionLogs.get(logId),
    sets: alive(await db.setLogs.where('sessionLogId').equals(logId).toArray()),
  }), [logId])
  if (!data || !library) return null
  const { log, sets } = data
  if (!log || log.deleted) return <Page title="Séance introuvable" back="/analyse/historique"><p className="muted">Cette séance a été supprimée.</p></Page>
  const done = sets.filter((s) => s.done)
  const tonnage = done.reduce((t, s) => t + VOLUMES.tonnage.of(s), 0)
  // Course, vélo… : distance cumulée (en mètres) et allure moyenne sur les séries chronométrées.
  const distance = done.reduce((t, s) => t + (s.actual.distance ?? 0), 0)
  const timed = done.filter((s) => s.actual.distance && s.actual.duration)
  const timedDistance = timed.reduce((t, s) => t + s.actual.distance!, 0)
  const pace = timedDistance > 0 ? Math.round((timed.reduce((t, s) => t + s.actual.duration!, 0) / timedDistance) * 1000) : null

  const changeDate = async (date: string) => {
    await patch('sessionLogs', log.id, { date })
    for (const s of sets) await patch('setLogs', s.id, { date })
  }

  return (
    <Page title={<TimedTitle name={log.name} startedAt={log.startedAt} finishedAt={log.finishedAt} />} back="/analyse/historique" action={<Link to={`/seance/${log.id}`} className="btn"><Pencil size={18} /> Corriger</Link>}>
      <p className="muted">{capitalize(fmtFull(log.date))}</p>
      <div className="card figures">
        <div className="figure"><b>{done.length}/{sets.length}</b><span>Séries réalisées</span></div>
        {log.finishedAt && <div className="figure"><b>{formatLength(log.finishedAt - log.startedAt)}</b><span>Durée totale</span></div>}
        {distance > 0 && <div className="figure"><b>{distance >= 1000 ? `${formatNumber(distance / 1000)} km` : `${formatNumber(distance, 0)} m`}</b><span>Distance</span></div>}
        {pace !== null && <div className="figure"><b>{formatTime(pace)}/km</b><span>Allure moyenne</span></div>}
        {tonnage > 0 && <div className="figure"><b>{formatNumber(tonnage, 0)} kg</b><span>Tonnage</span></div>}
      </div>
      {log.track && log.track.length > 1 && (
        <section className="card">
          <h2>Parcours</h2>
          <RouteTrace track={log.track} />
          <table><tbody>{runStats(log.track).splits.map((s) => <tr key={s.km}><td>Km {s.km}</td><td className="num">{formatTime(s.seconds)}</td></tr>)}</tbody></table>
        </section>
      )}
      {log.items.map((item) => {
        const exercise = library.byId.get(item.exerciseId)
        const unit = exercise?.distanceUnit ?? 'm'
        const own = sets.filter((s) => s.itemId === item.id).sort((a, b) => a.index - b.index)
        if (!own.length) return null
        return (
          <section key={item.id} className="card">
            <div className="row">
              <ExerciseIcon exercise={exercise ?? { icon: 'dumbbell', image: null }} color={library.colorOf(exercise)} />
              <h2 className="grow"><Link to={`/analyse/historique?vue=exercice&exercice=${item.exerciseId}`}>{exercise?.name ?? 'Exercice inconnu'}</Link></h2>
            </div>
            <div className="log-sets num">
              <span /><span className="th">Prévu</span><span className="th">Réalisé</span>
              {own.map((s, i) => (
                <Fragment key={s.id}>
                  <span>{i + 1}</span>
                  <span className="muted">{formatValues(s.target, unit) || (s.extra ? 'En plus' : 'Libre')}</span>
                  {s.done ? <b>{formatValues(s.actual, unit) || 'Réalisée'}</b> : <span className="muted">Non réalisée</span>}
                </Fragment>
              ))}
            </div>
          </section>
        )
      })}
      <label className="field">
        <span>Date de la séance</span>
        <input className="input" type="date" value={log.date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
      </label>
      <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
        if (!(await confirmAsk({ title: 'Supprimer cette séance ?', text: 'Ses séries sortiront de l’historique, des records et des graphiques.', confirm: 'Supprimer la séance', danger: true }))) return
        nav('/analyse/historique')
        await deleteLog(log.id)
      }}><Trash2 size={18} /> Supprimer la séance</button>
    </Page>
  )
}