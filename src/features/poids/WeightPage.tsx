import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { NoData, TrendChart } from '../../analyses/charts'
import { db } from '../../db/db'
import { alive, patch, remove, saveWeighIn, saveWeightRange } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { addDays, capitalize, fmtFull, fmtShort, isoDate } from '../../domain/dates'
import type { WeighIn, WeightRange } from '../../domain/types'
import { byDate, endOf, formatGap, formatRange, formatWeight, goalProgress, rangeStatus, shiftStart, spanLabel, startOf, validRange, validWeight, WEIGHT_MAX, WEIGHT_MIN, type Scope } from '../../domain/weight'
import { confirmAsk, MetricInput, Page, Segmented, Sheet } from '../../ui'
import { useSettings } from '../../ui/data'
import { AnalyseNav } from '../historique/HistoryPage'

type Period = '42' | '90' | '365' | 'all'
const SHORT_LIST = 8

/** Analyse > Poids : une pesée par jour, la courbe avec l'objectif final, puis les fourchettes par semaine et par mois. */
export default function WeightPage() {
  const goal = useSettings().weightGoal ?? undefined
  const rows = useLiveQuery(async () => byDate(alive(await db.weighIns.toArray())), [])
  const ranges = useLiveQuery(async () => alive(await db.weightRanges.toArray()).sort((a, b) => a.start.localeCompare(b.start) || a.scope.localeCompare(b.scope)), [])
  const [editGoal, setEditGoal] = useState(false)
  if (!rows || !ranges) return null
  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      <WeighForm rows={rows} />
      <WeightChart rows={rows} ranges={ranges} goal={goal} onEditGoal={() => setEditGoal(true)} />
      <RangesCard rows={rows} ranges={ranges} />
      {rows.length > 0 && <WeighList rows={rows} />}
      {editGoal && <GoalSheet goal={goal} onClose={() => setEditGoal(false)} />}
    </Page>
  )
}

const RangeHint = () => <p className="muted small">Le poids doit être compris entre {WEIGHT_MIN} et {WEIGHT_MAX} kg.</p>

function WeighForm({ rows }: { rows: WeighIn[] }) {
  const today = isoDate()
  const [date, setDate] = useState(today)
  const [weight, setWeight] = useState<number>()
  const [saved, setSaved] = useState('')
  const existing = rows.find((r) => r.date === date)
  const last = existing ?? rows.at(-1)
  return (
    <section className="card">
      <h2>Nouvelle pesée</h2>
      <form className="weigh-form" onSubmit={async (e) => {
        e.preventDefault()
        if (!validWeight(weight)) return
        await saveWeighIn(date, weight)
        setSaved(`${formatWeight(weight)} enregistrés, pesée du ${fmtShort(date)}`)
        setWeight(undefined)
        setDate(isoDate())
      }}>
        <label className="field"><span>Poids (kg)</span>
          <MetricInput metric="load" unit="m" label="Poids en kilos" value={weight} hint="" onChange={(v) => { setWeight(v); setSaved('') }} />
        </label>
        <label className="field"><span>Date</span>
          <input className="input" type="date" max={today} value={date} onChange={(e) => e.target.value && e.target.value <= isoDate() && setDate(e.target.value)} />
        </label>
        {last && !saved && <p className="muted small">{existing ? 'Pesée de ce jour' : 'Dernière pesée'} : {formatWeight(last.weight)}{!existing && `, le ${fmtShort(last.date)}`}</p>}
        {weight !== undefined && !validWeight(weight) && <RangeHint />}
        <button type="submit" className="btn btn-primary" disabled={!validWeight(weight)}>{existing ? 'Remplacer la pesée de ce jour' : 'Enregistrer la pesée'}</button>
        {saved && <p className="muted small" role="status">{saved}</p>}
      </form>
    </section>
  )
}

function GoalFigures({ rows, goal }: { rows: WeighIn[]; goal: number | undefined }) {
  const last = rows.at(-1)
  const progress = goal === undefined ? null : goalProgress(rows, goal)
  if (goal === undefined && !last) return <p className="muted">Fixe un poids à atteindre : il s’affichera sur la courbe.</p>
  return (
    <div className="figures">
      {last && <div className="figure"><b className="num">{formatWeight(last.weight)}</b><span>Le {fmtShort(last.date)}</span></div>}
      {goal !== undefined && <div className="figure"><b className="num">{formatWeight(goal)}</b><span>Objectif final</span></div>}
      {progress && <div className="figure"><b className="num">{progress.reached ? 'Atteint' : formatGap(progress.left)}</b><span>{progress.reached ? 'Bravo' : 'Reste à faire'}</span></div>}
    </div>
  )
}

