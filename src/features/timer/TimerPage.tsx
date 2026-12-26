import { Check, ChevronRight, Copy, Flag, Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { alive, create, patch, remove, uid } from '../../db/repo'
import { buildPhases, clock, totalSeconds } from '../../domain/timer'
import type { IntervalTimer, SyncBase } from '../../domain/types'
import { confirmAsk, MetricInput, Page, Sheet, Stepper, SubNav } from '../../ui'
import { useLibrary } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ExercisePicker } from '../exercices/ExerciseList'
import { screenWarning, startKeepingScreenOn, unlockAudio, useLockState, useWakeLock } from '../seance/rest'
import { primeTrack } from './track'
import { lapWatch, pauseWatch, resetWatch, run, startRun, startWatch, useNow, watch, watchElapsed } from './store'

export const TimerNav = () => <SubNav label="Type de timer" links={[{ to: '/timer', label: 'Rounds' }, { to: '/timer/chrono', label: 'Chronomètre' }]} />

const short = (s: number) => (s < 60 ? `${s}\u00a0s` : s % 60 ? clock(s).replace(/^0/, '') : `${s / 60}\u00a0min`)

/** Résumé lisible : « 8 rounds · Effort 20 s / repos 10 s ». */
export function summary(t: IntervalTimer): string {
  const steps = t.steps.map((s) => `${s.name} ${s.manual ? '(à valider)' : short(s.seconds)}`).join(' + ')
  return [
    t.rounds > 1 ? `${t.rounds} rounds` : '',
    t.cycles > 1 ? `${t.cycles} cycles` : '',
    `${steps}${t.rest ? ` / repos ${short(t.rest)}` : ''}`,
  ].filter(Boolean).join(' · ')
}

type Editing = { timer?: IntervalTimer; asModel?: boolean; from?: IntervalTimer }

export function TimerPage() {
  const nav = useNavigate()
  const timers = useLiveQuery(async () => alive(await db.timers.toArray()), [])
  const running = run.use()
  const [editing, setEditing] = useState<Editing | null>(null)
  if (!timers) return null
  const byName = (a: IntervalTimer, b: IntervalTimer) => a.name.localeCompare(b.name, 'fr')
  const mine = timers.filter((t) => !t.builtin && !t.model).sort(byName)
  const models = timers.filter((t) => !t.builtin && t.model).sort(byName)
  const launch = (t: IntervalTimer) => { startKeepingScreenOn(); unlockAudio(); primeTrack(); startRun(t); nav('/timer/run') }
  const row = (t: IntervalTimer) => (
    <div key={t.id} className="split">
      <button type="button" className="item" onClick={() => setEditing({ timer: t })}>
        <span className="grow">
          <span style={{ display: 'block', fontWeight: 600 }}>{t.name} <span className="muted num small">{clock(totalSeconds(buildPhases(t)))}</span></span>
          <span className="muted small">{summary(t)}</span>
        </span>
      </button>
      <button type="button" className="icon-btn play-btn" aria-label={`Lancer ${t.name}`} onClick={() => launch(t)}><Play size={20} /></button>
    </div>
  )
  return (
    <Page title="Timer" back="/">
      <TimerNav />
      {running && <Link to="/timer/run" className="banner"><Play size={18} /><span className="grow">« {running.name} » est en cours</span><b>Reprendre</b></Link>}
      <div className="section-head">
        <h2>Mes timers</h2>
        <button type="button" className="btn" onClick={() => setEditing({})}><Plus size={18} /> Timer</button>
      </div>
      {mine.length ? <div className="list">{mine.map(row)}</div> : <p className="muted">Crée un timer avec tes temps d’effort, de repos, tes rounds et tes cycles{models.length ? ', ou pars d’un de tes modèles' : ''}.</p>}
      <div className="section-head">
        <h2>Mes modèles</h2>
        <button type="button" className="btn" onClick={() => setEditing({ asModel: true })}><Plus size={18} /> Modèle</button>
      </div>
      {models.length ? <div className="list">{models.map(row)}</div> : <p className="muted">Un modèle sert de point de départ : ouvre-le et choisis « Nouveau timer à partir de ce modèle ».</p>}
      {editing && <TimerEditor {...editing} key={editing.timer?.id ?? (editing.from ? `from-${editing.from.id}` : editing.asModel ? 'new-model' : 'new')}
        onClose={() => setEditing(null)} onLaunch={launch} onFromModel={(m) => setEditing({ from: m })} />}
    </Page>
  )
}

