import { useLiveQuery } from 'dexie-react-hooks'
import { Lock, Plus, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { fmtShort } from '../../domain/dates'
import { formatValues, METRICS } from '../../domain/metrics'
import { lastSets } from '../../domain/stats'
import type { Exercise } from '../../domain/types'
import { Chip, ScrollRow, Sheet } from '../../ui'
import type { Library } from '../../ui/data'
import { ExerciseIcon } from '../../ui/icons'
import { ExerciseForm } from './ExerciseForm'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Recherche, filtre par catégorie et liste : partagés par la bibliothèque et le sélecteur. */
export function ExerciseList({ library, onPick, onCreate, aside, filter, onFilter }: {
  library: Library
  onPick: (e: Exercise) => void
  onCreate: (name: string) => void
  aside?: ReactNode
  /** Recherche et catégorie pilotées de l'extérieur (bibliothèque : gardées dans l'adresse pour le retour). */
  filter?: { query: string; category: string | null }
  onFilter?: (f: { query: string; category: string | null }) => void
}) {
  const [own, setOwn] = useState({ query: '', category: null as string | null })
  const { query, category } = filter ?? own
  const set = onFilter ?? setOwn
  const setQuery = (q: string) => set({ query: q, category })
  const setCategory = (c: string | null) => set({ query, category: c })
  const last = useLiveQuery(async () => lastSets(alive(await db.setLogs.toArray()).filter((s) => s.done)), [])
  /** Dernière performance ; à défaut, ce que l'exercice mesure. */
  const lastLabel = (e: Exercise) => {
    const set = last?.get(e.id)
    return set ? [fmtShort(set.date), formatValues(set.actual, e.distanceUnit)].filter(Boolean).join(', ') : e.metrics.map((m) => METRICS[m].label).join(', ')
  }
  const found = library.exercises.filter((e) => (!category || e.categoryId === category) && plain(e.name).includes(plain(query.trim())))
  return (
    <>
      <div className="row">
        <label className="search grow">
          <Search size={18} className="muted" />
          <input type="search" placeholder="Rechercher" aria-label="Rechercher un exercice" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="btn" aria-label="Nouvel exercice" onClick={() => onCreate(query.trim())}><Plus size={18} /> Exercice</button>
      </div>
      <ScrollRow>
        <Chip on={!category} onClick={() => setCategory(null)}>Tous</Chip>
        {library.categories.map((c) => <Chip key={c.id} on={category === c.id} onClick={() => setCategory(category === c.id ? null : c.id)}>{c.name}</Chip>)}
      </ScrollRow>
      {found.length > 0 && (
        <div className="list">
          {found.map((e) => (
            <button key={e.id} type="button" className="item" onClick={() => onPick(e)}>
              <ExerciseIcon exercise={e} color={library.colorOf(e)} />
              <span className="grow">
                <span style={{ display: 'block' }}>{e.name}</span>
                <span className="muted small cut num" style={{ display: 'block' }}>{lastLabel(e)}</span>
              </span>
              {!!e.locked && !e.builtin && <Lock size={16} className="muted" aria-label="Figé" />}
            </button>
          ))}
        </div>
      )}
      {!found.length && <p className="muted">Aucun exercice ne correspond.</p>}
      {!found.length && query.trim() && <button type="button" className="btn" onClick={() => onCreate(query.trim())}><Plus size={20} /> Créer « {query.trim()} »</button>}
      {aside}
    </>
  )
}

export function ExercisePicker({ library, onPick, onClose }: { library: Library; onPick: (e: Exercise) => void; onClose: () => void }) {
  const [creating, setCreating] = useState<string | null>(null)
  return (
    <Sheet title="Choisir un exercice" onClose={onClose} tall>
      <ExerciseList library={library} onPick={onPick} onCreate={setCreating} />
      {creating !== null && <ExerciseForm library={library} initialName={creating} onClose={() => setCreating(null)} onSaved={onPick} />}
    </Sheet>
  )
}