function WeightChart({ rows, ranges, goal, onEditGoal }: { rows: WeighIn[]; ranges: WeightRange[]; goal: number | undefined; onEditGoal: () => void }) {
  const [period, setPeriod] = useState<Period>('90')
  const from = period === 'all' ? '' : addDays(isoDate(), -Number(period))
  const shown = rows.filter((r) => r.date >= from)
  const first = shown[0]
  const last = shown.at(-1)
  // Jusqu'à la période en cours : les fourchettes suivantes écraseraient la courbe.
  const today = isoDate()
  const bands = !first ? [] : ranges.filter((r) => r.start <= today && endOf(r) >= first.date).sort((a, b) => a.scope.localeCompare(b.scope))
    .map((r) => ({ from: r.start, to: endOf(r), min: r.min, max: r.max, strong: r.scope === 'week' }))
  const zones = [bands.some((b) => b.strong) && 'semaines en gris foncé', bands.some((b) => !b.strong) && 'mois en gris clair'].filter(Boolean).join(', ')
  return (
    <section className="card">
      <h2>Évolution</h2>
      <GoalFigures rows={rows} goal={goal} />
      <Segmented label="Période" value={period} onChange={setPeriod}
        options={[{ value: '42', label: '6 sem.' }, { value: '90', label: '3 mois' }, { value: '365', label: '1 an' }, { value: 'all', label: 'Tout' }]} />
      {!first || !last ? <NoData>{rows.length ? 'Aucune pesée sur cette période.' : 'Ta courbe commencera avec ta première pesée.'}</NoData> : (
        <>
          <p className="muted small">
            {shown.length > 1 ? `Depuis le ${fmtShort(first.date)} : ${formatGap(last.weight - first.weight)}.` : 'Une seule pesée sur cette période.'}
            {goal !== undefined && ` En pointillés : l’objectif final, ${formatWeight(goal)}.`}
            {zones && ` Fourchettes : ${zones}.`}
          </p>
          <TrendChart caption="Poids" points={shown.map((r) => ({ date: r.date, value: r.weight }))} format={formatWeight} goal={goal} bands={bands} />
        </>
      )}
      <button type="button" className="btn" onClick={onEditGoal}>{goal === undefined ? 'Fixer un objectif final' : 'Modifier l’objectif final'}</button>
    </section>
  )
}

function WeighList({ rows }: { rows: WeighIn[] }) {
  const [all, setAll] = useState(false)
  const recent = rows.toReversed()
  const del = async (r: WeighIn) => {
    if (await confirmAsk({ title: 'Supprimer cette pesée ?', text: `Le ${fmtShort(r.date)} : ${formatWeight(r.weight)}.`, confirm: 'Supprimer la pesée', danger: true })) await remove('weighIns', [r.id])
  }
  return (
    <>
      <h2 className="section-title">Pesées</h2>
      <div className="list">
        {(all ? recent : recent.slice(0, SHORT_LIST)).map((r) => (
          <div key={r.id} className="item">
            <span className="grow">{capitalize(fmtFull(r.date))}</span>
            <b className="num">{formatWeight(r.weight)}</b>
            <button type="button" className="icon-btn muted" aria-label={`Supprimer la pesée du ${fmtShort(r.date)}`} onClick={() => void del(r)}><Trash2 size={18} /></button>
          </div>
        ))}
      </div>
      {!all && rows.length > SHORT_LIST && <button type="button" className="btn" onClick={() => setAll(true)}>Voir les {rows.length} pesées</button>}
    </>
  )
}

function GoalSheet({ goal, onClose }: { goal: number | undefined; onClose: () => void }) {
  const [value, setValue] = useState(goal)
  const save = async (weightGoal: number | null) => {
    await patch('settings', SETTINGS_ID, { weightGoal })
    onClose()
  }
  return (
    <Sheet title="Objectif final" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (validWeight(value)) void save(value) }}>
        <label className="field"><span>Poids à atteindre (kg)</span>
          <MetricInput metric="load" unit="m" label="Objectif en kilos" value={value} onChange={setValue} />
        </label>
        {value !== undefined && !validWeight(value) && <RangeHint />}
        <button type="submit" className="btn btn-primary" disabled={!validWeight(value)}>Enregistrer l’objectif</button>
        {goal !== undefined && <button type="button" className="btn btn-quiet" onClick={() => void save(null)}>Retirer l’objectif</button>}
      </form>
    </Sheet>
  )
}

const SCOPES: { value: Scope; label: string }[] = [{ value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }]

