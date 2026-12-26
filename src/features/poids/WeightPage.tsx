import { Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { NoData, TrendChart } from '../../analyses/charts'
import { db } from '../../db/db'
import { alive, patch, remove, saveWeighIn } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { addDays, capitalize, fmtFull, fmtShort, isoDate } from '../../domain/dates'
import type { WeighIn } from '../../domain/types'
import { byDate, formatGap, formatWeight, goalProgress, validWeight, WEIGHT_MAX, WEIGHT_MIN } from '../../domain/weight'
import { confirmAsk, MetricInput, Page, Segmented, Sheet } from '../../ui'
import { useSettings } from '../../ui/data'
import { AnalyseNav } from '../historique/HistoryPage'

type Period = '42' | '90' | '365' | 'all'
const SHORT_LIST = 8

/** Analyse > Poids : une pesée par jour, un objectif, et la courbe entre les deux. */
export default function WeightPage() {
  const goal = useSettings().weightGoal ?? undefined
  const rows = useLiveQuery(async () => byDate(alive(await db.weighIns.toArray())), [])
  const [editGoal, setEditGoal] = useState(false)
  if (!rows) return null
  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      <WeighForm rows={rows} />
      <section className="card">
        <h2>Objectif</h2>
        <GoalFigures rows={rows} goal={goal} />
        <button type="button" className="btn" onClick={() => setEditGoal(true)}>{goal === undefined ? 'Fixer un objectif' : 'Modifier l’objectif'}</button>
      </section>
      <WeightChart rows={rows} goal={goal} />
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
          <MetricInput metric="load" unit="m" label="Poids en kilos" value={weight} placeholder={(existing ?? rows.at(-1))?.weight} onChange={(v) => { setWeight(v); setSaved('') }} />
        </label>
        <label className="field"><span>Date</span>
          <input className="input" type="date" max={today} value={date} onChange={(e) => e.target.value && e.target.value <= isoDate() && setDate(e.target.value)} />
        </label>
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
      {goal !== undefined && <div className="figure"><b className="num">{formatWeight(goal)}</b><span>Objectif</span></div>}
      {progress && <div className="figure"><b className="num">{progress.reached ? 'Atteint' : formatGap(progress.left)}</b><span>{progress.reached ? 'Bravo' : 'Reste à faire'}</span></div>}
    </div>
  )
}

function WeightChart({ rows, goal }: { rows: WeighIn[]; goal: number | undefined }) {
  const [period, setPeriod] = useState<Period>('90')
  const from = period === 'all' ? '' : addDays(isoDate(), -Number(period))
  const shown = rows.filter((r) => r.date >= from)
  const first = shown[0]
  const last = shown.at(-1)
  return (
    <section className="card">
      <h2>Évolution</h2>
      <Segmented label="Période" value={period} onChange={setPeriod}
        options={[{ value: '42', label: '6 sem.' }, { value: '90', label: '3 mois' }, { value: '365', label: '1 an' }, { value: 'all', label: 'Tout' }]} />
      {!first || !last ? <NoData>{rows.length ? 'Aucune pesée sur cette période.' : 'Ta courbe commencera avec ta première pesée.'}</NoData> : (
        <>
          <p className="muted small">
            {shown.length > 1 ? `Depuis le ${fmtShort(first.date)} : ${formatGap(last.weight - first.weight)}.` : 'Une seule pesée sur cette période.'}
            {goal !== undefined && ` En pointillés : l’objectif, ${formatWeight(goal)}.`}
          </p>
          <TrendChart caption="Poids" points={shown.map((r) => ({ date: r.date, value: r.weight }))} format={formatWeight} goal={goal} />
        </>
      )}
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
    <Sheet title="Objectif de poids" onClose={onClose}>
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
