import { ChevronRight, Plus } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { addSession, copyMesocycle, createMesocycle, sessionsOf, weeksOf } from '../../db/program'
import { alive } from '../../db/repo'
import { addDays, fmtShort, fmtWeek, isoDate, mondayOf } from '../../domain/dates'
import type { Mesocycle, Week } from '../../domain/types'
import { Empty, Page, Sheet, Stepper, SubNav } from '../../ui'
import { YearGantt } from './YearGantt'

export const ProgramNav = () => <SubNav label="Vue du programme" links={[{ to: '/programme', label: 'Planning' }, { to: '/programme/exercices', label: 'Exercices' }]} />

export function WeekRows({ weeks, template }: { weeks: Week[]; template?: boolean }) {
  const current = mondayOf(isoDate())
  const counts = useLiveQuery(async () => {
    const map = new Map<string, number>()
    for (const s of alive(await db.plannedSessions.toArray())) if (s.weekId) map.set(s.weekId, (map.get(s.weekId) ?? 0) + 1)
    return map
  }, [])
  return (
    <div className="list">
      {weeks.map((w) => {
        const n = counts?.get(w.id) ?? 0
        return (
          <Link key={w.id} to={`/programme/semaine/${w.id}`} className="item">
            <span className="grow">
              <span style={{ display: 'block', fontWeight: 600 }}>{w.name}{w.deload && !/d[ée]charge/i.test(w.name) && <span className="badge" style={{ marginLeft: 8 }}>Décharge</span>}</span>
              <span className="muted small">{template ? '' : `${fmtWeek(w.startDate)}, `}{n ? `${n} séance${n > 1 ? 's' : ''}` : 'vide'}</span>
            </span>
            {!template && w.startDate === current && <span className="badge">En cours</span>}
            <ChevronRight size={20} className="muted" />
          </Link>
        )
      })}
    </div>
  )
}

function CycleRows({ rows }: { rows: { meso: Mesocycle; weeks: Week[] }[] }) {
  const current = mondayOf(isoDate())
  return (
    <div className="list">
      {rows.map(({ meso, weeks }) => {
        const last = weeks.at(-1)
        const index = weeks.findIndex((w) => w.startDate === current)
        return (
          <Link key={meso.id} to={`/programme/cycle/${meso.id}`} className="item">
            <span className="grow">
              <span style={{ display: 'block', fontWeight: 600 }}>{meso.name}</span>
              <span className="muted small">
                {last ? `${fmtShort(weeks[0]!.startDate)} – ${fmtShort(addDays(last.startDate, 6))}, ${weeks.length} semaine${weeks.length > 1 ? 's' : ''}` : 'Aucune semaine'}
              </span>
            </span>
            {index >= 0 && <span className="badge">Semaine {index + 1}/{weeks.length}</span>}
            <ChevronRight size={20} className="muted" />
          </Link>
        )
      })}
    </div>
  )
}