type Draft = Omit<IntervalTimer, keyof SyncBase | 'builtin' | 'model'>
const blank = (): Draft => ({ name: '', prepare: 10, steps: [{ id: uid(), name: 'Effort', seconds: 30 }], rest: 15, rounds: 4, roundRest: 0, cycles: 1, cycleRest: 0, cooldown: 0 })
const draftOf = (t: IntervalTimer, name = t.name): Draft => {
  const { prepare, steps, rest, rounds, roundRest, cycles, cycleRest, cooldown } = t
  return { name, prepare, steps: steps.map((s) => ({ ...s, id: uid() })), rest, rounds, roundRest, cycles, cycleRest, cooldown }
}

function TimeRow({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (s: number) => void }) {
  return (
    <label className="time-row">
      <span className="grow"><span style={{ display: 'block', fontWeight: 600 }}>{label}</span>{hint && <span className="muted small">{hint}</span>}</span>
      <MetricInput metric="duration" unit="m" label={label} value={value || undefined} onChange={(v) => onChange(Math.max(0, Math.round(v ?? 0)))} className="input num time-input" />
    </label>
  )
}

/**
 * Créer ou modifier un timer ou un modèle. `from` : nouveau timer prérempli avec un modèle.
 * Un ancien modèle livré avec Sunrise (builtin) ne se modifie pas : il est enregistré comme copie.
 */
