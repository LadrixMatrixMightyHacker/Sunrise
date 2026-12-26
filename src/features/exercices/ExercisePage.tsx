import { Lock, LockOpen, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { patch, remove } from '../../db/repo'
import { confirmAsk, Page } from '../../ui'
import { useLibrary } from '../../ui/data'
import { ExerciseForm } from './ExerciseForm'
import { ExerciseInfo } from './ExerciseInfo'

/** Fiche exercice, depuis la bibliothèque ; un exercice perso peut y être modifié, figé ou supprimé. */
export function ExercisePage() {
  const { id = '' } = useParams()
  // Retour vers la bibliothèque telle qu'on l'a laissée (catégorie, recherche).
  const back = (useLocation().state as { from?: string } | null)?.from ?? '/programme/exercices'
  const nav = useNavigate()
  const library = useLibrary()
  const [editing, setEditing] = useState(false)
  if (!library) return null
  const exercise = library.byId.get(id)
  if (!exercise || exercise.deleted) return <Page title="Exercice introuvable" back={back}><p className="muted">Cet exercice a été supprimé.</p></Page>
  const own = !exercise.builtin

  const del = async () => {
    if (!(await confirmAsk({ title: 'Supprimer l’exercice ?', text: `« ${exercise.name} » disparaîtra de la bibliothèque. Les séances déjà enregistrées le gardent.`, confirm: 'Supprimer l’exercice', danger: true }))) return
    nav('/programme/exercices')
    await remove('exercises', [exercise.id])
  }

  return (
    <Page title={exercise.name} back={back}
      action={own && !exercise.locked ? <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}><Pencil size={18} /> Modifier</button> : undefined}>
      <ExerciseInfo exercise={exercise} library={library}>
        {own && (
          <div className="stack">
            {exercise.locked
              ? <button type="button" className="btn" onClick={() => patch('exercises', exercise.id, { locked: 0 })}><LockOpen size={18} /> Défiger pour modifier</button>
              : <button type="button" className="btn" onClick={() => patch('exercises', exercise.id, { locked: 1 })}><Lock size={18} /> Figer l’exercice</button>}
            <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> Supprimer</button>
          </div>
        )}
      </ExerciseInfo>
      {editing && <ExerciseForm library={library} exercise={exercise} onClose={() => setEditing(false)} />}
    </Page>
  )
}
