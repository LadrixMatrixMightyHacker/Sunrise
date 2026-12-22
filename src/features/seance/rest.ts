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
/** À appeler pendant un geste : les navigateurs refusent le son sinon. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') void audio.resume()
  } catch {
    audio = null
  }
}
/** Suite de bips : une fréquence par bip, `length` secondes chacun. */
export function tones(freqs: number[], length = 0.22) {
  if (!audio) return
  freqs.forEach((f, i) => {
    const t = audio!.currentTime + i * (length + 0.06)
    const osc = audio!.createOscillator()
    const gain = audio!.createGain()
    osc.frequency.value = f
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain).connect(audio!.destination)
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
 * Vidéo muette en boucle, invisible : sur iPhone, une appli web installée sur l'écran d'accueil
 * n'obtient pas toujours le verrou d'écran (Wake Lock), mais une vidéo en lecture empêche la veille.
 * Elle est lancée au premier geste (unlockAudio) puis suit les écrans qui doivent rester allumés.
 */
let video: HTMLVideoElement | null = null
let wanted = 0
function wakeVideo(): HTMLVideoElement {
  if (video) return video
  video = document.createElement('video')
  video.src = `${import.meta.env.BASE_URL}wake.mp4`
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.setAttribute('playsinline', '')
  video.setAttribute('aria-hidden', 'true')
  Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none', left: '0', bottom: '0' })
  document.body.appendChild(video)
  return video
}
const playVideo = () => void wakeVideo().play().catch(() => { /* refusée sans geste : le prochain geste la relance */ })

/** À appeler dans un geste (toucher) : lance la vidéo anti-veille si un écran en a besoin. */
export function primeWakeLock() {
  if (wanted > 0) playVideo()
}

/** Garde l'écran allumé tant que `on` : verrou d'écran natif, redemandé s'il saute, plus la vidéo. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    wanted++
    playVideo()
    let lock: WakeLockSentinel | null = null
    let alive = true
    const ask = async () => {
      if (document.visibilityState !== 'visible') return
      if (video?.paused) playVideo()
      if (!('wakeLock' in navigator) || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (!alive) return void next.release()
        lock = next
        next.addEventListener('release', () => { if (alive) setTimeout(() => void ask(), 1000) })
      } catch {
        /* Batterie faible ou refus : la vidéo prend le relais. */
      }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    document.addEventListener('pointerdown', primeWakeLock)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', ask)
      document.removeEventListener('pointerdown', primeWakeLock)
      void lock?.release()
      if (--wanted === 0) video?.pause()
    }
  }, [on])
}