function TimerEditor({ timer, asModel, from, onClose, onLaunch, onFromModel }: Editing & {
  onClose: () => void; onLaunch: (t: IntervalTimer) => void; onFromModel: (m: IntervalTimer) => void
}) {
  const builtin = !!timer?.builtin
  const isModel = timer ? !!timer.model : !!asModel
  const [d, setD] = useState<Draft>(() => (timer ? draftOf(timer, builtin ? `${timer.name} (copie)` : timer.name) : from ? draftOf(from) : blank()))
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [picking, setPicking] = useState<number | null>(null)
  const library = useLibrary()
  const set = (c: Partial<Draft>) => setD((x) => ({ ...x, ...c }))
  const setStep = (i: number, c: Partial<Draft['steps'][number]>) => set({ steps: d.steps.map((s, j) => (j === i ? { ...s, ...c } : s)) })
  const total = totalSeconds(buildPhases(d))
  const what = isModel ? 'modèle' : 'timer'

  const valid = () => {
    if (!d.name.trim()) return (setError(`Donne un nom au ${what}.`), false)
    if (!d.steps.some((s) => s.seconds > 0 || s.manual)) return (setError('Il faut au moins une étape d’effort, avec une durée ou à valider.'), false)
    if (d.steps.some((s) => !s.name.trim())) return (setError('Choisis un exercice pour chaque étape, ou retire celles qui sont vides.'), false)
    setError('')
    return true
  }
  const save = async (): Promise<IntervalTimer | null> => {
    if (!valid()) return null
    const clean = { ...d, name: d.name.trim() }
    if (timer && !builtin) {
      await patch('timers', timer.id, clean)
      return { ...timer, ...clean }
    }
    return create('timers', { ...clean, ...(isModel ? { model: 1 as const } : {}) })
  }
  const saveAsModel = async () => {
    if (!valid()) return
    await create('timers', { ...d, name: d.name.trim(), steps: d.steps.map((s) => ({ ...s, id: uid() })), model: 1 })
    setNote(`Modèle « ${d.name.trim()} » ajouté à Mes modèles.`)
  }

  const title = builtin ? 'Modèle de timer' : timer ? `Modifier le ${what}` : isModel ? 'Nouveau modèle' : 'Nouveau timer'
  return (
    <Sheet title={title} onClose={onClose} tall>
      {builtin && <p className="muted small">Cet ancien modèle ne se modifie pas : tes changements seront enregistrés comme un nouveau timer.</p>}
      {isModel && timer && <button type="button" className="btn btn-primary" onClick={() => onFromModel(timer)}><Copy size={18} /> Nouveau timer à partir de ce modèle</button>}
      <label className="field"><span>Nom</span><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={isModel ? 'Ex. Tabata' : 'Ex. Circuit cardio'} /></label>
      <div className="card flat">
        <TimeRow label="Préparer" hint="Compte à rebours avant de commencer" value={d.prepare} onChange={(prepare) => set({ prepare })} />
      </div>
      <div className="card flat">
        <span className="legend">Exercices d’un round</span>
        <p className="muted small">La coche remplace la durée par « Fait ? » : le timer attend ta validation avant le repos. Chaque repos se modifie ou se supprime.</p>
        {d.rest > 0 ? (
          <div className="row">
            <TimeRow label="Repos par défaut" hint="Après chaque exercice qui n’a pas son propre repos, et entre deux rounds" value={d.rest} onChange={(rest) => set({ rest })} />
            <button type="button" className="icon-btn" aria-label="Retirer le repos par défaut" onClick={() => set({ rest: 0 })}><Trash2 size={18} /></button>
          </div>
        ) : (
          <div className="row">
            <span className="grow"><b>Pas de repos par défaut</b><span className="muted small" style={{ display: 'block' }}>Seuls les repos ajoutés sous un exercice comptent.</span></span>
            <button type="button" className="btn btn-quiet" onClick={() => set({ rest: 15 })}><Plus size={16} /> Repos par défaut</button>
          </div>
        )}
        {d.steps.map((s, i) => {
          const last = i === d.steps.length - 1
          const rest = s.rest ?? d.rest
          return (
            <div key={s.id} className="step">
              <button type="button" className="input step-pick" onClick={() => setPicking(i)} aria-label={`Exercice ${i + 1} : ${s.name || 'à choisir'}. Changer d’exercice`}>
                {s.exerciseId && library?.byId.get(s.exerciseId) ? <ExerciseIcon exercise={library.byId.get(s.exerciseId)!} color={library.colorOf(library.byId.get(s.exerciseId)!)} /> : null}
                <span className="grow cut">{s.name || <span className="muted">Choisir un exercice</span>}</span>
                <ChevronRight size={18} className="muted" />
              </button>
              <div className="row step-line">
                <span className="grow muted small">Durée</span>
                {s.manual
                  ? <span className="input num time-input manual-tag">Fait ?</span>
                  : <MetricInput metric="duration" unit="m" label={`Durée de l’exercice ${i + 1}`} value={s.seconds || undefined} onChange={(v) => setStep(i, { seconds: Math.max(0, Math.round(v ?? 0)) })} className="input num time-input" />}
                <button type="button" className="icon-btn check-toggle" aria-pressed={!!s.manual} aria-label={`Exercice ${i + 1} à valider par « Fait » au lieu d’une durée`} onClick={() => setStep(i, { manual: !s.manual })}><Check size={20} /></button>
                <button type="button" className="icon-btn" aria-label={`Retirer l’exercice ${i + 1}`} disabled={d.steps.length === 1} onClick={() => set({ steps: d.steps.filter((_, j) => j !== i) })}><X size={20} /></button>
              </div>
              {!last && (rest > 0 ? (
                <div className="row step-rest">
                  <span className="grow">Repos{s.rest === undefined && <span className="muted small"> (par défaut)</span>}</span>
                  <MetricInput metric="duration" unit="m" label={`Repos après l’exercice ${i + 1}`} value={rest} onChange={(v) => setStep(i, { rest: Math.max(0, Math.round(v ?? 0)) })} className="input num time-input" />
                  <button type="button" className="icon-btn" aria-label={`Supprimer le repos après l’exercice ${i + 1}`} onClick={() => setStep(i, { rest: 0 })}><Trash2 size={18} /></button>
                </div>
              ) : (
                <button type="button" className="btn btn-quiet step-add-rest" onClick={() => setStep(i, { rest: d.rest || 15 })}><Plus size={16} /> Ajouter un repos</button>
              ))}
            </div>
          )
        })}
        <button type="button" className="btn" onClick={() => { set({ steps: [...d.steps, { id: uid(), name: '', seconds: 30 }] }); setPicking(d.steps.length) }}><Plus size={18} /> Ajouter un exercice</button>
      </div>
      <div className="card flat">
        <div className="time-row"><span className="grow"><b>Rounds</b><span className="muted small" style={{ display: 'block' }}>Un round = tous les exercices ci-dessus</span></span><Stepper label="Rounds" value={d.rounds} max={99} onChange={(rounds) => set({ rounds })} /></div>
        <TimeRow label="Repos entre rounds" hint="Laisser vide pour reprendre le repos" value={d.roundRest} onChange={(roundRest) => set({ roundRest })} />
        <div className="time-row"><span className="grow"><b>Cycles</b><span className="muted small" style={{ display: 'block' }}>{`Un cycle = ${d.rounds} round${d.rounds > 1 ? 's' : ''}`}</span></span><Stepper label="Cycles" value={d.cycles} max={20} onChange={(cycles) => set({ cycles })} /></div>
        <TimeRow label="Repos entre cycles" value={d.cycleRest} onChange={(cycleRest) => set({ cycleRest })} />
        <TimeRow label="Récupération" hint="Après le dernier effort" value={d.cooldown} onChange={(cooldown) => set({ cooldown })} />
      </div>
      <p className="muted">Durée totale : <b className="num">{clock(total)}</b></p>
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      <div className="stack">
        {!isModel && <button type="button" className="btn btn-primary" onClick={async () => { const t = await save(); if (t) onLaunch(t) }}><Play size={18} /> Enregistrer et lancer</button>}
        <button type="button" className={isModel && !timer ? 'btn btn-primary' : 'btn'} onClick={async () => { if (await save()) onClose() }}>{builtin ? <><Copy size={18} /> Enregistrer comme nouveau timer</> : isModel && !timer ? 'Enregistrer le modèle' : 'Enregistrer'}</button>
        {!isModel && <button type="button" className="btn btn-quiet" onClick={() => void saveAsModel()}><Copy size={18} /> Enregistrer aussi comme modèle</button>}
        {timer && !builtin && (
          <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
            if (!(await confirmAsk({ title: `Supprimer ce ${what} ?`, text: `« ${timer.name} » ne sera plus proposé.`, confirm: `Supprimer le ${what}`, danger: true }))) return
            await remove('timers', [timer.id])
            onClose()
          }}><Trash2 size={18} /> Supprimer</button>
        )}
      </div>
      {picking !== null && library && (
        <ExercisePicker library={library} onClose={() => setPicking(null)}
          onPick={(e) => { setStep(picking, { exerciseId: e.id, name: e.name }); setPicking(null) }} />
      )}
    </Sheet>
  )
}

