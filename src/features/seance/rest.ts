import { useEffect, useState, useSyncExternalStore } from 'react'

/**
 * Chrono de repos. On stocke l'heure de fin, pas un compteur : il reste juste
 * si l'écran se verrouille ou si l'application est rechargée.
 */
interface Rest { logId: string; end: number; total: number }
const KEY = 'meso-repos'
const subs = new Set<() => void>()

const read = (): Rest | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Rest | null
  } catch {
    return null
  }
}
let current = read()

function set(next: Rest | null) {
  current = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  subs.forEach((fn) => fn())
}
export const startRest = (logId: string, seconds: number) => set({ logId, end: Date.now() + seconds * 1000, total: seconds * 1000 })
export const stopRest = () => set(null)

/* ---------- Son ---------- */
let audio: AudioContext | null = null
let out: AudioNode | null = null

/**
 * Session audio « transient » (Safari 17 et plus) : les bips passent par-dessus la musique et la
 * baissent un instant au lieu de se mélanger dessous (review du 24/12 : trop faibles avec la musique).
 */
export function setAudioSession(type: 'transient' | 'playback' | 'auto') {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) try { session.type = type } catch { /* type refusé : on garde celui du navigateur */ }
}

/** À appeler pendant un geste : les navigateurs refusent le son sinon. */
export function unlockAudio() {
  try {
    setAudioSession('transient')
    audio ??= new AudioContext()
    if (!out) {
      // Compresseur : bips plus forts sans saturer.
      const comp = audio.createDynamicsCompressor()
      comp.threshold.value = -20
      comp.knee.value = 6
      comp.ratio.value = 8
      comp.attack.value = 0.002
      comp.release.value = 0.1
      const master = audio.createGain()
      master.gain.value = 1.6
      comp.connect(master).connect(audio.destination)
      out = comp
    }
    if (audio.state !== 'running') void audio.resume()
  } catch {
    audio = null
    out = null
  }
}
/**
 * Suite de bips : une fréquence par bip, `length` secondes chacun. Onde carrée adoucie, plus
 * perçante qu'une sinusoïde à volume égal, pour s'entendre en salle et par-dessus la musique.
 */
export function tones(freqs: number[], length = 0.22) {
  if (!audio || !out) return
  freqs.forEach((f, i) => {
    const t = audio!.currentTime + i * (length + 0.06)
    const osc = audio!.createOscillator()
    const tone = audio!.createBiquadFilter()
    const gain = audio!.createGain()
    osc.type = 'square'
    osc.frequency.value = f
    tone.type = 'lowpass'
    tone.frequency.value = f * 4
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.9, t + 0.01)
    gain.gain.setValueAtTime(0.9, t + length * 0.7)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(tone).connect(gain).connect(out!)
    osc.start(t)
    osc.stop(t + length + 0.02)
  })
}
const beep = () => tones([880, 880, 1175])

export function useRest(logId: string, sound: boolean) {
  const rest = useSyncExternalStore((fn) => { subs.add(fn); return () => void subs.delete(fn) }, () => current)
  const active = rest?.logId === logId ? rest : null
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    let signalled = Date.now() >= active.end
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (t >= active.end && !signalled) {
        signalled = true
        if (sound) beep()
        navigator.vibrate?.([200, 100, 200, 100, 400])
      }
      // Le message « Repos terminé » s'efface tout seul.
      if (t >= active.end + 15000) stopRest()
    }
    tick()
    const timer = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active, sound])
  if (!active) return null
  const left = Math.max(0, active.end - now)
  return { seconds: Math.ceil(left / 1000), ratio: Math.min(1, left / active.total) }
}

/**
 * Écran toujours allumé pendant une séance, un timer, le chronomètre ou une course.
 *
 * Sur iPhone (appli installée, iOS 18.4 et plus), le verrou d'écran (Wake Lock) n'est accordé qu'en
 * réponse à un toucher : demandé ailleurs (au chargement d'une page, au retour sur l'appli), il est
 * refusé. On le demande donc au toucher qui lance l'activité, puis à chaque toucher tant qu'il manque.
 * En plus, une vidéo muette en boucle, invisible, empêche la veille sur les versions plus anciennes.
 */
