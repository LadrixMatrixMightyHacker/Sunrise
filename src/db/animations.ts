import { db, type AnimationRow } from './db'

/**
 * Animations privées des exercices. Leur licence (© Gym visual) interdit de les publier : elles ne sont ni dans
 * le dépôt, ni sur le site. L'utilisateur importe son propre fichier, préparé par `scripts/animations.mjs`.
 */
export const ANIMATION_CREDIT = '© Gym visual, https://gymvisual.com/'

export const countAnimations = (): Promise<number> => db.animations.count()
export const clearAnimations = (): Promise<void> => db.animations.clear()

/** Remplace toutes les animations par celles du fichier, ou ne change rien si le fichier est invalide. */
export async function importAnimations(text: string): Promise<number> {
  const file = JSON.parse(text) as { app?: string; version?: number; animations?: Record<string, unknown> }
  if (file.app !== 'sunrise-animations' || file.version !== 1 || !file.animations || typeof file.animations !== 'object') throw new Error('Format inconnu')
  const rows = Object.entries(file.animations).map(([exerciseId, data]): AnimationRow => {
    if (typeof data !== 'string' || !data.startsWith('data:image/gif;base64,')) throw new Error('Fichier abîmé')
    return { exerciseId, data }
  })
  if (!rows.length) throw new Error('Fichier vide')
  await db.transaction('rw', db.animations, async () => {
    await db.animations.clear()
    await db.animations.bulkPut(rows)
  })
  return rows.length
}
