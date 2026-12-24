import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startSync } from './sync/manager'
import { initTheme } from './ui/theme'
import './ui/styles.css'

// Demande au navigateur de ne pas effacer la base locale quand l'espace manque.
void navigator.storage?.persist?.()
startSync()
// Version de démonstration (VITE_DEMO=1 au build) : fausses séances chargées au premier lancement.
// Version normale : les fausses données d'une ancienne démo sont effacées une fois.
void import('./db/loadDemo').then((m) => (import.meta.env.VITE_DEMO ? m.loadDemoOnce() : m.clearDemoIfAny()))
  .then(() => import('./db/program')).then((m) => m.tidyLooseWeeks())
initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)