import { Check, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { playTrack, primeTrack, stopTrack } from './track'
import { Link, useNavigate } from 'react-router'
import { clock, PHASE_LABELS } from '../../domain/timer'
import { useSettings } from '../../ui/data'
import { screenWarning, tones, unlockAudio, useLockState, useWakeLock } from '../seance/rest'
import { pauseRun, resumeRun, run, runState, skip, stopRun, useNow, validateStep } from './store'

/** Écran du timer fractionné : couleur de phase prise dans la charte (rouge effort, graphite repos). */
export function TimerRun() {
  const nav = useNavigate()
  const r = run.use()
  const { restSound, lockSound } = useSettings()
  const now = useNow(!!r && !r.pausedAt)
  const state = r ? runState(r, now) : null
  useWakeLock(!!state && !state.done)
  const lockState = useLockState()

  // Bande-son écran verrouillé (Réglages) : refaite à chaque pause, reprise, saut ou « Fait ».
  const track = !!lockSound && restSound && !!r && !!state && !state.paused && !state.waiting && !state.done
  useEffect(() => {
    if (!track || !r) return
    playTrack(r.phases, state!.elapsed)
    return () => stopTrack()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, r?.startedAt, r?.pausedTotal])

  // Signaux : 3 bips courts avant chaque changement, un bip long au départ d'un effort, une fanfare à la fin.
  const last = useRef<{ index: number; second: number } | null>(null)
  useEffect(() => {
    if (!r || !state || state.paused) return
    const beep = restSound && !track
    const second = Math.ceil(state.left)
    const prev = last.current
    last.current = { index: state.index, second }
    if (!prev) return
    if (state.done && prev.index !== -1) {
      last.current = { index: -1, second: 0 }
      if (beep) tones([880, 1047, 1319], 0.3)
      navigator.vibrate?.([300, 100, 300, 100, 600])
      return
    }
    if (state.index !== prev.index) {
      const work = r.phases[state.index]?.kind === 'work'
      if (beep) tones(work ? [1319] : [660], work ? 0.5 : 0.35)
      navigator.vibrate?.(work ? [400] : [150, 80, 150])
    } else if (!state.waiting && second !== prev.second && second <= 3 && second >= 1) {
      if (beep) tones([880], 0.12)
    }
  })

  if (!r || !state) {
    return (
      <main className="page" style={{ paddingTop: 64 }}>
        <h1>Aucun timer en cours</h1>
        <Link to="/timer" className="btn btn-primary">Choisir un timer</Link>
      </main>
    )
  }
  const phase = r.phases[state.index]!
  const next = r.phases[state.index + 1]
  const rounds = Math.max(...r.phases.map((p) => p.round))
  const cycles = Math.max(...r.phases.map((p) => p.cycle))
  const close = () => { stopRun(); nav('/timer') }

  return (
    <main className="timer-run" data-phase={state.done ? 'done' : phase.kind}>
      <header className="timer-head">
        <span className="grow cut">{r.name}</span>
        <span className="num">{clock(state.total - state.elapsed)}</span>
        <button type="button" className="icon-btn" aria-label="Arrêter le timer" onClick={close}><X size={24} /></button>
      </header>
      {!state.done && screenWarning(lockState) && <p className="timer-warning">{screenWarning(lockState)}</p>}
      <div className="timer-main">
        <p className="timer-phase">{state.done ? 'Terminé' : phase.label}</p>
        {!state.done && phase.kind === 'work' && phase.label !== PHASE_LABELS.work && <p className="timer-sub">Effort</p>}
        {state.waiting
          ? <button type="button" className="timer-done" onClick={() => { unlockAudio(); primeTrack(); validateStep() }}><Check size={40} /> Fait</button>
          : <strong className="timer-count num" aria-live="off">{state.done ? clock(state.total) : clock(state.left)}</strong>}
        <p className="timer-sub">{state.done ? 'Bravo, séance de timer terminée.' : state.waiting ? `Touche « Fait » pour lancer ${next ? `: ${next.label}${next.manual ? '' : ` ${clock(next.seconds)}`}` : 'la fin'}` : next ? `Ensuite : ${next.label}${next.manual ? ' (à valider)' : ` ${clock(next.seconds)}`}` : 'Dernière phase'}</p>
      </div>
      <div className="timer-figures num">
        <div><b>{phase.round}/{rounds}</b><span>Round</span></div>
        {cycles > 1 && <div><b>{phase.cycle}/{cycles}</b><span>Cycle</span></div>}
        <div><b>{Math.round((state.elapsed / state.total) * 100)} %</b><span>Fait</span></div>
      </div>
      <div className="timer-bar"><i style={{ width: `${Math.min(100, (state.elapsed / state.total) * 100)}%` }} /></div>
      <div className="timer-actions">
        <button type="button" className="icon-btn timer-small" aria-label="Revenir au début de la phase" onClick={() => skip(true)} disabled={state.done}><SkipBack size={26} /></button>
        {state.done
          ? <button type="button" className="timer-play" onClick={close} aria-label="Fermer"><X size={36} /></button>
          : state.waiting
            ? <button type="button" className="timer-play" onClick={() => { unlockAudio(); primeTrack(); validateStep() }} aria-label="Fait"><Check size={36} /></button>
          : state.paused
            ? <button type="button" className="timer-play" onClick={() => { unlockAudio(); primeTrack(); resumeRun() }} aria-label="Reprendre"><Play size={36} /></button>
            : <button type="button" className="timer-play" onClick={pauseRun} aria-label="Pause"><Pause size={36} /></button>}
        <button type="button" className="icon-btn timer-small" aria-label="Phase suivante" onClick={() => validateStep()} disabled={state.done}><SkipForward size={26} /></button>
      </div>
    </main>
  )
}
