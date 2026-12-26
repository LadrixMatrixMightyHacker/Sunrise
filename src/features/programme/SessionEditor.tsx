import { BookmarkPlus, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { copySession, newItem } from '../../db/program'
import { patch, remove, uid } from '../../db/repo'
import { DAYS } from '../../domain/dates'
import { FIELD_KEYS, FIELD_LABELS, formatTime, METRICS, metricsOf, unitOf } from '../../domain/metrics'
import type { FieldKey, MetricKey, PlannedItem, Values } from '../../domain/types'
import { Chip, confirmAsk, Empty, MetricInput, Page, Segmented, Stepper } from '../../ui'
import { useLibrary, type Library } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ExercisePicker } from '../exercices/ExerciseList'
import { TextField } from './TextField'
import { kindFlags, KIND_OPTIONS, sessionKind } from '../../db/program'

const REST_PRESETS = [30, 60, 90, 120, 180, 240]

export function SessionEditor() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const library = useLibrary()
  const [picking, setPicking] = useState(false)
  const [saved, setSaved] = useState(false)
  const session = useLiveQuery(() => db.plannedSessions.get(id), [id])
  if (!session || !library) return null
  const template = !session.weekId
  const back = template ? '/programme' : `/programme/semaine/${session.weekId}`

  const setItems = (fn: (items: PlannedItem[]) => PlannedItem[]) => patch('plannedSessions', id, (row) => ({ items: fn(row.items) }))
  const setItem = (itemId: string, fn: (item: PlannedItem) => PlannedItem) => setItems((items) => items.map((it) => (it.id === itemId ? fn(it) : it)))
  const move = (index: number, delta: number) =>
    setItems((items) => {
      const next = [...items]
      const [moved] = next.splice(index, 1)
      next.splice(index + delta, 0, moved!)
      return next
    })

  return (
    <Page title={session.name} back={back}>
      {template && <p className="muted">Modèle réutilisable dans n’importe quelle semaine.</p>}
      {/* Repliés dès que la séance a des exercices : on revient ici pour eux, rarement pour le nom ou le jour. */}
      <details className="card fold" open={session.items.length === 0 || undefined}>
        <summary>
          <span className="grow"><b>Réglages de la séance</b>
            <span className="muted small">{[!template && DAYS[session.day], KIND_OPTIONS.find((o) => o.value === sessionKind(session))?.label, session.note && 'avec une note'].filter(Boolean).join(', ')}</span>
          </span>
          <ChevronDown size={20} className="muted fold-arrow" />
        </summary>
        <TextField label={template ? 'Nom du modèle' : 'Nom de la séance'} value={session.name} required onSave={(name) => patch('plannedSessions', id, { name })} />
        {!template && (
          <label className="field">
            <span>Jour</span>
            <select className="input" value={session.day} onChange={(e) => patch('plannedSessions', id, { day: Number(e.target.value) })}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        )}
        <TextField label="Note (optionnel)" value={session.note} multiline onSave={(note) => patch('plannedSessions', id, { note })} />
        <div className="field">
          <span>Type de séance</span>
          <Segmented label="Type de séance" value={sessionKind(session)} options={KIND_OPTIONS} onChange={(k) => patch('plannedSessions', id, kindFlags(k))} />
          {session.test && <p className="muted small">Test de max : la plus lourde série réussie de chaque exercice devient son « Max testé » et sert à estimer son 1RM, visibles dans les records.</p>}
          {session.deload && <p className="muted small">Décharge : séance allégée pour récupérer. Baisse les charges ou le volume prévus.</p>}
        </div>
      </details>

      {session.items.length === 0 && <Empty title="Aucun exercice prévu"><p>Ajoute les exercices dans l’ordre de la séance.</p></Empty>}
      {session.items.map((item, i) => (
        <ItemEditor key={item.id} item={item} library={library} first={i === 0} last={i === session.items.length - 1}
          onChange={(fn) => setItem(item.id, fn)} onMove={(d) => move(i, d)}
          onDelete={() => setItems((items) => items.filter((it) => it.id !== item.id))} />
      ))}
      <button type="button" className="btn btn-primary" onClick={() => setPicking(true)}><Plus size={20} /> Ajouter un exercice</button>

      {!template && session.items.length > 0 && (
        <button type="button" className="btn" disabled={saved} onClick={async () => { await copySession(session, null, 0); setSaved(true) }}>
          <BookmarkPlus size={20} /> {saved ? 'Modèle enregistré' : 'Enregistrer comme modèle'}
        </button>
      )}
      <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
        const ok = await confirmAsk({ title: template ? 'Supprimer le modèle ?' : 'Supprimer la séance ?', text: `« ${session.name} » sera supprimé${template ? '' : 'e'}. L’historique n’est pas touché.`, confirm: 'Supprimer', danger: true })
        if (!ok) return
        nav(back)
        await remove('plannedSessions', [id])
      }}><Trash2 size={18} /> Supprimer {template ? 'le modèle' : 'la séance'}</button>

      {picking && <ExercisePicker library={library} onClose={() => setPicking(false)} onPick={(e) => { setPicking(false); void setItems((items) => [...items, newItem(e)]) }} />}
    </Page>
  )
}

