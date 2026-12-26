import { BatteryCharging, Check, Copy, EllipsisVertical, Plus, Trash2, Trophy } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { addDeload, addSession, KIND_OPTIONS, type SessionKind, copySession, moveWeekToCycle, deleteWeek, duplicateWeek, emptyWeeksAfter, isTemplateWeek, sessionsOf } from '../../db/program'
import { alive, patch, remove } from '../../db/repo'
import { addDays, DAYS, fmtShort, fmtWeek, isoDate, mondayOf } from '../../domain/dates'
import type { PlannedSession, Week } from '../../domain/types'
import { Chip, confirmAsk, Page, Segmented, Sheet } from '../../ui'
import { useLibrary } from '../../ui/data'
import { TextField } from './TextField'

export function WeekPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const library = useLibrary()
  const [addDay, setAddDay] = useState<number | null>(null)
  const [menu, setMenu] = useState<PlannedSession | null>(null)
  const [duplicating, setDuplicating] = useState(false)
  const data = useLiveQuery(async () => ({ week: await db.weeks.get(id), sessions: await sessionsOf(id),
    done: new Set(alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).map((l) => l.plannedSessionId)) }), [id])
  const cycles = useLiveQuery(async () => alive(await db.mesocycles.toArray()).filter((m) => !m.template).sort((a, b) => a.name.localeCompare(b.name, 'fr')), []) ?? []
  if (!data?.week || !library) return null
  const { week, sessions, done } = data
  const isModel = isTemplateWeek(week)
  const back = week.mesocycleId ? `/programme/cycle/${week.mesocycleId}` : '/programme'
  const today = isoDate()

  const del = async () => {
    const ok = await confirmAsk({
      title: 'Supprimer la semaine ?',
      text: 'Ses séances prévues seront supprimées. Les séances déjà réalisées restent dans l’historique.',
      confirm: 'Supprimer la semaine',
      danger: true,
    })
    if (!ok) return
    nav(back)
    await deleteWeek(id)
  }

  return (
    <Page title={week.name} back={back} action={<button type="button" className="btn" onClick={() => setDuplicating(true)}><Copy size={18} /> Dupliquer</button>}>
      {!isModel && <p className="muted">{fmtWeek(week.startDate)}</p>}
      <div className="stack">
        {DAYS.map((day, i) => {
          const date = addDays(week.startDate, i)
          const list = sessions.filter((s) => s.day === i)
          return (
            <section key={day}>
              <div className="section-head" style={{ marginTop: 0 }}>
                <h2 className="h3">{day} {!isModel && <span className="muted" style={{ fontWeight: 400 }}>{fmtShort(date)}</span>} {!isModel && date === today && <span className="badge">Aujourd’hui</span>}</h2>
                <button type="button" className="icon-btn" aria-label={`Ajouter une séance ${day.toLowerCase()}`} onClick={() => setAddDay(i)}><Plus size={22} /></button>
              </div>
              {list.length > 0 && (
                <div className="list">
                  {list.map((s) => (
                    <div key={s.id} className="split">
                      <Link to={`/programme/seance/${s.id}`} className="item">
                        <span className="grow">
                          <span style={{ display: 'block', fontWeight: 600 }}>{s.name}{s.test && <Trophy size={15} aria-label=" (séance test)" style={{ marginLeft: 6, verticalAlign: '-2px' }} />}{s.deload && <BatteryCharging size={15} aria-label=" (décharge)" style={{ marginLeft: 6, verticalAlign: '-2px' }} />}</span>
                          <span className="muted small cut" style={{ display: 'block' }}>
                            {s.items.map((it) => library.byId.get(it.exerciseId)?.name).filter(Boolean).join(', ') || 'Aucun exercice'}
                          </span>
                        </span>
                        {done.has(s.id) && <span className="badge badge-done"><Check size={14} /> Réalisée</span>}
                      </Link>
                      <button type="button" className="icon-btn" aria-label={`Actions pour ${s.name}`} onClick={() => setMenu(s)}><EllipsisVertical size={20} /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
      <div className="card">
        <TextField label="Nom de la semaine" value={week.name} required onSave={(name) => patch('weeks', id, { name })} />
        {!isModel && (
          <label className="field">
            <span>Début (ramené au lundi)</span>
            <input className="input" type="date" value={week.startDate} onChange={(e) => e.target.value && patch('weeks', id, { startDate: mondayOf(e.target.value) })} />
          </label>
        )}
        {week.mesocycleId && (
          <div className="field">
            <span>Semaine de décharge</span>
            <Segmented label="Semaine de décharge" value={week.deload ? 'on' : 'off'} options={[{ value: 'off', label: 'Non' }, { value: 'on', label: 'Oui' }]}
              onChange={(v) => patch('weeks', id, { deload: v === 'on' })} />
          </div>
        )}
        {!week.mesocycleId && cycles.length > 0 && (
          <label className="field">
            <span>Ranger dans le cycle</span>
            <select className="input" value="" onChange={(e) => e.target.value && moveWeekToCycle(id, e.target.value)}>
              <option value="">Choisir un cycle…</option>
              {cycles.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {week.mesocycleId && !isModel && (
        <button type="button" className="btn" onClick={async () => nav(`/programme/semaine/${(await addDeload(week.mesocycleId!, id)).id}`)}>
          <Plus size={18} /> Insérer une décharge après cette semaine
        </button>
      )}
      <button type="button" className="btn btn-quiet btn-danger" onClick={del}><Trash2 size={18} /> Supprimer la semaine</button>

      {addDay !== null && <AddSessionSheet weekId={id} day={addDay} onClose={() => setAddDay(null)} onDone={(s) => nav(`/programme/seance/${s}`)} />}
      {menu && <SessionMenu session={menu} onClose={() => setMenu(null)} />}
      {duplicating && <DuplicateWeekSheet week={week} onClose={() => setDuplicating(false)} onDone={(w) => { setDuplicating(false); nav(`/programme/semaine/${w}`) }} />}
    </Page>
  )
}

const DEFAULT_NAME: Record<SessionKind, string> = { normal: 'Séance', test: 'Test', deload: 'Décharge' }
const PLACEHOLDER: Record<SessionKind, string> = { normal: 'Ex. Force bas du corps', test: 'Ex. Test 1RM squat', deload: 'Ex. Décharge haut du corps' }

function AddSessionSheet({ weekId, day, onClose, onDone }: { weekId: string; day: number; onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SessionKind>('normal')
  const templates = useLiveQuery(async () => alive(await db.plannedSessions.toArray()).filter((s) => !s.weekId), []) ?? []
  return (
    <Sheet title={`Séance du ${DAYS[day]!.toLowerCase()}`} onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); onDone((await addSession(weekId, day, name.trim() || DEFAULT_NAME[kind], kind)).id) }}>
        <label className="field"><span>Nom</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={PLACEHOLDER[kind]} /></label>
        <div className="field">
          <span>Type</span>
          <Segmented label="Type de séance" value={kind} options={KIND_OPTIONS} onChange={setKind} />
        </div>
        <button type="submit" className="btn btn-primary">Créer la séance</button>
      </form>
      {templates.length > 0 && (
        <>
          <h3>Ou partir d’un modèle</h3>
          <div className="list">
            {templates.map((t) => (
              <button key={t.id} type="button" className="item" onClick={async () => { await copySession(t, weekId, day); onClose() }}>
                <span className="grow">{t.name}</span>
                <span className="muted small">{t.items.length} exercice{t.items.length > 1 ? 's' : ''}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}

function SessionMenu({ session, onClose }: { session: PlannedSession; onClose: () => void }) {
  return (
    <Sheet title={session.name} onClose={onClose}>
      <div className="field">
        <span className="legend">Dupliquer vers</span>
        <div className="wrap">
          {DAYS.map((d, i) => <Chip key={d} on={false} onClick={async () => { await copySession(session, session.weekId, i); onClose() }}>{d}</Chip>)}
        </div>
      </div>
      <button type="button" className="btn" onClick={async () => { await copySession(session, null, 0); onClose() }}>Enregistrer comme modèle</button>
      <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
        onClose()
        if (await confirmAsk({ title: 'Supprimer la séance ?', text: `« ${session.name} » sera retirée de la semaine.`, confirm: 'Supprimer la séance', danger: true })) await remove('plannedSessions', [session.id])
      }}><Trash2 size={18} /> Supprimer</button>
    </Sheet>
  )
}

function DuplicateWeekSheet({ week, onClose, onDone }: { week: Week; onClose: () => void; onDone: (id: string) => void }) {
  const [percent, setPercent] = useState('0')
  const [target, setTarget] = useState<string | null>(null)
  const empty = useLiveQuery(() => emptyWeeksAfter(week), [week.id])
  if (!empty) return null
  const destination = target ?? empty[0]?.id ?? ''
  const value = Number(percent.replace(',', '.').replace('−', '-'))
  const valid = Number.isFinite(value) && Math.abs(value) <= 50
  return (
    <Sheet title="Dupliquer la semaine" onClose={onClose}>
      <label className="field">
        <span>Copier les séances vers</span>
        <select className="input" value={destination} onChange={(e) => setTarget(e.target.value)}>
          {empty.map((w) => <option key={w.id} value={w.id}>{w.name}{isTemplateWeek(w) ? '' : `, ${fmtWeek(w.startDate)}`} (vide)</option>)}
          <option value="">Une nouvelle semaine, à la fin</option>
        </select>
      </label>
      <div className="field">
        <span className="legend">Ajuster les charges prévues</span>
        <div className="wrap">
          {['-10', '0', '2,5', '5'].map((p) => <Chip key={p} on={percent === p} onClick={() => setPercent(p)}>{p === '0' ? 'Identiques' : `${p.startsWith('-') ? p.replace('-', '−') : `+${p}`} %`}</Chip>)}
        </div>
        <span className="muted small">Arrondies au demi-kilo.</span>
      </div>
      <button type="button" className="btn btn-primary" disabled={!valid} onClick={async () => {
        const copy = await duplicateWeek(week.id, value, destination || undefined)
        if (copy) onDone(copy.id)
      }}>Dupliquer la semaine</button>
    </Sheet>
  )
}