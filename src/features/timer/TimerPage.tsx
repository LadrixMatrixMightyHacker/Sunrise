import { Check, Copy, Flag, Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { alive, create, patch, remove, uid } from '../../db/repo'
import { buildPhases, clock, totalSeconds } from '../../domain/timer'
import type { IntervalTimer, SyncBase } from '../../domain/types'
import { confirmAsk, MetricInput, Page, Sheet, Stepper, SubNav } from '../../ui'
import { unlockAudio } from '../seance/rest'
import { lapWatch, pauseWatch, resetWatch, run, startRun, startWatch, useNow, watch, watchElapsed } from './store'

export const TimerNav = () => <SubNav label="Type de timer" links={[{ to: '/timer', label: 'Fractionné' }, { to: '/timer/chrono', label: 'Chronomètre' }]} />

const short = (s: number) => (s < 60 ? `${s} s` : s % 60 ? clock(s).replace(/^0/, '') : `${s / 60} min`)

/** Résumé lisible : « 8 rounds · Effort 20 s / repos 10 s ». */
export function summary(t: IntervalTimer): string {
  const steps = t.steps.map((s) => `${s.name} ${s.manual ? '(à valider)' : short(s.seconds)}`).join(' + ')
  return [
    t.rounds > 1 ? `${t.rounds} rounds` : '',
    t.cycles > 1 ? `${t.cycles} cycles` : '',
    `${steps}${t.rest ? ` / repos ${short(t.rest)}` : ''}`,
  ].filter(Boolean).join(' · ')
}

export function TimerPage() {
  const nav = useNavigate()
  const timers = useLiveQuery(async () => alive(await db.timers.toArray()), [])
  const running = run.use()
  const [editing, setEditing] = useState<IntervalTimer | 'new' | null>(null)
  if (!timers) return null
  const mine = timers.filter((t) => !t.builtin).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const models = timers.filter((t) => t.builtin)
  const launch = (t: IntervalTimer) => { unlockAudio(); startRun(t); nav('/timer/run') }
  const row = (t: IntervalTimer) => (
    <div key={t.id} className="split">
      <button type="button" className="item" onClick={() => setEditing(t)}>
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
      {running && <Link to="/timer/run" className="banner"><Play size={18} /><span className="grow">« {running.name} » est en cours.</span><b>Reprendre</b></Link>}
      <div className="section-head">
        <h2>Mes timers</h2>
        <button type="button" className="btn" onClick={() => setEditing('new')}><Plus size={18} /> Timer</button>
      </div>
      {mine.length ? <div className="list">{mine.map(row)}</div> : <p className="muted">Crée un timer avec tes temps d’effort, de repos, tes rounds et tes cycles, ou pars d’un modèle.</p>}
      <h2 className="section-title">Modèles</h2>
      <div className="list">{models.map(row)}</div>
      {editing && <TimerEditor timer={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onLaunch={launch} />}
    </Page>
  )
}

type Draft = Omit<IntervalTimer, keyof SyncBase | 'builtin'>
const blank = (): Draft => ({ name: '', prepare: 10, steps: [{ id: uid(), name: 'Effort', seconds: 30 }], rest: 15, rounds: 4, roundRest: 0, cycles: 1, cycleRest: 0, cooldown: 0 })

function TimeRow({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (s: number) => void }) {
  return (
    <label className="time-row">
      <span className="grow"><span style={{ display: 'block', fontWeight: 600 }}>{label}</span>{hint && <span className="muted small">{hint}</span>}</span>
      <MetricInput metric="duration" unit="m" label={label} value={value || undefined} onChange={(v) => onChange(Math.max(0, Math.round(v ?? 0)))} className="input num time-input" />
    </label>
  )
}

function TimerEditor({ timer, onClose, onLaunch }: { timer?: IntervalTimer; onClose: () => void; onLaunch: (t: IntervalTimer) => void }) {
  const builtin = !!timer?.builtin
  const [d, setD] = useState<Draft>(() => {
    if (!timer) return blank()
    const { name, prepare, steps, rest, rounds, roundRest, cycles, cycleRest, cooldown } = timer
    return { name: builtin ? `${name} (copie)` : name, prepare, steps: steps.map((s) => ({ ...s })), rest, rounds, roundRest, cycles, cycleRest, cooldown }
  })
  const [error, setError] = useState('')
  const set = (c: Partial<Draft>) => setD((x) => ({ ...x, ...c }))
  const setStep = (i: number, c: Partial<Draft['steps'][number]>) => set({ steps: d.steps.map((s, j) => (j === i ? { ...s, ...c } : s)) })
  const total = totalSeconds(buildPhases(d))

  const save = async (): Promise<IntervalTimer | null> => {
    if (!d.name.trim()) return (setError('Donne un nom au timer.'), null)
    if (!d.steps.some((s) => s.seconds > 0 || s.manual)) return (setError('Il faut au moins une étape d’effort, avec une durée ou à valider.'), null)
    const clean = { ...d, name: d.name.trim() }
    if (timer && !builtin) {
      await patch('timers', timer.id, clean)
      return { ...timer, ...clean }
    }
    return create('timers', clean)
  }

  return (
    <Sheet title={builtin ? 'Modèle de timer' : timer ? 'Modifier le timer' : 'Nouveau timer'} onClose={onClose} tall>
      {builtin && <p className="muted small">Les modèles ne se modifient pas : tes changements seront enregistrés comme un nouveau timer.</p>}
      <label className="field"><span>Nom</span><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. Circuit cardio" /></label>
      <div className="card flat">
        <TimeRow label="Préparer" hint="Compte à rebours avant de commencer" value={d.prepare} onChange={(prepare) => set({ prepare })} />
      </div>
      <div className="card flat">
        <span className="legend">Exercices d’un round</span>
        <p className="muted small">La coche remplace la durée par « Fait ? » : le timer attend ta validation avant le repos.</p>
        {d.steps.map((s, i) => (
          <div key={s.id} className="row">
            <input className="input grow" aria-label={`Nom de l’exercice ${i + 1}`} value={s.name} onChange={(e) => setStep(i, { name: e.target.value })} placeholder={`Exercice ${i + 1}`} />
            {s.manual
              ? <span className="input num time-input manual-tag">Fait ?</span>
              : <MetricInput metric="duration" unit="m" label={`Durée de l’exercice ${i + 1}`} value={s.seconds || undefined} onChange={(v) => setStep(i, { seconds: Math.max(0, Math.round(v ?? 0)) })} className="input num time-input" />}
            <button type="button" className="icon-btn check-toggle" aria-pressed={!!s.manual} aria-label={`Exercice ${i + 1} à valider par « Fait » au lieu d’une durée`} onClick={() => setStep(i, { manual: !s.manual })}><Check size={20} /></button>
            <button type="button" className="icon-btn" aria-label="Retirer" disabled={d.steps.length === 1} onClick={() => set({ steps: d.steps.filter((_, j) => j !== i) })}><X size={20} /></button>
          </div>
        ))}
        <button type="button" className="btn" onClick={() => set({ steps: [...d.steps, { id: uid(), name: '', seconds: 30 }] })}><Plus size={18} /> Ajouter un exercice</button>
        <TimeRow label="Repos" hint="Entre deux exercices, et entre deux rounds par défaut" value={d.rest} onChange={(rest) => set({ rest })} />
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
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={async () => { const t = await save(); if (t) onLaunch(t) }}><Play size={18} /> Enregistrer et lancer</button>
        <button type="button" className="btn" onClick={async () => { if (await save()) onClose() }}>{builtin ? <><Copy size={18} /> Enregistrer comme nouveau timer</> : 'Enregistrer'}</button>
        {timer && !builtin && (
          <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
            if (!(await confirmAsk({ title: 'Supprimer ce timer ?', text: `« ${timer.name} » ne sera plus proposé.`, confirm: 'Supprimer le timer', danger: true }))) return
            await remove('timers', [timer.id])
            onClose()
          }}><Trash2 size={18} /> Supprimer</button>
        )}
      </div>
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
  return (
    <Page title="Timer" back="/">
      <TimerNav />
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
          : <button type="button" className="btn btn-primary" onClick={startWatch}><Play size={18} /> {w ? 'Reprendre' : 'Démarrer'}</button>}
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
