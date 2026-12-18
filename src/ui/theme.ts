import { useSyncExternalStore } from 'react'

/**
 * Thème d'affichage, propre à chaque appareil (non synchronisé) : « auto » suit le système,
 * « nuit » force la version sombre de la charte Sunrise, « clair » la version claire.
 * Les couleurs viennent des tokens : `data-theme` sur <html> suffit à basculer.
 */
export type Theme = 'auto' | 'clair' | 'nuit'
const KEY = 'sunrise-theme'
const listeners = new Set<() => void>()

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'clair' || v === 'nuit' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function applyTheme(theme = getTheme()): void {
  const root = document.documentElement
  if (theme === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme === 'nuit' ? 'dark' : 'light')
  // Barre d'état du téléphone : même fond que l'écran.
  const dark = theme === 'nuit' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = dark ? '#0E0E0F' : '#F5F5F4'
    meta.removeAttribute('media')
  }
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Stockage indisponible : le choix vaut pour cette visite seulement.
  }
  applyTheme(theme)
  listeners.forEach((fn) => fn())
}

export const useTheme = (): Theme =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => void listeners.delete(fn)), getTheme)

/** À appeler une fois au démarrage ; suit aussi les changements du système en mode auto. */
export function initTheme(): void {
  applyTheme()
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())
}
