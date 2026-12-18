import { Search } from 'lucide-react'
import { useState } from 'react'
import type { SetLog } from '../domain/types'
import { Chip, ScrollRow } from './index'
import type { Library } from './data'
import { ExerciseIcon } from './icons'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Choix d'un exercice parmi ceux qui ont des séries réalisées : filtre par catégorie, recherche,
 * puis des pastilles touchables, les plus travaillés en premier. Pas de liste déroulante à faire défiler.
 */
export function ExerciseSelect({ library, sets, value, onChange }: { library: Library; sets: SetLog[]; value: string; onChange: (id: string) => void }) {
  const [category, setCategory] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const counts = Map.groupBy(sets, (s) => s.exerciseId)
  const exercises = [...counts.keys()].flatMap((id) => library.byId.get(id) ?? []).sort((a, b) => counts.get(b.id)!.length - counts.get(a.id)!.length)
  const categories = library.categories.filter((c) => exercises.some((e) => e.categoryId === c.id))
  const shown = exercises.filter((e) => (!category || e.categoryId === category) && plain(e.name).includes(plain(query.trim())))
  const selected = library.byId.get(value)
  return (
    <div className="picker">
      {selected && (
        <div className="row picker-current">
          <ExerciseIcon exercise={selected} color={library.colorOf(selected)} />
          <span className="grow"><b>{selected.name}</b><span className="muted small" style={{ display: 'block' }}>{counts.get(selected.id)?.length ?? 0} séries réalisées</span></span>
        </div>
      )}
      <label className="search">
        <Search size={18} className="muted" />
        <input type="search" placeholder="Rechercher un exercice" aria-label="Rechercher un exercice" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ScrollRow>
        <Chip on={!category} onClick={() => setCategory(null)}>Toutes</Chip>
        {categories.map((c) => <Chip key={c.id} on={category === c.id} onClick={() => setCategory(category === c.id ? null : c.id)}>{c.name}</Chip>)}
      </ScrollRow>
      <div className="wrap picker-list" role="listbox" aria-label="Exercices">
        {shown.map((e) => (
          <button key={e.id} type="button" role="option" aria-selected={e.id === value} className="chip pick" aria-pressed={e.id === value} onClick={() => onChange(e.id)}>{e.name}</button>
        ))}
        {!shown.length && <p className="muted small">Aucun exercice ne correspond.</p>}
      </div>
    </div>
  )
}
