import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { Exercise } from '../../domain/types'
import { Page } from '../../ui'
import { ProgramNav } from '../programme/ProgramPage'
import { useLibrary } from '../../ui/data'
import { CategorySheet } from './CategorySheet'
import { ExerciseForm } from './ExerciseForm'
import { ExerciseList } from './ExerciseList'

export function LibraryPage() {
  const library = useLibrary()
  const nav = useNavigate()
  const [editing, setEditing] = useState<{ exercise?: Exercise; name?: string } | null>(null)
  const [categories, setCategories] = useState(false)
  // Catégorie et recherche dans l'adresse : le retour depuis une fiche exercice retrouve la même vue.
  const [params, setParams] = useSearchParams()
  const filter = { query: params.get('q') ?? '', category: params.get('cat') }
  const onFilter = (f: typeof filter) => setParams(Object.fromEntries(Object.entries({ q: f.query, cat: f.category ?? '' }).filter(([, v]) => v)), { replace: true })
  if (!library) return null
  return (
    <Page brand title="Programme" action={<button type="button" className="btn btn-quiet" onClick={() => setCategories(true)}>Catégories</button>}>
      <ProgramNav />
      <ExerciseList library={library} filter={filter} onFilter={onFilter} onPick={(exercise) => nav(`/programme/exercices/${exercise.id}`, { state: { from: `/programme/exercices${params.size ? `?${params}` : ''}` } })} onCreate={(name) => setEditing({ name })} />
      {editing && <ExerciseForm library={library} exercise={editing.exercise} initialName={editing.name} onClose={() => setEditing(null)} />}
      {categories && <CategorySheet library={library} onClose={() => setCategories(false)} />}
    </Page>
  )
}