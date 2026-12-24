import { Search } from 'lucide-react'
import { useState } from 'react'
import type { SetLog } from '../domain/types'
import { Chip } from './index'
import type { Library } from './data'
import { ExerciseIcon } from './icons'

/**
 * Six familles simples pour filtrer (review du 22/12) au lieu des catégories de la bibliothèque,
 * trop nombreuses pour une ligne. Une catégorie perso, ou le kick-boxing, va dans « Spécifique ».
 */
const GROUPS = [
  { id: 'cardio', label: 'Cardio', cats: ['cat-course', 'cat-cardio'] },
  { id: 'conditionnement', label: 'Conditionnement', cats: ['cat-conditionnement'] },
  { id: 'etirement', label: 'Étirement', cats: ['cat-etirements'] },
  { id: 'mobilite', label: 'Mobilité', cats: ['cat-mobilite'] },
  { id: 'musculation', label: 'Musculation', cats: ['cat-force'] },
  { id: 'specifique', label: 'Spécifique', cats: [] as string[] },
] as const
export const groupOf = (categoryId: string) => (GROUPS.find((g) => (g.cats as readonly string[]).includes(categoryId)) ?? GROUPS[5]).id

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
  const groups = GROUPS.filter((g) => exercises.some((e) => groupOf(e.categoryId) === g.id))
  const shown = exercises.filter((e) => (!category || groupOf(e.categoryId) === category) && plain(e.name).includes(plain(query.trim())))
  const selected = library.byId.get(value)
  return (
    <div className="picker">
      <label className="search">
        <Search size={18} className="muted" />
        <input type="search" placeholder="Rechercher un exercice" aria-label="Rechercher un exercice" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="wrap picker-groups" role="group" aria-label="Familles d’exercices">
        <Chip on={!category} onClick={() => setCategory(null)}>Toutes</Chip>
        {groups.map((g) => <Chip key={g.id} on={category === g.id} onClick={() => setCategory(category === g.id ? null : g.id)}>{g.label}</Chip>)}
      </div>
      <div className="wrap picker-list" role="listbox" aria-label="Exercices">
        {shown.map((e) => (
          <button key={e.id} type="button" role="option" aria-selected={e.id === value} className="chip pick" aria-pressed={e.id === value} onClick={() => onChange(e.id)}>{e.name}</button>
        ))}
        {!shown.length && <p className="muted small">Aucun exercice ne correspond.</p>}
      </div>
      {/* Exercice choisi, en bas de la fenêtre de choix (review du 24/12). */}
      {selected && (
        <div className="row picker-current">
          <ExerciseIcon exercise={selected} color={library.colorOf(selected)} />
          <span className="grow"><b>{selected.name}</b><span className="muted small" style={{ display: 'block' }}>{counts.get(selected.id)?.length ?? 0} séries réalisées</span></span>
        </div>
      )}
    </div>
  )
}