/** Fourchettes en cours et à venir ; les passées restent consultables. */
function RangesCard({ rows, ranges }: { rows: WeighIn[]; ranges: WeightRange[] }) {
  const today = isoDate()
  const [edit, setEdit] = useState<{ scope: Scope; start: string } | null>(null)
  const [past, setPast] = useState(false)
  const [future, setFuture] = useState(false)
  const old = ranges.filter((r) => endOf(r) < today)
  const status = (r: WeightRange) => {
    if (r.start > today) return 'À venir'
    const s = rangeStatus(rows, r)
    if (!s) return endOf(r) < today ? 'Aucune pesée' : 'Pas encore de pesée'
    return s.gap === 0 ? 'Dans la fourchette' : `${formatWeight(Math.abs(s.gap))} ${s.gap > 0 ? 'au-dessus' : 'en dessous'}`
  }
  const list = (items: WeightRange[]) => (
    <div className="list range-list">
      {items.map((r) => (
        <button key={r.id} type="button" className="item" onClick={() => setEdit(r)}>
          <span className="grow">
            <span style={{ display: 'block', fontWeight: 600 }}>{r.start === startOf(r.scope, today) ? (r.scope === 'week' ? 'Cette semaine' : 'Ce mois-ci') : spanLabel(r)}</span>
            <span className="muted small">{status(r)}</span>
          </span>
          <b className="num">{formatRange(r)}</b>
          <ChevronRight size={20} className="muted" />
        </button>
      ))}
    </div>
  )
  const now = ranges.filter((r) => r.start <= today && endOf(r) >= today)
  const next = ranges.filter((r) => r.start > today)
  return (
    <section className="card">
      <h2>Fourchettes</h2>
      {now.length ? list(now) : <p className="muted">{next.length ? 'Aucune fourchette pour aujourd’hui.' : 'Fixe un minimum et un maximum pour une semaine ou un mois.'}</p>}
      {future && list(next)}
      {next.length > 0 && <button type="button" className="btn btn-quiet" aria-expanded={future} onClick={() => setFuture(!future)}>{future ? 'Masquer les fourchettes à venir' : `Voir les fourchettes à venir (${next.length})`}</button>}
      <button type="button" className="btn" onClick={() => setEdit({ scope: 'week', start: startOf('week', today) })}><Plus size={20} /> Ajouter une fourchette</button>
      {past && list(old.toReversed())}
      {old.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => setPast(!past)}>{past ? 'Masquer les fourchettes passées' : `Voir les fourchettes passées (${old.length})`}</button>}
      {edit && <RangeSheet ranges={ranges} initial={edit} onClose={() => setEdit(null)} />}
    </section>
  )
}

function RangeSheet({ ranges, initial, onClose }: { ranges: WeightRange[]; initial: { scope: Scope; start: string }; onClose: () => void }) {
  const [span, setSpan] = useState({ scope: initial.scope, start: initial.start })
  const find = (s: typeof span) => ranges.find((r) => r.scope === s.scope && r.start === s.start)
  const existing = find(span)
  const [min, setMin] = useState(existing?.min)
  const [max, setMax] = useState(existing?.max)
  const [saved, setSaved] = useState('')
  /** Change de période : ses bornes déjà fixées, sinon celles à l'écran restent comme point de départ. */
  const go = (next: typeof span) => {
    const found = find(next)
    setSpan(next)
    if (found) { setMin(found.min); setMax(found.max) }
  }
  const save = async (then: 'close' | 'next') => {
    if (min === undefined || max === undefined || !validRange(min, max)) return
    await saveWeightRange({ ...span, min, max })
    if (then === 'close') return onClose()
    setSaved(`${spanLabel(span)} : ${formatRange({ min, max })}, enregistré.`)
    go({ ...span, start: shiftStart(span, 1) })
  }
  const ok = validRange(min, max)
  return (
    <Sheet title="Fourchette de poids" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save('close') }}>
        <Segmented label="Durée" value={span.scope} options={SCOPES} onChange={(scope) => { setSaved(''); go({ scope, start: startOf(scope, isoDate()) }) }} />
        <div className="row range-span">
          <button type="button" className="icon-btn" aria-label="Période précédente" onClick={() => go({ ...span, start: shiftStart(span, -1) })}><ChevronLeft size={24} /></button>
          <b className="grow" aria-live="polite">{spanLabel(span)}</b>
          <button type="button" className="icon-btn" aria-label="Période suivante" onClick={() => go({ ...span, start: shiftStart(span, 1) })}><ChevronRight size={24} /></button>
        </div>
        <div className="weigh-form">
          <label className="field"><span>Minimum (kg)</span><MetricInput metric="load" unit="m" label="Minimum en kilos" value={min} onChange={setMin} /></label>
          <label className="field"><span>Maximum (kg)</span><MetricInput metric="load" unit="m" label="Maximum en kilos" value={max} onChange={setMax} /></label>
        </div>
        {min !== undefined && max !== undefined && !ok && (validWeight(min) && validWeight(max) ? <p className="muted small">Le minimum doit être plus petit que le maximum.</p> : <RangeHint />)}
        <button type="submit" className="btn btn-primary" disabled={!ok}>Enregistrer</button>
        <button type="button" className="btn" disabled={!ok} onClick={() => void save('next')}>{span.scope === 'week' ? 'Enregistrer, puis semaine suivante' : 'Enregistrer, puis mois suivant'}</button>
        {existing && <button type="button" className="btn btn-quiet" onClick={() => { void remove('weightRanges', [existing.id]); onClose() }}>Retirer cette fourchette</button>}
        {saved && <p className="muted small" role="status">{saved}</p>}
      </form>
    </Sheet>
  )
}