export function ProgramPage() {
  const nav = useNavigate()
  const [creating, setCreating] = useState(false)
  const [showPast, setShowPast] = useState(false)
  const data = useLiveQuery(async () => {
    const all = alive(await db.mesocycles.toArray())
    const mesos = all.filter((m) => !m.template)
    const rows = await Promise.all(mesos.map(async (m) => ({ meso: m, weeks: await weeksOf(m.id) })))
    const current = mondayOf(isoDate())
    const week = rows.flatMap((r) => r.weeks.map((w, i) => ({ meso: r.meso, week: w, index: i + 1, count: r.weeks.length }))).find((x) => x.week.startDate === current)
    const planned = week ? await sessionsOf(week.week.id) : []
    const logged = new Set(alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).map((l) => l.plannedSessionId))
    // En cours, puis à venir du plus proche au plus lointain (sans semaine : à remplir), puis passés du plus récent au plus ancien.
    const begin = (r: (typeof rows)[number]) => r.weeks[0]?.startDate ?? '9999'
    const isPast = (r: (typeof rows)[number]) => !!r.weeks.length && r.weeks.at(-1)!.startDate < current
    rows.sort((a, b) => begin(a).localeCompare(begin(b)))
    return {
      rows: rows.filter((r) => !isPast(r)),
      past: rows.filter(isPast).reverse(),
      now: week && { ...week, planned: planned.length, done: planned.filter((s) => logged.has(s.id)).length },
      models: await Promise.all(all.filter((m) => m.template).sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(async (m) => ({ meso: m, weeks: (await weeksOf(m.id)).length }))),
      loose: (await weeksOf(null)).reverse(),
      templates: alive(await db.plannedSessions.toArray()).filter((s) => !s.weekId).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    }
  }, [])
  if (!data) return null
  const { rows, past, now, loose, templates, models } = data

  return (
    <Page brand title="Programme">
      <ProgramNav />
      {!rows.length && !past.length && !loose.length ? (
        <Empty title="Aucune programmation pour l’instant">
          <p>Planifie un cycle : ses semaines se remplissent ensuite une à une, décharges comprises.</p>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>Créer un cycle</button>
        </Empty>
      ) : (
        <>
          {now && (
            <div className="list">
              <Link to={`/programme/semaine/${now.week.id}`} className="item">
                <span className="grow">
                  <span style={{ display: 'block', fontWeight: 700 }}>Cette semaine</span>
                  <span className="muted small">{now.meso.name}, semaine {now.index}/{now.count}, {fmtWeek(now.week.startDate)}</span>
                </span>
                {now.planned > 0 && <span className="badge num">{now.done}/{now.planned} faites</span>}
                <ChevronRight size={20} className="muted" />
              </Link>
            </div>
          )}
          <YearGantt />
          <div className="section-head">
            <h2>Cycles</h2>
            <button type="button" className="btn" onClick={() => setCreating(true)}><Plus size={18} /> Cycle</button>
          </div>
          {rows.length > 0 && <CycleRows rows={rows} />}
          {!rows.length && <p className="muted">{past.length ? 'Aucun cycle en cours ou à venir.' : 'Un cycle regroupe plusieurs semaines autour d’un objectif.'}</p>}
          {showPast && <CycleRows rows={past} />}
          {past.length > 0 && <button type="button" className="btn btn-quiet" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>{showPast ? 'Masquer les cycles passés' : `Voir les cycles passés (${past.length})`}</button>}

          <div className="section-head">
            <h2>Modèles de cycle</h2>
          </div>
          {models.length > 0 ? (
            <div className="list">
              {models.map(({ meso, weeks }) => (
                <Link key={meso.id} to={`/programme/cycle/${meso.id}`} className="item">
                  <span className="grow">
                    <span style={{ display: 'block', fontWeight: 600 }}>{meso.name}</span>
                    <span className="muted small">{weeks} semaine{weeks > 1 ? 's' : ''}{meso.goal ? ` · ${meso.goal}` : ''}</span>
                  </span>
                  <ChevronRight size={20} className="muted" />
                </Link>
              ))}
            </div>
          ) : <p className="muted">Depuis un cycle, « Enregistrer comme modèle » le garde ici pour le relancer plus tard à une autre date.</p>}

          {loose.length > 0 && (
            <>
              <div className="section-head"><h2>Semaines à ranger</h2></div>
              <p className="muted small">Les semaines hors cycle n’existent plus. Ouvre chacune pour la ranger dans un cycle : ses séances la suivent.</p>
              <WeekRows weeks={loose} />
            </>
          )}
        </>
      )}

      <div className="section-head">
        <h2>Modèles de séance</h2>
        <button type="button" className="btn" onClick={async () => nav(`/programme/seance/${(await addSession(null, 0, 'Nouveau modèle')).id}`)}><Plus size={18} /> Modèle</button>
      </div>
      {templates.length > 0 ? (
        <div className="list">
          {templates.map((t) => (
            <Link key={t.id} to={`/programme/seance/${t.id}`} className="item">
              <span className="grow">
                <span style={{ display: 'block', fontWeight: 600 }}>{t.name}</span>
                <span className="muted small">{t.items.length} exercice{t.items.length > 1 ? 's' : ''}</span>
              </span>
              <ChevronRight size={20} className="muted" />
            </Link>
          ))}
        </div>
      ) : <p className="muted">Un modèle se réutilise dans n’importe quelle semaine. Tu peux aussi en créer un depuis une séance existante.</p>}
      {creating && <MesoForm models={models.map((m) => m.meso)} onClose={() => setCreating(false)} onDone={(id) => nav(`/programme/cycle/${id}`)} />}
    </Page>
  )
}

/** Nouveau cycle, vide ou à partir d'un modèle (`models`, ou `fixed` depuis la page du modèle). */
export function MesoForm({ models = [], fixed, onClose, onDone }: { models?: Mesocycle[]; fixed?: Mesocycle; onClose: () => void; onDone: (id: string) => void }) {
  const [model, setModel] = useState(fixed?.id ?? '')
  const [name, setName] = useState(fixed ? fixed.name.replace(/ \(modèle\)$/, '') : '')
  const [goal, setGoal] = useState('')
  const [start, setStart] = useState(mondayOf(isoDate()))
  const [count, setCount] = useState(4)
  return (
    <Sheet title={fixed ? 'Utiliser ce modèle' : 'Nouveau cycle'} onClose={onClose}>
      {!fixed && models.length > 0 && (
        <label className="field"><span>Partir de</span>
          <select className="input" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Cycle vide</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      )}
      <label className="field"><span>Nom</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Force, bloc 1" /></label>
      {!model && <label className="field"><span>Objectif (optionnel)</span><input className="input" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex. +5 kg au squat" /></label>}
      <label className="field"><span>Début (ramené au lundi)</span><input className="input" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></label>
      {model
        ? <p className="muted small">Semaines, séances et charges du modèle sont copiées ; le modèle ne change pas.</p>
        : <div className="row"><span className="grow">Nombre de semaines</span><Stepper label="Nombre de semaines" value={count} max={24} onChange={setCount} /></div>}
      <button type="button" className="btn btn-primary" onClick={async () => onDone(model
        ? (await copyMesocycle(model, name.trim() || 'Cycle', start))!.id
        : (await createMesocycle(name.trim() || 'Cycle', goal.trim(), start, count)).id)}>Créer le cycle</button>
    </Sheet>
  )
}