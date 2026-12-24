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
 * Session audio de l'iPhone (Safari 17 et plus) :
 * - « ambient » au repos quand la vidéo de secours tourne (voir keepScreenOn) : son piste silencieuse
 *   se mélange à la musique sans la couper ;
 * - « transient » le temps d'un bip : il passe par-dessus la musique et la baisse un instant
 *   (review du 24/12 : trop faibles avec la musique) ;
 * - « playback » pendant la bande-son écran verrouillé du timer.
 */
type SessionType = 'transient' | 'playback' | 'ambient' | 'auto'
let held: SessionType | null = null
const applySession = (type: SessionType) => {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) try { session.type = type } catch { /* type refusé : on garde celui du navigateur */ }
}
const baseSession = (): SessionType => held ?? (video && !video.paused ? 'ambient' : 'auto')
/** Fixe la session (« playback » pendant la bande-son), ou revient au réglage de base avec null. */
export function setAudioSession(type: 'playback' | null) {
  held = type
  applySession(baseSession())
}
let beepUntil = 0
let videoPausedForBeep = false
let beepTimer: ReturnType<typeof setTimeout> | undefined

/** À appeler pendant un geste : les navigateurs refusent le son sinon. */
export function unlockAudio() {
  try {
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
  if (!held) {
    // Le temps des bips, la musique baisse ; elle remonte juste après. La vidéo de secours (session
    // « ambient ») est mise en pause pendant ce temps : changer de session pendant qu'elle tourne
    // rendait les bips muets sur iPhone quand la musique jouait. Une seconde de pause ne laisse pas
    // à l'écran le temps de s'éteindre.
    if (video && !video.paused) { videoPausedForBeep = true; video.pause() }
    applySession('transient')
    beepUntil = Math.max(beepUntil, Date.now() + freqs.length * (length + 0.06) * 1000 + 400)
    clearTimeout(beepTimer)
    beepTimer = setTimeout(() => {
      if (held) return
      if (videoPausedForBeep) {
        videoPausedForBeep = false
        if (wanted > 0 && video) { applySession('ambient'); void video.play().catch((e: unknown) => { wakeDiag.lastError = `vidéo : ${errText(e)}`; bump() }) }
        else applySession(baseSession())
      } else applySession(baseSession())
    }, beepUntil - Date.now())
  }
  // iOS peut suspendre le son (appel, autre appli audio) : on le relance avant de biper.
  if (audio.state !== 'running') void audio.resume().catch(() => {})
  wakeDiag.lastBeep = `${new Date().toLocaleTimeString('fr-FR')}, son ${audio.state}`
  freqs.forEach((f, i) => {
    const t = audio!.currentTime + 0.03 + i * (length + 0.06)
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
 * Écran toujours allumé : tant que l'appli est ouverte (réglage « Écran toujours allumé », review du
 * 24/12), et en tout cas pendant une séance, un timer, le chronomètre ou une course.
 *
 * Deux moyens :
 * - le verrou d'écran (Wake Lock), sur Android et sur iPhone à partir d'iOS 18.4. Dans l'appli
 *   installée sur l'écran d'accueil, il ne marche pas avant iOS 18.4 (bugs.webkit.org/254545) : le
 *   téléphone l'accorde mais se met quand même en veille ;
 * - sinon, une petite vidéo de secours. Safari ne garde l'écran allumé que pour une vidéo qui a une
 *   piste son, n'est pas muette et ne boucle pas (HTMLMediaElement::shouldDisableSleep dans WebKit).
 *   Elle a donc une piste son silencieuse, et on la ramène au début avant la fin au lieu de la faire
 *   boucler. La session audio « ambient » évite qu'elle coupe la musique.
 * Les deux ne s'obtiennent qu'en réponse à un toucher : on les redemande à chaque toucher tant
 * qu'ils manquent. L'état est affiché dans Réglages > Écran toujours allumé > Diagnostic.
 */
let video: HTMLVideoElement | null = null
let wanted = 0
let lock: WakeLockSentinel | null = null
let pending = 0
let starting = false
type LockState = 'off' | 'asking' | 'held' | 'denied'
let lockState: LockState = 'off'
const lockSubs = new Set<() => void>()

/** Journal lisible dans Réglages > Écran toujours allumé. */
export const wakeDiag = { requests: 0, grants: 0, releases: 0, lastError: '', lastGrant: 0, lastRelease: 0, videoStarts: 0, lastBeep: '' }
const bump = () => lockSubs.forEach((fn) => fn())
const setLockState = (s: LockState) => { lockState = s; bump() }
/** 'denied' : le téléphone a refusé (mode Économie d'énergie, par exemple). */
export const useLockState = () => useSyncExternalStore((fn) => (lockSubs.add(fn), () => void lockSubs.delete(fn)), effectiveState)
/** Avec la vidéo de secours, l'écran est tenu tant qu'elle tourne. */
const effectiveState = (): LockState => (useVideo ? (video && (!video.paused || videoPausedForBeep) ? 'held' : 'off') : lockState)

const iosVersion = (): number[] | null => {
  const m = /OS (\d+)[._](\d+)(?:[._](\d+))? like Mac OS X/.exec(navigator.userAgent)
  return m ? m.slice(1).filter(Boolean).map(Number) : null
}
const standalone = () => (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
/** Le verrou natif marche-t-il ici ? Non dans l'appli installée avant iOS 18.4. */
const nativeWorks = () => {
  if (!('wakeLock' in navigator)) return false
  const ios = iosVersion()
  if (!ios || !standalone()) return true
  return ios[0]! > 18 || (ios[0] === 18 && (ios[1] ?? 0) >= 4)
}
let useVideo = false

function wakeVideo(): HTMLVideoElement {
  if (video) return video
  video = document.createElement('video')
  video.src = `${import.meta.env.BASE_URL}wake-av.mp4`
  video.playsInline = true
  video.setAttribute('playsinline', '')
  video.setAttribute('webkit-playsinline', '')
  video.setAttribute('aria-hidden', 'true')
  video.setAttribute('title', 'Sunrise garde l’écran allumé')
  video.preload = 'auto'
  // Dans l'écran et pas masquée : pour une vidéo cachée, Safari laisse l'écran s'éteindre.
  Object.assign(video.style, { position: 'fixed', width: '8px', height: '8px', opacity: '0.02', pointerEvents: 'none', left: '0', bottom: '0', zIndex: '-1' })
  // Pas de boucle (une vidéo en boucle n'empêche pas la veille) : on revient au début avant la fin.
  video.addEventListener('timeupdate', () => { if (video!.currentTime > 1) video!.currentTime = Math.random() * 0.5 })
  video.addEventListener('ended', () => { void video!.play().catch(() => {}) })
  video.addEventListener('play', () => { wakeDiag.videoStarts++; wakeDiag.lastError = ''; applySession(baseSession()); bump() })
  for (const ev of ['pause', 'error', 'stalled']) video.addEventListener(ev, bump)
  document.body.appendChild(video)
  return video
}
const playVideo = () => {
  if (!useVideo) return
  const v = wakeVideo()
  if (!v.paused) return
  applySession('ambient') // avant de lancer le son, pour ne pas couper la musique
  v.play().catch((e: unknown) => { wakeDiag.lastError = `vidéo : ${errText(e)}`; bump() })
}
const stopVideo = () => {
  video?.pause()
  applySession(baseSession())
}
const errText = (e: unknown) => (e instanceof Error ? `${e.name} ${e.message}` : String(e))

/**
 * Demande le verrou d'écran. À appeler dans un toucher (bouton Démarrer, Lancer…) : c'est ce qui
 * permet à l'iPhone de l'accorder. Sans effet si l'écran est déjà tenu.
 */
export function keepScreenOn() {
  useVideo ||= !nativeWorks()
  playVideo()
  if (useVideo || document.visibilityState !== 'visible') return
  if (lock && !lock.released) return
  // Une demande restée sans réponse plus de 2 s est abandonnée : la suivante repart.
  if (pending && Date.now() - pending < 2000) return
  pending = Date.now()
  wakeDiag.requests++
  if (lockState !== 'denied') setLockState('asking')
  navigator.wakeLock.request('screen').then((next) => {
    pending = 0
    wakeDiag.grants++
    wakeDiag.lastGrant = Date.now()
    if (wanted === 0 && !starting) { setLockState('off'); return void next.release() }
    lock = next
    setLockState('held')
    next.addEventListener('release', () => {
      wakeDiag.releases++
      wakeDiag.lastRelease = Date.now()
      if (lock === next) lock = null
      if (wanted > 0) setLockState('off')
    })
  }, (e: unknown) => {
    pending = 0
    wakeDiag.lastError = errText(e)
    setLockState('denied')
    // Verrou refusé : la vidéo de secours prend le relais au prochain toucher.
    useVideo = true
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
const TOUCH_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'] as const
const onTouch = () => {
  if (audio && audio.state !== 'running') void audio.resume().catch(() => {})
  if (wanted > 0) keepScreenOn()
}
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
      stopVideo()
      setLockState('off')
    }
  }, [on])
}

/** Ce que voit l'appli, en clair, pour Réglages. */
export function wakeReport(): string[] {
  const ios = iosVersion()
  const time = (t: number) => (t ? new Date(t).toLocaleTimeString('fr-FR') : 'jamais')
  const v = video
  return [
    `iOS : ${ios ? ios.join('.') : 'non détecté'}`,
    `Appli installée (écran d’accueil) : ${standalone() ? 'oui' : 'non'}`,
    `Wake Lock disponible : ${'wakeLock' in navigator ? 'oui' : 'non'}${'wakeLock' in navigator && !nativeWorks() ? ' (sans effet ici)' : ''}`,
    `Moyen utilisé : ${useVideo ? 'vidéo de secours' : 'verrou natif'}`,
    `Session audio : ${(navigator as Navigator & { audioSession?: { type: string } }).audioSession?.type ?? 'non gérée'}`,
    `Verrou natif : ${{ off: 'pas tenu', asking: 'demande en cours', held: 'tenu', denied: 'refusé' }[lockState]}`,
    `Demandes ${wakeDiag.requests} · accordées ${wakeDiag.grants} · rendues ${wakeDiag.releases}`,
    `Dernier accord : ${time(wakeDiag.lastGrant)} · dernière perte : ${time(wakeDiag.lastRelease)}`,
    `Vidéo de secours : ${!v ? 'pas lancée' : v.error ? `erreur ${v.error.code}` : v.paused ? 'en pause' : 'en lecture'}${v ? ` (lancée ${wakeDiag.videoStarts} fois)` : ''}`,
    `Son : ${audio ? audio.state : 'pas encore lancé'} · dernier bip : ${wakeDiag.lastBeep || 'aucun'}`,
    `Dernière erreur : ${wakeDiag.lastError || 'aucune'}`,
  ]
}
/** Relit l'état à chaque changement et chaque seconde. */
export function useWakeReport(): string[] {
  const [, tick] = useState(0)
  useEffect(() => {
    const fn = () => tick((n) => n + 1)
    lockSubs.add(fn)
    const t = setInterval(fn, 1000)
    return () => { lockSubs.delete(fn); clearInterval(t) }
  }, [])
  return wakeReport()
}

/** Bandeau affiché quand l'écran risque de se mettre en veille. */
export function screenWarning(state: LockState): string | null {
  if (state === 'denied') return 'Le téléphone refuse de garder l’écran allumé (mode Économie d’énergie ?). Touche l’écran pour réessayer, ou règle Verrouillage auto sur Jamais pendant la séance.'
  if (state === 'off') return 'Touche l’écran une fois pour qu’il reste allumé.'
  return null
}