let video: HTMLVideoElement | null = null
let wanted = 0
let lock: WakeLockSentinel | null = null
let pending = false
let starting = false
type LockState = 'off' | 'asking' | 'held' | 'denied'
let lockState: LockState = 'off'
const lockSubs = new Set<() => void>()
const setLockState = (s: LockState) => { lockState = s; lockSubs.forEach((fn) => fn()) }
/** 'denied' : le téléphone a refusé (mode Économie d'énergie, par exemple). */
export const useLockState = () => useSyncExternalStore((fn) => (lockSubs.add(fn), () => void lockSubs.delete(fn)), () => lockState)

function wakeVideo(): HTMLVideoElement {
  if (video) return video
  video = document.createElement('video')
  video.src = `${import.meta.env.BASE_URL}wake.mp4`
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.setAttribute('playsinline', '')
  video.setAttribute('aria-hidden', 'true')
  Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0.01', pointerEvents: 'none', left: '0', bottom: '0' })
  document.body.appendChild(video)
  return video
}
const playVideo = () => void wakeVideo().play().catch(() => { /* refusée sans geste : le prochain toucher la relance */ })

/**
 * Demande le verrou d'écran. À appeler dans un toucher (bouton Démarrer, Lancer…) : c'est ce qui
 * permet à l'iPhone de l'accorder. Sans effet si l'écran est déjà tenu.
 */
export function keepScreenOn() {
  playVideo()
  if (!('wakeLock' in navigator) || pending || (lock && !lock.released) || document.visibilityState !== 'visible') return
  pending = true
  if (lockState !== 'denied') setLockState('asking')
  navigator.wakeLock.request('screen').then((next) => {
    pending = false
    if (wanted === 0 && !starting) { setLockState('off'); return void next.release() }
    lock = next
    setLockState('held')
    next.addEventListener('release', () => {
      if (lock === next) lock = null
      if (wanted > 0) setLockState('off')
    })
  }, () => {
    pending = false
    setLockState('denied')
  })
}
/** Un toucher vient de lancer une activité qui n'est pas encore affichée. */
export function startKeepingScreenOn() {
  starting = true
  setTimeout(() => { starting = false }, 3000)
  keepScreenOn()
}

/**
 * Safari n'accorde le droit de demander le verrou qu'à la fin du toucher (touchend, click) : un
 * pointerdown ne suffit pas. On écoute donc les trois.
 */
const TOUCH_EVENTS = ['pointerdown', 'touchend', 'click'] as const
const onTouch = () => { if (wanted > 0) keepScreenOn() }
const onVisible = () => {
  if (wanted === 0 || document.visibilityState !== 'visible') return
  playVideo()
  keepScreenOn() // peut être refusé hors toucher : le prochain toucher le redemande
}

/** Garde l'écran allumé tant que `on`. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    if (++wanted === 1) {
      for (const ev of TOUCH_EVENTS) document.addEventListener(ev, onTouch, true)
      document.addEventListener('visibilitychange', onVisible)
    }
    keepScreenOn()
    return () => {
      if (--wanted > 0) return
      for (const ev of TOUCH_EVENTS) document.removeEventListener(ev, onTouch, true)
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
      lock = null
      video?.pause()
      setLockState('off')
    }
  }, [on])
}

/** Bandeau affiché quand l'écran risque de se mettre en veille. */
export function screenWarning(state: LockState): string | null {
  if (!('wakeLock' in navigator)) return null
  if (state === 'denied') return 'Le téléphone refuse de garder l’écran allumé (mode Économie d’énergie ?). Touche l’écran pour réessayer, ou règle Verrouillage auto sur Jamais pendant la séance.'
  if (state === 'off') return 'Touche l’écran une fois pour qu’il reste allumé.'
  return null
}