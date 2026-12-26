import { Flag, MapPin, Pause, Play, Square, TriangleAlert } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { create, createMany, uid } from '../../db/repo'
import { isoDate } from '../../domain/dates'
import { cleanTrack, currentPace, GAP, runStats, thin, type Fix } from '../../domain/gps'
import { formatLength, formatNumber, formatTime } from '../../domain/metrics'
import { confirmAsk, Chip, Page } from '../../ui'
import { useLibrary } from '../../ui/data'
import { screenWarning, startKeepingScreenOn, useLockState, useWakeLock } from '../seance/rest'
import { RouteTrace } from './RouteTrace'

/**
 * Course suivie au GPS. Tout est écrit au fil de l'eau (localStorage) : un rechargement ou une
 * mise en veille ne perdent rien de ce qui a été reçu. Limite d'une PWA : sur iPhone, la position
 * s'arrête quand l'écran se verrouille ; la reprise est reliée en ligne droite et signalée.
 */
interface Run { exerciseId: string; startedAt: number; pausedAt: number | null; pausedTotal: number; fixes: Fix[] }
const KEY = 'sunrise-course'
const subs = new Set<() => void>()
let current: Run | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Run | null } catch { return null } })()
function save(next: Run | null) {
  current = next
  try { if (next) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY) } catch { /* mémoire seulement */ }
  subs.forEach((fn) => fn())
}
const useRun = () => useSyncExternalStore((fn) => (subs.add(fn), () => void subs.delete(fn)), () => current)

/** Distance lisible : en mètres sous 1 km (« 350 m »), puis en km avec deux décimales. */
const dist = (m: number): [string, string] => (m < 1000 ? [formatNumber(Math.round(m)), 'm'] : [formatNumber(m / 1000, 2), 'km'])
const distText = (m: number) => dist(m).join(' ')

