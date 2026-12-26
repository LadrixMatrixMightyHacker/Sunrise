import { Check, Plus, Trash2, Trophy } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { addLogItem, addLogSet, deleteLog } from '../../db/program'
import { alive, patch, remove } from '../../db/repo'
import { fmtFull, fmtShort } from '../../domain/dates'
import { editActual, entryMetrics, previousValues, resolveActual } from '../../domain/execution'
import { formatTime, formatValues, METRICS, stepOf, unitOf } from '../../domain/metrics'
import type { Exercise, MetricKey, PlannedItem, SessionLog, SetLog } from '../../domain/types'
import { confirmAsk, Empty, MetricInput, Page, TimedTitle } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ExercisePicker } from '../exercices/ExerciseList'
import { startRest, stopRest, unlockAudio, useRest, useWakeLock } from './rest'

export function SessionPage() {
  const { logId = '' } = useParams()
  const nav = useNavigate()
  const library = useLibrary()
  const settings = useSettings()
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)
  const [picking, setPicking] = useState(false)
  const scrollNext = useRef(false)
  const data = useLiveQuery(async () => {
    const log = await db.sessionLogs.get(logId)
    return { log, sets: alive(await db.setLogs.where('sessionLogId').equals(logId).toArray()) }
  }, [logId])
  const log = data?.log
  const running = !!log && !log.finishedAt && !log.deleted
  useWakeLock(running)
  const rest = useRest(logId, settings.restSound)

  /** Séries dans l'ordre de la séance. */
  const ordered = useMemo(() => {
    if (!data?.log) return []
    const rank = new Map(data.log.items.map((it, i) => [it.id, i]))
    return [...data.sets].sort((a, b) => (rank.get(a.itemId) ?? 0) - (rank.get(b.itemId) ?? 0) || a.index - b.index)
  }, [data])

  // undefined = automatique : la première série à faire s'ouvre toute seule.
  const activeId = openId === undefined ? (running ? ordered.find((s) => !s.done)?.id : undefined) : openId
  useEffect(() => {
    if (!scrollNext.current || !activeId) return
    scrollNext.current = false
    document.getElementById(`set-${activeId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [activeId])

  if (!data || !library) return null
  if (!log || log.deleted) return <Page title="Séance introuvable" back="/"><p className="muted">Cette séance a été supprimée.</p></Page>

  const done = ordered.filter((s) => s.done).length

  const validate = async (set: SetLog, item: PlannedItem, exercise: Exercise | undefined) => {
    unlockAudio()
    const position = ordered.findIndex((s) => s.id === set.id)
    const next = [...ordered.slice(position + 1), ...ordered.slice(0, position)].find((s) => !s.done)
    scrollNext.current = true
    setOpenId(next?.id ?? null)
    const previous = previousValues(ordered, set)
    // On relit la ligne en base : le dernier chiffre tapé peut être plus récent que l'affichage.
    await patch('setLogs', set.id, (row) => ({
      actual: resolveActual(row.actual, row.target, previous, entryMetrics(item, exercise)), done: true, doneAt: Date.now(),
    }))
    if (running && item.rest && next) startRest(log.id, item.rest)
  }

  const finish = async () => {
    const missing = ordered.length - done
    if (done === 0) {
      const ok = await confirmAsk({ title: 'Abandonner la séance ?', text: 'Aucune série n’est validée : il n’y a rien à enregistrer.', confirm: 'Abandonner la séance', danger: true })
      if (!ok) return
      stopRest()
      nav('/')
      return deleteLog(log.id)
    }
    if (missing) {
      const ok = await confirmAsk({
        title: 'Terminer la séance ?',
        text: missing > 1 ? `${missing} séries ne sont pas validées. Elles resteront notées comme non réalisées.` : 'Une série n’est pas validée. Elle restera notée comme non réalisée.',
        confirm: 'Terminer la séance',
      })
      if (!ok) return
    }
    stopRest()
    await patch('sessionLogs', log.id, { finishedAt: Date.now() })
    nav(`/historique/${log.id}`, { replace: true })
  }

  return (
    <div className="run-wrap">
      <Page title={<TimedTitle name={log.name} startedAt={log.startedAt} finishedAt={log.finishedAt} />} back={running ? '/' : `/historique/${log.id}`} action={<span className="muted num">{done}/{ordered.length}</span>}>
        {!running && <p className="muted">Correction de la séance du {fmtFull(log.date)}.</p>}
        <div className="progress" role="progressbar" aria-label="Séries réalisées" aria-valuenow={done} aria-valuemin={0} aria-valuemax={ordered.length}>
          <i style={{ transform: `scaleX(${ordered.length ? done / ordered.length : 0})` }} />
        </div>
        {log.test && <p className="banner"><Trophy size={18} />Séance test : monte en charge par paliers sur 1 à 3 répétitions. La plus lourde série réussie devient ton « Max testé », visible dans les records et sur la fiche de l’exercice.</p>}
        {log.items.length === 0 && <Empty title="Séance vide"><p>Ajoute le premier exercice pour commencer la saisie.</p></Empty>}
        {log.items.map((item) => {
          const sets = ordered.filter((s) => s.itemId === item.id)
          const exercise = library.byId.get(item.exerciseId)
          const unit = exercise?.distanceUnit ?? 'm'
          if (!sets.length) return null
          return (
            <section key={item.id} className="card">
              <div className="row">
                <ExerciseIcon exercise={exercise ?? { icon: 'dumbbell', image: null }} color={library.colorOf(exercise)} />
                <div className="grow">
                  <h2>{exercise?.name ?? 'Exercice inconnu'}</h2>
                  {item.rest !== null && <p className="muted small">Repos {formatTime(item.rest)}</p>}
                </div>
              </div>
              {item.note && <p>{item.note}</p>}
              <LastTime log={log} exerciseId={item.exerciseId} unit={unit} />
              <div className="sets">
                <div className="set-grid sets-head"><span /><span>Prévu</span><span>Réalisé</span><span /></div>
                {sets.map((s, i) => (
                  <SetRow key={s.id} set={s} number={i + 1} open={s.id === activeId} exercise={exercise} metrics={entryMetrics(item, exercise)}
                    suggestion={resolveActual(s.actual, s.target, previousValues(ordered, s), entryMetrics(item, exercise))}
                    onToggle={() => setOpenId(s.id === activeId ? null : s.id)}
                    onValidate={() => validate(s, item, exercise)} />
                ))}
              </div>
              <button type="button" className="btn btn-quiet" onClick={() => addLogSet(log, item)}><Plus size={18} /> Série en plus</button>
            </section>
          )
        })}
        <button type="button" className="btn" onClick={() => setPicking(true)}><Plus size={20} /> Ajouter un exercice</button>
        {picking && <ExercisePicker library={library} onClose={() => setPicking(false)} onPick={(e) => { setPicking(false); setOpenId(undefined); void addLogItem(log, e) }} />}
      </Page>
      <div className="dock">
        {rest && (
          <div className="rest" role="timer">
            <div>
              <p className="muted small">{rest.seconds ? 'Repos' : 'Repos terminé'}</p>
              <strong>{rest.seconds ? formatTime(rest.seconds) : 'C’est reparti'}</strong>
            </div>
            <button type="button" className="btn" onClick={stopRest}>{rest.seconds ? 'Passer' : 'Fermer'}</button>
            <div className="progress"><i style={{ transform: `scaleX(${rest.ratio})` }} /></div>
          </div>
        )}
        {running
          ? <button type="button" className={done === ordered.length && done ? 'btn btn-primary' : 'btn'} onClick={finish}>Terminer la séance</button>
          : <button type="button" className="btn btn-primary" onClick={() => nav(`/historique/${log.id}`)}>Corrections terminées</button>}
      </div>
    </div>
  )
}

/** Distance, durée et allure : une valeur par ligne, plutôt qu'un point qui pend en fin de ligne. */
const Values = ({ text }: { text: string }) => text.split(' · ').map((v) => <span key={v} style={{ display: 'block' }}>{v}</span>)

function SetRow({ set, number, open, exercise, metrics, suggestion, onToggle, onValidate }: {
  set: SetLog
  number: number
  open: boolean
  exercise: Exercise | undefined
  metrics: MetricKey[]
  suggestion: SetLog['actual']
  onToggle: () => void
  onValidate: () => void
}) {
  const unit = exercise?.distanceUnit ?? 'm'
  const edit = (k: MetricKey, v: number | undefined) => patch('setLogs', set.id, (row) => ({ actual: editActual(row.actual, k, v, row.done) }))
  const bump = (k: MetricKey, delta: number) =>
    patch('setLogs', set.id, (row) => ({ actual: editActual(row.actual, k, Math.max(0, (row.actual[k] ?? suggestion[k] ?? 0) + delta), row.done) }))
  return (
    <div className="set" id={`set-${set.id}`} data-done={set.done} data-open={open}>
      <div className="set-grid">
        <button type="button" className="set-open num" onClick={onToggle} aria-expanded={open} aria-label={`Série ${number}`}>
          <b>{number}</b>
          <span className="muted"><Values text={formatValues(set.target, unit) || (set.extra ? 'En plus' : 'Libre')} /></span>
          <span className="real"><Values text={formatValues(set.actual, unit) || '–'} /></span>
        </button>
        <button type="button" className="check" aria-pressed={set.done} aria-label={set.done ? `Série ${number} réalisée, corriger` : `Valider la série ${number}`} onClick={set.done ? onToggle : onValidate}>
          <Check size={26} strokeWidth={3} />
        </button>
      </div>
      {open && (
        <div className="entry">
          <div className="entry-cells">
            {metrics.map((k) => {
              const step = stepOf(k, unit)
              return (
                <div key={k} className="big">
                  <label>{METRICS[k].label} {k !== 'reps' && <span style={{ fontWeight: 400 }}>{unitOf(k, unit)}</span>}
                    <MetricInput metric={k} unit={unit} className="num" value={set.actual[k]} placeholder={suggestion[k]} label={`${METRICS[k].label} réalisée, série ${number}`} onChange={(v) => edit(k, v)} />
                  </label>
                  <div>
                    <button type="button" aria-label={`Diminuer : ${METRICS[k].label}`} onClick={() => bump(k, -step)}>−</button>
                    <button type="button" aria-label={`Augmenter : ${METRICS[k].label}`} onClick={() => bump(k, step)}>+</button>
                  </div>
                </div>
              )
            })}
          </div>
          {!set.done && <button type="button" className="btn btn-primary validate" onClick={onValidate}><Check size={22} strokeWidth={3} /> Valider la série</button>}
          {set.done && (
            <div className="row">
              <button type="button" className="btn grow" onClick={() => patch('setLogs', set.id, { done: false, doneAt: null })}>Annuler la validation</button>
              <button type="button" className="btn grow" onClick={onToggle}>Fermer</button>
            </div>
          )}
          {set.extra && <button type="button" className="btn btn-quiet btn-danger" onClick={() => remove('setLogs', [set.id])}><Trash2 size={18} /> Retirer cette série</button>}
        </div>
      )}
    </div>
  )
}

/** Rappel de la dernière performance sur le même exercice. */
function LastTime({ log, exerciseId, unit }: { log: SessionLog; exerciseId: string; unit: Exercise['distanceUnit'] }) {
  const last = useLiveQuery(async () => {
    const sets = alive(await db.setLogs.where('exerciseId').equals(exerciseId).toArray()).filter((s) => s.done && s.sessionLogId !== log.id && (s.doneAt ?? 0) < log.startedAt)
    const latest = sets.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0]
    if (!latest) return null
    return { date: latest.date, sets: sets.filter((s) => s.sessionLogId === latest.sessionLogId).sort((a, b) => a.index - b.index) }
  }, [exerciseId, log.id])
  if (!last) return null
  return <p className="muted small num">Dernière fois, {fmtShort(last.date)} : {last.sets.map((s) => formatValues(s.actual, unit)).join(', ')}</p>
}