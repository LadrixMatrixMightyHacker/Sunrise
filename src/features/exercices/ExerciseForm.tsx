import { ImagePlus, Lock, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { create, patch, remove } from '../../db/repo'
import { METRIC_KEYS, METRICS } from '../../domain/metrics'
import type { Exercise, MetricKey, SyncBase } from '../../domain/types'
import { Chip, confirmAsk, Segmented, Sheet } from '../../ui'
import type { Library } from '../../ui/data'
import { ExerciseIcon, Glyph, ICONS } from '../../ui/icons'
import { toThumbnail } from './image'
import { MUSCLE_NAMES, type Muscle } from '../../db/muscles'

const toggle = (list: MetricKey[], k: MetricKey) => METRIC_KEYS.filter((m) => (m === k ? !list.includes(m) : list.includes(m)))

export function ExerciseForm({ library, exercise, initialName = '', onClose, onSaved }: {
  library: Library
  exercise?: Exercise
  initialName?: string
  onClose: () => void
  onSaved?: (e: Exercise) => void
}) {
  const first = library.categories[0]!
  const [draft, setDraft] = useState<Omit<Exercise, keyof SyncBase>>(() => exercise ?? {
    name: initialName, categoryId: first.id, icon: first.icon, image: null, metrics: first.metrics, distanceUnit: first.distanceUnit,
  })
  const [error, setError] = useState('')
  const set = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }))

  const changeCategory = (id: string) => {
    const c = library.categoryById.get(id)!
    // Nouvel exercice : la catégorie propose ses réglages. Existant : on ne touche à rien d'autre.
    set(exercise ? { categoryId: id } : { categoryId: id, icon: c.icon, metrics: c.metrics, distanceUnit: c.distanceUnit })
  }

  const save = async (lock = false) => {
    const name = draft.name.trim()
    if (!name) return setError('Donne un nom à l’exercice.')
    if (!draft.metrics.length) return setError('Choisis au moins un champ à mesurer.')
    const { categoryId, icon, image, metrics, distanceUnit, muscles } = draft
    const clean = { name, categoryId, icon, image, metrics, distanceUnit, muscles, locked: lock ? 1 as const : 0 as const }
    if (exercise) await patch('exercises', exercise.id, clean)
    else onSaved?.(await create('exercises', clean))
    onClose()
  }

  const del = async () => {
    const ok = await confirmAsk({
      title: 'Supprimer l’exercice ?',
      text: `« ${exercise!.name} » disparaîtra de la bibliothèque. Les séances déjà enregistrées le gardent.`,
      confirm: 'Supprimer l’exercice',
      danger: true,
    })
    if (!ok) return
    await remove('exercises', [exercise!.id])
    onClose()
  }

  return (
    <Sheet title={exercise ? 'Modifier l’exercice' : 'Nouvel exercice'} onClose={onClose} tall>
      <div className="row">
        <ExerciseIcon exercise={draft} color={library.categoryById.get(draft.categoryId)?.color} large />
        <label className="field grow">
          <span>Nom</span>
          <input className="input" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. Squat bulgare" />
        </label>
      </div>
      <label className="field">
        <span>Catégorie</span>
        <select className="input" value={draft.categoryId} onChange={(e) => changeCategory(e.target.value)}>
          {library.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div className="field">
        <span className="legend">Champs mesurés</span>
        <div className="wrap">
          {METRIC_KEYS.map((k) => (
            <Chip key={k} on={draft.metrics.includes(k)} onClick={() => set({ metrics: toggle(draft.metrics, k) })}>{METRICS[k].label}</Chip>
          ))}
        </div>
      </div>
      {draft.metrics.includes('distance') && (
        <div className="field">
          <span className="legend">Distance en</span>
          <Segmented label="Unité de distance" value={draft.distanceUnit} onChange={(distanceUnit) => set({ distanceUnit })}
            options={[{ value: 'm', label: 'Mètres' }, { value: 'km', label: 'Kilomètres' }]} />
        </div>
      )}
      <div className="field">
        <span className="legend">Muscles (une touche : principal, deux : secondaire, trois : aucun)</span>
        <div className="wrap">
          {(Object.keys(MUSCLE_NAMES) as Muscle[]).map((m) => {
            const mus = draft.muscles ?? { primary: [], secondary: [] }
            const state = mus.primary.includes(m) ? 'primary' : mus.secondary.includes(m) ? 'secondary' : 'none'
            const cycle = () => {
              const primary = mus.primary.filter((x) => x !== m)
              const secondary = mus.secondary.filter((x) => x !== m)
              if (state === 'none') primary.push(m)
              else if (state === 'primary') secondary.push(m)
              set({ muscles: { primary, secondary } })
            }
            return <button key={m} type="button" className="chip muscle-chip" data-level={state} onClick={cycle}>{MUSCLE_NAMES[m]}</button>
          })}
        </div>
      </div>
      <div className="field">
        <span className="legend">Icône ou photo</span>
        <div className="icon-grid">
          {Object.keys(ICONS).map((name) => (
            <button key={name} type="button" aria-label={`Icône ${name}`} aria-pressed={!draft.image && draft.icon === name} onClick={() => set({ icon: name, image: null })}>
              <Glyph name={name} size={22} />
            </button>
          ))}
        </div>
        <label className="btn">
          <ImagePlus size={20} /> {draft.image ? 'Changer la photo' : 'Choisir une photo'}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              set({ image: await toThumbnail(file) })
            } catch {
              setError('Cette image n’a pas pu être lue. Essaie avec un fichier JPEG ou PNG.')
            }
          }} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={() => save()}>Enregistrer l’exercice</button>
        <button type="button" className="btn" onClick={() => save(true)}><Lock size={18} /> Enregistrer et figer</button>
        {exercise && <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> Supprimer</button>}
      </div>
    </Sheet>
  )
}