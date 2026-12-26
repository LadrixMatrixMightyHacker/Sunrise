import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { create, patch, remove } from '../../db/repo'
import { METRIC_KEYS, METRICS } from '../../domain/metrics'
import type { Category } from '../../domain/types'
import { Chip, confirmAsk, Sheet } from '../../ui'
import type { Library } from '../../ui/data'
import { COLOR_NAMES, COLORS, ExerciseIcon, Glyph, ICONS } from '../../ui/icons'

/** Ajouter un sport = ajouter une catégorie, sans toucher au code. */
export function CategorySheet({ library, onClose }: { library: Library; onClose: () => void }) {
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  return (
    <Sheet title="Catégories" onClose={onClose}>
      <div className="list">
        {library.categories.map((c) => (
          <button key={c.id} type="button" className="item" onClick={() => setEditing(c)}>
            <ExerciseIcon exercise={{ icon: c.icon, image: null }} color={c.color} />
            <span className="grow">{c.name}</span>
            <ChevronRight size={20} className="muted" />
          </button>
        ))}
      </div>
      <button type="button" className="btn" onClick={() => setEditing('new')}><Plus size={20} /> Nouvelle catégorie</button>
      {editing && <CategoryForm library={library} category={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Sheet>
  )
}

function CategoryForm({ library, category, onClose }: { library: Library; category?: Category; onClose: () => void }) {
  const [draft, setDraft] = useState(() => category ?? { name: '', icon: 'trophy', color: 'gray', metrics: ['duration' as const], distanceUnit: 'm' as const })
  const [error, setError] = useState('')
  const used = category ? library.exercises.filter((e) => e.categoryId === category.id).length : 0

  const save = async () => {
    const name = draft.name.trim()
    if (!name) return setError('Donne un nom à la catégorie.')
    const { icon, color, metrics, distanceUnit } = draft
    const clean = { name, icon, color, metrics: [...metrics], distanceUnit }
    if (category) await patch('categories', category.id, clean)
    else await create('categories', { ...clean, order: library.categories.length })
    onClose()
  }
  const del = async () => {
    if (used) return setError(`Cette catégorie contient ${used} exercice${used > 1 ? 's' : ''}. Déplace-les d’abord.`)
    if (!(await confirmAsk({ title: 'Supprimer la catégorie ?', text: `« ${category!.name} » ne sera plus proposée.`, confirm: 'Supprimer la catégorie', danger: true }))) return
    await remove('categories', [category!.id])
    onClose()
  }

  if (category?.locked) return (
    <Sheet title={category.name} onClose={onClose}>
      <div className="row">
        <ExerciseIcon exercise={{ icon: category.icon, image: null }} color={category.color} large />
        <div className="grow">
          <p><b>{used} exercice{used > 1 ? 's' : ''}</b></p>
          <p className="muted small">Champs proposés : {category.metrics.map((m) => METRICS[m].label).join(', ')}</p>
        </div>
      </div>
    </Sheet>
  )

  return (
    <Sheet title={category ? 'Modifier la catégorie' : 'Nouvelle catégorie'} onClose={onClose}>
      <label className="field">
        <span>Nom</span>
        <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex. Natation" />
      </label>
      <div className="field">
        <span className="legend">Champs proposés aux nouveaux exercices</span>
        <div className="wrap">
          {METRIC_KEYS.map((k) => (
            <Chip key={k} on={(draft.metrics as string[]).includes(k)}
              onClick={() => setDraft({ ...draft, metrics: METRIC_KEYS.filter((m) => (m === k) !== (draft.metrics as string[]).includes(m)) } as typeof draft)}>
              {METRICS[k].label}
            </Chip>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="legend">Couleur et icône</span>
        <div className="icon-grid">
          {COLORS.map((c) => <button key={c} type="button" className="swatch" data-color={c} aria-label={`Couleur ${COLOR_NAMES[c]}`} aria-pressed={draft.color === c} onClick={() => setDraft({ ...draft, color: c })} />)}
        </div>
        <div className="icon-grid">
          {Object.keys(ICONS).map((name) => (
            <button key={name} type="button" aria-label={`Icône ${name}`} aria-pressed={draft.icon === name} onClick={() => setDraft({ ...draft, icon: name })}><Glyph name={name} size={22} /></button>
          ))}
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={save}>Enregistrer la catégorie</button>
        {category && <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> Supprimer</button>}
      </div>
    </Sheet>
  )
}