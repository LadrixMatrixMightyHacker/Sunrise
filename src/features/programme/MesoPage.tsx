import { BookmarkPlus, CalendarPlus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { addDeload, addWeek, copyMesocycle, deleteMesocycle, shiftMesocycle, weeksOf } from '../../db/program'
import { patch } from '../../db/repo'
import { confirmAsk, Page } from '../../ui'
import { TextField } from './TextField'
import { MesoForm, WeekRows } from './ProgramPage'

export function MesoPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [using, setUsing] = useState(false)
  const data = useLiveQuery(async () => ({ meso: await db.mesocycles.get(id), weeks: await weeksOf(id) }), [id])
  if (!data?.meso) return null
  const { meso, weeks } = data
  const model = !!meso.template
  const saveAsModel = async () => nav(`/programme/cycle/${(await copyMesocycle(id, `${meso.name} (modèle)`))!.id}`)

  const del = async () => {
    const ok = await confirmAsk({
      title: model ? 'Supprimer le modèle ?' : 'Supprimer le cycle ?',
      text: model ? 'Les cycles déjà créés à partir de ce modèle sont conservés.' : `Ses ${weeks.length} semaines et leurs séances prévues seront supprimées. Les séances déjà réalisées restent dans l’historique.`,
      confirm: model ? 'Supprimer le modèle' : 'Supprimer le cycle',
      danger: true,
    })
    if (!ok) return
    nav('/programme')
    await deleteMesocycle(id)
  }

  return (
    <Page title={meso.name} back="/programme">
      {model && (
        <div className="card">
          <p><span className="badge">Modèle de cycle</span></p>
          <p className="muted small">Il n’apparaît dans aucun planning. Modifie ses semaines comme un cycle, puis lance-le à la date voulue.</p>
          <button type="button" className="btn btn-primary" onClick={() => setUsing(true)}><CalendarPlus size={18} /> Utiliser ce modèle</button>
        </div>
      )}
      {meso.goal && <p>{meso.goal}</p>}
      <div className="section-head">
        <h2>Semaines</h2>
        <div className="row">
          {!model && <button type="button" className="btn" onClick={() => addDeload(id)}><Plus size={16} /> Décharge</button>}
          <button type="button" className="btn" onClick={() => addWeek(id)}><Plus size={16} /> Semaine</button>
        </div>
      </div>
      {weeks.length > 0 && <WeekRows weeks={weeks} template={model} />}
      <p className="muted small">Remplis la première semaine, puis duplique-la depuis sa page en ajustant les charges. Pour placer une décharge entre deux semaines, ouvre la semaine qui la précède.</p>
      <div className="section-head"><h2>{model ? 'Réglages du modèle' : 'Réglages du cycle'}</h2></div>
      <div className="card">
        <TextField label="Nom" value={meso.name} required onSave={(name) => patch('mesocycles', id, { name })} />
        <TextField label="Objectif" value={meso.goal} onSave={(goal) => patch('mesocycles', id, { goal })} />
        {!model && weeks[0] && (
          <label className="field">
            <span>Début (décale toutes les semaines)</span>
            <input className="input" type="date" value={weeks[0].startDate} onChange={(e) => e.target.value && shiftMesocycle(id, e.target.value)} />
          </label>
        )}
      </div>
      {!model && <button type="button" className="btn" onClick={saveAsModel}><BookmarkPlus size={18} /> Enregistrer comme modèle</button>}
      <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> {model ? 'Supprimer le modèle' : 'Supprimer le cycle'}</button>
      {using && <MesoForm fixed={meso} onClose={() => setUsing(false)} onDone={(c) => nav(`/programme/cycle/${c}`)} />}
    </Page>
  )
}