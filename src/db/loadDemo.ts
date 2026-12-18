import { db } from './db'
import { buildDemo } from './demo'
import { copyMesocycle } from './program'
import { importBackup } from './repo'

/** Augmenter pour recharger la démo chez tout le monde (elle remplace alors les données de l'appareil). */
const DEMO_VERSION = 6

/** Version de démonstration : l'appareil reçoit les fausses données une fois par version de démo. */
export async function loadDemoOnce(): Promise<void> {
  const loaded = (await db.meta.get('demoVersion'))?.value
  if (loaded === DEMO_VERSION) return
  await reloadDemo()
}

/** Efface l'appareil et recharge la démo, datée d'aujourd'hui. */
export async function reloadDemo(): Promise<void> {
  await db.reset()
  await importBackup(JSON.stringify(buildDemo()))
  // Un modèle de cycle tiré du cycle de démo, pour montrer la fonction.
  const cycle = (await db.mesocycles.toArray()).find((m) => m.name === 'Bloc force hiver')
  if (cycle) await copyMesocycle(cycle.id, 'Bloc force 4 semaines (modèle)')
  await db.meta.put({ key: 'demoVersion', value: DEMO_VERSION })
}

/**
 * Version normale après une version de démo : l'appareil contient encore les fausses données.
 * On les efface une fois, pour repartir d'un appareil vide avant la vraie saisie.
 */
export async function clearDemoIfAny(): Promise<void> {
  if ((await db.meta.get('demoVersion'))?.value === undefined) return
  await db.reset()
}