export function RunPage() {
  const nav = useNavigate()
  const library = useLibrary()
  const run = useRun()
  const [type, setType] = useState('ex-endurance')
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const active = !!run && !run.pausedAt
  useWakeLock(!!run)
  const lockState = useLockState()

  useEffect(() => {
    if (!active) return
    if (!('geolocation' in navigator)) { setError('Ce navigateur ne donne pas accès à la position.'); return }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setError('')
        const r = current
        if (!r || r.pausedAt) return
        save({ ...r, fixes: [...r.fixes, [p.coords.latitude, p.coords.longitude, p.timestamp || Date.now(), p.coords.accuracy]] })
      },
      (e) => setError(e.code === e.PERMISSION_DENIED
        ? 'Position refusée. Autorise la localisation pour Sunrise dans les réglages du téléphone (Safari > Position).'
        : 'Position indisponible pour l’instant. Reste à découvert, le signal revient en général en quelques secondes.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    )
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { navigator.geolocation.clearWatch(id); clearInterval(tick) }
  }, [active])

  if (!library) return null
  const types = library.exercises.filter((e) => e.categoryId === 'cat-course' || e.id === 'ex-vtt')

  if (!run) {
    return (
      <Page title="Course" back="/">
        <section className="card">
          <h2>Type de sortie</h2>
          <div className="wrap">{types.map((e) => <Chip key={e.id} on={type === e.id} onClick={() => setType(e.id)}>{e.name}</Chip>)}</div>
        </section>
        <p className="banner"><TriangleAlert size={18} />Garde l’écran allumé pendant la course : sur iPhone, une appli web ne reçoit plus la position écran verrouillé. Sunrise garde l’écran allumé et signale toute coupure.</p>
        <button type="button" className="btn btn-primary validate" onClick={() => { startKeepingScreenOn(); save({ exerciseId: type, startedAt: Date.now(), pausedAt: null, pausedTotal: 0, fixes: [] }) }}><Play size={20} /> Démarrer la course</button>
      </Page>
    )
  }

  const track = cleanTrack(run.fixes)
  const stats = runStats(track)
  const moving = ((run.pausedAt ?? now) - run.startedAt - run.pausedTotal) / 1000
  const avg = stats.distance > 50 ? (moving / stats.distance) * 1000 : null
  const pace = active ? currentPace(track, now) : null
  const lastFix = run.fixes.at(-1)
  const silent = active && (!lastFix || now - lastFix[2] > GAP)
  const exercise = library.byId.get(run.exerciseId)

  const finish = async () => {
    if (!(await confirmAsk({ title: 'Terminer la course ?', text: `${distText(stats.distance)} en ${formatTime(Math.round(moving))}. La course sera ajoutée à l’historique.`, confirm: 'Terminer et enregistrer' }))) return
    const end = run.pausedAt ?? Date.now()
    const itemId = uid()
    const setId = uid()
    const distance = Math.round(stats.distance)
    const duration = Math.round(moving)
    const actual = { distance, duration, ...(distance > 0 ? { pace: Math.round((duration / distance) * 1000) } : {}) }
    const log = await create('sessionLogs', {
      plannedSessionId: null, name: exercise?.name ?? 'Course', date: isoDate(new Date(run.startedAt)), startedAt: run.startedAt, finishedAt: end,
      items: [{ id: itemId, exerciseId: run.exerciseId, fields: ['duration', 'distance', 'pace'], rest: null, note: '', sets: [{ id: setId, target: {} }] }],
      track: thin(track),
    })
    await createMany('setLogs', [{ sessionLogId: log.id, itemId, exerciseId: run.exerciseId, index: 0, date: log.date, target: {}, actual, done: true, doneAt: end, extra: false }])
    save(null)
    nav(`/historique/${log.id}`, { replace: true })
  }

  return (
    <Page title={exercise?.name ?? 'Course'} back="/">
      <div className="run-main">
        <div className="run-big"><strong className="num">{dist(stats.distance)[0]}</strong><span>{dist(stats.distance)[1]}</span></div>
        <div className="figures">
          <div className="figure"><b className="num">{formatTime(Math.round(moving))}</b><span>Temps</span></div>
          <div className="figure"><b className="num">{pace ? formatTime(Math.round(pace)) : '–'}</b><span>Allure /km</span></div>
          <div className="figure"><b className="num">{avg ? formatTime(Math.round(avg)) : '–'}</b><span>Moyenne /km</span></div>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {screenWarning(lockState) && <p className="banner"><TriangleAlert size={18} />{screenWarning(lockState)}</p>}
      {!error && silent && <p className="banner"><MapPin size={18} />En attente du signal GPS…</p>}
      {stats.gaps > 0 && <p className="banner"><TriangleAlert size={18} />{stats.gaps} coupure{stats.gaps > 1 ? 's' : ''} du GPS (écran verrouillé ?) : reliée{stats.gaps > 1 ? 's' : ''} en ligne droite.</p>}
      {track.length > 1 && <section className="card"><RouteTrace track={track} /></section>}
      {stats.splits.length > 0 && (
        <section className="card">
          <h2><Flag size={18} /> Kilomètres</h2>
          <table><tbody>{stats.splits.map((s) => <tr key={s.km}><td>Km {s.km}</td><td className="num">{formatTime(s.seconds)}</td></tr>)}</tbody></table>
        </section>
      )}
      <div className="dock run-dock">
        {active
          ? <button type="button" className="btn" onClick={() => save({ ...run, pausedAt: Date.now() })}><Pause size={20} /> Pause</button>
          : <button type="button" className="btn" onClick={() => { startKeepingScreenOn(); save({ ...run, pausedAt: null, pausedTotal: run.pausedTotal + Date.now() - run.pausedAt! }) }}><Play size={20} /> Reprendre</button>}
        <button type="button" className="btn btn-primary" onClick={finish}><Square size={18} /> Terminer</button>
      </div>
      {run.pausedTotal > 0 && <p className="muted small">Durée totale depuis le départ : {formatLength(Date.now() - run.startedAt)}, pauses comprises.</p>}
      <button type="button" className="btn btn-quiet btn-danger" onClick={async () => {
        if (await confirmAsk({ title: 'Abandonner la course ?', text: 'Rien ne sera enregistré.', confirm: 'Abandonner', danger: true })) { save(null); nav('/') }
      }}>Abandonner</button>
    </Page>
  )
}