/* ---------- Chronomètre ---------- */

const fine = (s: number) => `${clock(Math.floor(s))}.${Math.floor((s % 1) * 10)}`

export function StopwatchPage() {
  const w = watch.use()
  const now = useNow(!!w && !w.pausedAt, 100)
  const elapsed = w ? watchElapsed(w, now) : 0
  const runningNow = !!w && !w.pausedAt
  const laps = w?.laps ?? []
  useWakeLock(runningNow)
  const lockState = useLockState()
  const warning = runningNow ? screenWarning(lockState) : null
  return (
    <Page title="Timer" back="/" className="watch-page">
      <TimerNav />
      {warning && <p className="banner">{warning}</p>}
      <div className="watch">
        <strong className="num" aria-live="off">{fine(elapsed)}</strong>
        {laps.length > 0 && <span className="muted num">Tour {laps.length + 1} : {fine(elapsed - (laps.at(-1) ?? 0))}</span>}
      </div>
      <div className="watch-actions">
        {runningNow
          ? <button type="button" className="btn" onClick={lapWatch}><Flag size={18} /> Tour</button>
          : <button type="button" className="btn" disabled={!w} onClick={resetWatch}><RotateCcw size={18} /> Remettre à zéro</button>}
        {runningNow
          ? <button type="button" className="btn btn-primary" onClick={pauseWatch}><Pause size={18} /> Pause</button>
          : <button type="button" className="btn btn-primary" onClick={() => { startKeepingScreenOn(); startWatch() }}><Play size={18} /> {w ? 'Reprendre' : 'Démarrer'}</button>}
      </div>
      {laps.length > 0 && (
        <table>
          <thead><tr><th>Tour</th><th>Temps du tour</th><th>Total</th></tr></thead>
          <tbody>{[...laps].map((t, i) => ({ i, t, split: t - (laps[i - 1] ?? 0) })).reverse().map(({ i, t, split }) => (
            <tr key={i}><td>{i + 1}</td><td className="num">{fine(split)}</td><td className="num">{fine(t)}</td></tr>
          ))}</tbody>
        </table>
      )}
    </Page>
  )
}
