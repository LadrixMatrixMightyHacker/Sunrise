import type { Phase } from '../../domain/timer'
import { setAudioSession } from '../seance/rest'

/**
 * Bips du timer quand l'écran est verrouillé (option de Réglages).
 *
 * Écran verrouillé, l'iPhone fige la page : ses minuteries s'arrêtent et aucun bip ne peut être
 * déclenché. En revanche, un fichier audio déjà en lecture continue (appli installée, iOS 15.4 et
 * plus). On fabrique donc d'avance la bande-son du timer, silences et bips compris, jusqu'à la fin
 * ou jusqu'à la prochaine étape « Fait ? » ; elle est refaite à chaque pause, reprise ou saut.
 * Contrepartie : un son en lecture continue prend la main sur la musique, qui se met en pause.
 */

const RATE = 8000

interface Beep { at: number; freq: number; length: number }

/** Les mêmes signaux que l'écran du timer : 3 bips avant chaque changement, un bip au changement, une fanfare. */
export function schedule(phases: Phase[], from: number): { beeps: Beep[]; end: number } {
  const beeps: Beep[] = []
  let t = 0
  let end = 0
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i]!
    if (p.manual) {
      // Le temps s'arrête jusqu'à « Fait » : la bande-son s'arrête là.
      end = t
      return { beeps: beeps.filter((b) => b.at >= from).map((b) => ({ ...b, at: b.at - from })), end: Math.max(0, end - from) }
    }
    const next = t + p.seconds
    if (i > 0) {
      const work = p.kind === 'work'
      beeps.push({ at: t, freq: work ? 1319 : 660, length: work ? 0.5 : 0.35 })
    }
    for (let k = 3; k >= 1; k--) if (p.seconds > k + 0.5) beeps.push({ at: next - k, freq: 880, length: 0.12 })
    t = next
  }
  ;[880, 1047, 1319].forEach((freq, k) => beeps.push({ at: t + k * 0.36, freq, length: 0.3 }))
  end = t + 1.2
  return { beeps: beeps.filter((b) => b.at >= from).map((b) => ({ ...b, at: b.at - from })), end: Math.max(0, end - from) }
}

/** Fichier WAV 8 bits, 8 kHz, mono : 8 Ko par seconde, une demi-heure tient en 15 Mo. */
export function renderWav(beeps: Beep[], seconds: number): Blob {
  const n = Math.max(1, Math.ceil(seconds * RATE))
  const data = new Uint8Array(44 + n)
  const view = new DataView(data.buffer)
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); view.setUint32(4, 36 + n, true); text(8, 'WAVE')
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  text(36, 'data'); view.setUint32(40, n, true)
  data.fill(128, 44)
  for (const b of beeps) {
    const start = Math.round(b.at * RATE)
    const len = Math.round(b.length * RATE)
    const fade = Math.round(0.01 * RATE)
    for (let i = 0; i < len && start + i < n; i++) {
      const env = Math.min(1, i / fade, (len - i) / fade)
      const square = Math.sin((2 * Math.PI * b.freq * i) / RATE) >= 0 ? 1 : -1
      data[44 + start + i] = 128 + Math.round(110 * env * square)
    }
  }
  return new Blob([data], { type: 'audio/wav' })
}

let player: HTMLAudioElement | null = null
let url: string | null = null

/** À appeler dans un toucher (Lancer, Reprendre) : autorise ensuite la lecture sans toucher. */
export function primeTrack() {
  player ??= new Audio()
  if (url) return
  player.src = URL.createObjectURL(renderWav([], 0.1))
  player.play().catch(() => {})
}

/** Lance la bande-son à partir de `from` secondes de timer écoulées. */
export function playTrack(phases: Phase[], from: number) {
  stopTrack()
  const { beeps, end } = schedule(phases, from)
  if (end <= 0) return
  setAudioSession('playback') // nécessaire pour continuer écran verrouillé
  url = URL.createObjectURL(renderWav(beeps, end))
  player ??= new Audio()
  player.src = url
  player.play().catch(() => { /* refusé sans geste : le prochain toucher sur Reprendre le relance */ })
}

export function stopTrack() {
  if (player) {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  if (url) URL.revokeObjectURL(url)
  url = null
  setAudioSession('transient')
}

export const trackPlaying = () => !!player && !!url && !player.paused
