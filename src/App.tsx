import { CalendarDays, ChartLine, Play } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { ExercisePage } from './features/exercices/ExercisePage'
import { LibraryPage } from './features/exercices/LibraryPage'
import { ExercisesPage } from './features/analyse/ExercisesPage'
import { TrackingPage } from './features/analyse/TrackingPage'
import { LogPage } from './features/historique/LogPage'
import { MesoPage } from './features/programme/MesoPage'
import { ProgramPage } from './features/programme/ProgramPage'
import { SessionEditor } from './features/programme/SessionEditor'
import { WeekPage } from './features/programme/WeekPage'
import { SettingsPage } from './features/reglages/SettingsPage'
import { SessionPage } from './features/seance/SessionPage'
import { TodayPage } from './features/seance/TodayPage'
import { StopwatchPage, TimerPage } from './features/timer/TimerPage'
import { TimerRun } from './features/timer/TimerRun'
import { RunPage } from './features/course/RunPage'
import { ConfirmHost } from './ui'
import { useSettings } from './ui/data'
import { useWakeLock } from './features/seance/rest'

// Les graphiques pèsent lourd : chargés à la demande, mais mis en cache pour le hors-ligne.
const AnalysisPage = lazy(() => import('./features/analyse/AnalysisPage'))
const WeightPage = lazy(() => import('./features/poids/WeightPage'))

// Exercices vit dans Programme, l'historique dans Analyse > Suivi : `also` allume l'onglet sur ces adresses.
const TABS = [
  // Le timer se lance depuis Séance, qui reste allumé sur ses pages.
  { to: '/', label: 'Séance', Icon: Play, also: ['/timer'] as string[] },
  { to: '/programme', label: 'Programme', Icon: CalendarDays, also: ['/programme'] },
  { to: '/analyse', label: 'Analyse', Icon: ChartLine, also: ['/analyse', '/historique/'] },
]

function Shell() {
  const { pathname } = useLocation()
  // Pendant une séance, le bas de l'écran est réservé au chrono.
  const inSession = pathname.startsWith('/seance/') || pathname === '/timer/run' || pathname === '/course'
  // Écran allumé tant que l'appli est ouverte, sauf si on le coupe dans Réglages.
  useWakeLock(useSettings().keepAwake !== false)
  useEffect(() => {
    // Accolades nécessaires : les navigateurs récents renvoient une promesse, que React refuserait.
    void window.scrollTo(0, 0)
  }, [pathname])
  return (
    <>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/seance/:logId" element={<SessionPage />} />
          <Route path="/programme" element={<ProgramPage />} />
          <Route path="/programme/annee" element={<Navigate to="/programme" replace />} />
          <Route path="/programme/cycle/:id" element={<MesoPage />} />
          <Route path="/programme/semaine/:id" element={<WeekPage />} />
          <Route path="/programme/seance/:id" element={<SessionEditor />} />
          <Route path="/programme/exercices" element={<LibraryPage />} />
          <Route path="/programme/exercices/:id" element={<ExercisePage />} />
          <Route path="/exercices" element={<Navigate to="/programme/exercices" replace />} />
          <Route path="/analyse/suivi" element={<TrackingPage />} />
          <Route path="/analyse/exercices" element={<ExercisesPage />} />
          <Route path="/analyse/historique" element={<Navigate to="/analyse/suivi" replace />} />
          <Route path="/historique" element={<Navigate to="/analyse/suivi" replace />} />
          <Route path="/historique/:logId" element={<LogPage />} />
          <Route path="/analyse" element={<AnalysisPage />} />
          <Route path="/analyse/poids" element={<WeightPage />} />
          <Route path="/course" element={<RunPage />} />
          <Route path="/timer" element={<TimerPage />} />
          <Route path="/timer/chrono" element={<StopwatchPage />} />
          <Route path="/timer/run" element={<TimerRun />} />
          <Route path="/reglages" element={<SettingsPage />} />
          <Route path="*" element={<TodayPage />} />
        </Routes>
      </Suspense>
      {!inSession && (
        <>
          <UpdateBanner />
          <nav className="tabs" aria-label="Navigation principale">
            {TABS.map(({ to, label, Icon, also }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive || also.some((p) => pathname.startsWith(p)) ? 'active' : '')}>
                <span><Icon size={20} /></span>{label}
              </NavLink>
            ))}
          </nav>
        </>
      )}
    </>
  )
}

/** Un timer, un chrono, une course ou un repos en cours : pas de rechargement surprise. */
function activityRunning(): boolean {
  try {
    return ['sunrise-timer', 'sunrise-course', 'meso-repos'].some((k) => localStorage.getItem(k)) ||
      !!JSON.parse(localStorage.getItem('sunrise-chrono') ?? 'null')?.startedAt && !JSON.parse(localStorage.getItem('sunrise-chrono')!).pausedAt
  } catch {
    return false
  }
}

function UpdateBanner() {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({
    // Cherche aussi une nouvelle version au retour sur l'appli et toutes les heures, sans devoir la fermer.
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => navigator.onLine && void registration.update().catch(() => {})
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      setInterval(check, 60 * 60 * 1000)
    },
  })
  const { pathname } = useLocation()
  // Appliquée d'elle-même dès que rien n'est en cours (review du 24/12 : le bandeau passait inaperçu) ;
  // pendant une séance, un timer ou une course, on attend et on propose le bouton.
  const busy = pathname.startsWith('/seance/') || pathname === '/timer/run' || pathname === '/course' || activityRunning()
  useEffect(() => {
    if (ready && !busy) void updateServiceWorker(true)
  }, [ready, busy, updateServiceWorker])
  if (!ready) return null
  return (
    <div className="update">
      <span className="grow">Nouvelle version disponible.</span>
      <button type="button" className="btn btn-primary" onClick={() => updateServiceWorker(true)}>Mettre à jour</button>
    </div>
  )
}

/** Dernier recours : jamais d'écran blanc, et les saisies déjà faites sont en base. */
class Rescue extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page" style={{ paddingTop: 64 }}>
        <h1>L’affichage a rencontré un problème</h1>
        <p>Tes séries déjà saisies sont enregistrées sur l’appareil.</p>
        <button type="button" className="btn btn-primary" onClick={() => { location.hash = '#/'; location.reload() }}>Relancer l’application</button>
      </main>
    )
  }
}

export const App = () => (
  <Rescue>
    <HashRouter>
      <Shell />
      <ConfirmHost />
    </HashRouter>
  </Rescue>
)