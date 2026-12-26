import { ChevronRight, LayoutGrid, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtShort } from '../domain/dates'
import { formatValues } from '../domain/metrics'
import type { Exercise, SetLog } from '../domain/types'
import { Chip, ScrollRow, Sheet } from './index'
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
const RECENT = 8

/**
 * Choix d'un exercice (review du 26/12) : « Tous » ouvre la bibliothèque entière, et les derniers
 * exercices faits restent à un appui, sur une seule ligne.
 */
export function ExerciseSelect({ library, sets, value, onChange }: { library: Library; sets: SetLog[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const { done, never, last } = useMemo(() => {
    const last = new Map<string, SetLog>()
    for (const s of sets) {
      const l = last.get(s.exerciseId)
      if (!l || s.date > l.date || (s.date === l.date && (s.doneAt ?? 0) > (l.doneAt ?? 0))) last.set(s.exerciseId, s)
    }
    return {
      last,
      // byId et pas exercises : un exercice supprimé garde son historique.
      done: [...last.keys()].flatMap((id) => library.byId.get(id) ?? [])
        .sort((a, b) => last.get(b.id)!.date.localeCompare(last.get(a.id)!.date) || (last.get(b.id)!.doneAt ?? 0) - (last.get(a.id)!.doneAt ?? 0)),
      never: library.exercises.filter((e) => !last.has(e.id)),
    }
  }, [library, sets])
  const selected = library.byId.get(value)
  const recent = done.slice(0, RECENT)
  const chips = selected && !recent.includes(selected) ? [selected, ...recent] : recent
  useEffect(() => {
    const scroller = row.current?.querySelector('.scroll-x')
    const chip = scroller?.querySelector('[aria-pressed="true"]')
    if (!scroller || !chip) return
    const a = scroller.getBoundingClientRect()
    const b = chip.getBoundingClientRect()
    // 44 px de marge de chaque côté : la place des flèches.
    if (b.left < a.left + 44 || b.right > a.right - 44) scroller.scrollBy({ left: b.left - a.left - 44 })
  }, [value])
  return (
    <>
      <div ref={row} className="pick-row">
        <button type="button" className="chip pick-all" onClick={() => setOpen(true)}><LayoutGrid size={16} aria-hidden /> Tous ({done.length + never.length})</button>
        <ScrollRow>{chips.map((e) => <Chip key={e.id} on={e.id === value} onClick={() => onChange(e.id)}>{e.name}</Chip>)}</ScrollRow>
      </div>
      {open && (
        <Sheet title="Choisir un exercice" onClose={() => setOpen(false)} tall>
          <AllExercises library={library} done={done} never={never} last={last} value={value} onPick={(id) => { onChange(id); setOpen(false) }} />
        </Sheet>
      )}
    </>
  )
}

function AllExercises({ library, done, never, last, value, onPick }: { library: Library; done: Exercise[]; never: Exercise[]; last: Map<string, SetLog>; value: string; onPick: (id: string) => void }) {
  const [group, setGroup] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const match = (e: Exercise) => (!group || groupOf(e.categoryId) === group) && plain(e.name).includes(plain(query.trim()))
  const parts = [{ title: 'Déjà faits', list: done.filter(match) }, { title: 'Jamais faits', list: never.filter(match) }].filter((p) => p.list.length)
  return (
    <>
      <label className="search">
        <Search size={18} className="muted" />
        <input type="search" placeholder={`Rechercher parmi ${done.length + never.length} exercices`} aria-label="Rechercher un exercice" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ScrollRow>
        <Chip on={!group} onClick={() => setGroup(null)}>Toutes</Chip>
        {GROUPS.map((g) => <Chip key={g.id} on={group === g.id} onClick={() => setGroup(group === g.id ? null : g.id)}>{g.label}</Chip>)}
      </ScrollRow>
      {parts.map((p) => (
        <section key={p.title} className="pick-group">
          <h3>{p.title} <span className="muted">{p.list.length}</span></h3>
          <div className="list">
            {p.list.map((e) => {
              const set = last.get(e.id)
              return (
                <button key={e.id} type="button" className="item" aria-pressed={e.id === value} onClick={() => onPick(e.id)}>
                  <ExerciseIcon exercise={e} color={library.colorOf(e)} />
                  <span className="grow">
                    <span className="cut" style={{ display: 'block' }}>{e.name}</span>
                    {set && <span className="muted small cut num" style={{ display: 'block' }}>{[fmtShort(set.date), formatValues(set.actual, e.distanceUnit)].filter(Boolean).join(', ')}</span>}
                  </span>
                  {set && <ChevronRight size={20} className="muted" />}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {!parts.length && <p className="muted">Aucun exercice ne correspond.</p>}
    </>
  )
}