function ItemEditor({ item, library, first, last, onChange, onMove, onDelete }: {
  item: PlannedItem
  library: Library
  first: boolean
  last: boolean
  onChange: (fn: (item: PlannedItem) => PlannedItem) => void
  onMove: (delta: number) => void
  onDelete: () => void
}) {
  const exercise = library.byId.get(item.exerciseId)
  const unit = exercise?.distanceUnit ?? 'm'
  const metrics = metricsOf(item.fields)
  const varied = item.sets.some((s) => JSON.stringify(s.target) !== JSON.stringify(item.sets[0]!.target))
  const [detail, setDetail] = useState(varied)
  const perSet = item.sets.length > 1 && (detail || varied)

  const toggle = (f: FieldKey) =>
    onChange((it) => {
      const on = it.fields.includes(f)
      const fields = FIELD_KEYS.filter((k) => (k === f ? !on : it.fields.includes(k)))
      if (f === 'sets') return { ...it, fields, sets: on ? it.sets.slice(0, 1) : it.sets }
      if (f === 'rest') return { ...it, fields, rest: on ? null : 90 }
      if (!on) return { ...it, fields }
      return { ...it, fields, sets: it.sets.map((s) => { const target = { ...s.target }; delete target[f]; return { ...s, target } }) }
    })

  const setCount = (n: number) =>
    onChange((it) => {
      const model = it.sets.at(-1)!
      return { ...it, sets: Array.from({ length: n }, (_, i) => it.sets[i] ?? { id: uid(), target: { ...model.target } }) }
    })

  const setTarget = (index: number | 'all', key: MetricKey, value: number | undefined) =>
    onChange((it) => ({
      ...it,
      sets: it.sets.map((s, i) => {
        if (index !== 'all' && i !== index) return s
        const target: Values = { ...s.target }
        if (value === undefined) delete target[key]
        else target[key] = value
        return { ...s, target }
      }),
    }))

  const cells = (index: number | 'all', target: Values) => (
    <div className="cells">
      {metrics.map((k) => (
        <label key={k} className="cell">
          {k === 'reps' ? METRICS[k].label : `${METRICS[k].label} (${unitOf(k, unit)})`}
          <MetricInput metric={k} unit={unit} value={target[k]} onChange={(v) => setTarget(index, k, v)} label={`${METRICS[k].label}${index === 'all' ? '' : `, série ${index + 1}`}`} />
        </label>
      ))}
    </div>
  )

  return (
    <section className="card">
      <div className="row">
        <ExerciseIcon exercise={exercise ?? { icon: 'dumbbell', image: null }} color={library.colorOf(exercise)} />
        <h2 className="grow">{exercise?.name ?? 'Exercice inconnu'}</h2>
        <span className="row" style={{ gap: 0, marginRight: -10 }}>
          <button type="button" className="icon-btn" disabled={first} aria-label="Monter" onClick={() => onMove(-1)}><ChevronUp size={20} /></button>
          <button type="button" className="icon-btn" disabled={last} aria-label="Descendre" onClick={() => onMove(1)}><ChevronDown size={20} /></button>
          <button type="button" className="icon-btn" aria-label={`Retirer ${exercise?.name ?? 'l’exercice'}`} onClick={onDelete}><Trash2 size={18} /></button>
        </span>
      </div>
      <details className="fold">
        <summary>
          <span className="grow"><span className="legend">Champs prescrits</span>
            <span className="small">{item.fields.map((f) => FIELD_LABELS[f]).join(', ') || 'Aucun'}</span>
          </span>
          <ChevronDown size={20} className="muted fold-arrow" />
        </summary>
        <div className="wrap">{FIELD_KEYS.map((f) => <Chip key={f} on={item.fields.includes(f)} onClick={() => toggle(f)}>{FIELD_LABELS[f]}</Chip>)}</div>
      </details>
      {item.fields.includes('sets') && (
        <div className="row"><span className="grow">Nombre de séries</span><Stepper label="Nombre de séries" value={item.sets.length} max={30} onChange={setCount} /></div>
      )}
      {metrics.length > 0 && item.sets.length > 1 && (
        <Segmented label="Détail des séries" value={perSet ? 'each' : 'same'} options={[{ value: 'same', label: 'Séries identiques' }, { value: 'each', label: 'Série par série' }]}
          onChange={(v) => {
            setDetail(v === 'each')
            if (v === 'same') onChange((it) => ({ ...it, sets: it.sets.map((s) => ({ ...s, target: { ...it.sets[0]!.target } })) }))
          }} />
      )}
      {metrics.length > 0 && (perSet
        ? item.sets.map((s, i) => <div key={s.id} className="set-line"><b>{i + 1}</b>{cells(i, s.target)}</div>)
        : cells('all', item.sets[0]!.target))}
      {item.fields.includes('rest') && (
        <div className="field">
          <span className="legend">Repos après chaque série</span>
          <div className="wrap">
            {REST_PRESETS.map((r) => <Chip key={r} on={item.rest === r} onClick={() => onChange((it) => ({ ...it, rest: r }))}>{formatTime(r)}</Chip>)}
          </div>
          <MetricInput metric="duration" unit="m" value={item.rest ?? undefined} label="Repos (min:s)" onChange={(v) => onChange((it) => ({ ...it, rest: v ?? null }))} />
        </div>
      )}
      <TextField label="Consigne (optionnel)" value={item.note} placeholder="Ex. Tempo 3-1-1" onSave={(note) => onChange((it) => ({ ...it, note }))} />
    </section>
  )
}