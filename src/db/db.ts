import Dexie, { type Table } from 'dexie'
import { KINDS, type Kind, type SyncBase, type Tables } from '../domain/types'
import { defaultSettings, LIBRARY_VERSION, seedCategories, seedExercises, seedTimers } from './seed'

export interface MetaRow {
  key: string
  /** CryptoKey : clé de chiffrement, non exportable, gardée sur l'appareil. */
  value: string | number | null | CryptoKey
}

export interface AnimationRow {
  exerciseId: string
  /** GIF en data URL, pour rester disponible hors ligne. */
  data: string
}

export class MesoDB extends Dexie {
  categories!: Table<Tables['categories'], string>
  exercises!: Table<Tables['exercises'], string>
  mesocycles!: Table<Tables['mesocycles'], string>
  weeks!: Table<Tables['weeks'], string>
  plannedSessions!: Table<Tables['plannedSessions'], string>
  sessionLogs!: Table<Tables['sessionLogs'], string>
  setLogs!: Table<Tables['setLogs'], string>
  settings!: Table<Tables['settings'], string>
  timers!: Table<Tables['timers'], string>
  weighIns!: Table<Tables['weighIns'], string>
  weightRanges!: Table<Tables['weightRanges'], string>
  /** État local de la synchronisation, jamais envoyé. */
  meta!: Table<MetaRow, string>
  /** Animations importées à la main : privées, propres à l'appareil, ni synchronisées ni sauvegardées. */
  animations!: Table<AnimationRow, string>

  constructor(name = 'meso') {
    super(name)
    this.version(1).stores({
      categories: 'id, dirty',
      exercises: 'id, categoryId, dirty',
      mesocycles: 'id, dirty',
      weeks: 'id, mesocycleId, startDate, dirty',
      plannedSessions: 'id, weekId, dirty',
      sessionLogs: 'id, date, plannedSessionId, dirty',
      setLogs: 'id, sessionLogId, exerciseId, date, dirty',
      settings: 'id, dirty',
      meta: 'key',
    })
    // Bêta 0.1 : timers fractionnés enregistrés.
    this.version(2).stores({ timers: 'id, dirty' })
    // Review du 26/12 : animations privées.
    this.version(3).stores({ animations: 'exerciseId' })
    // Suivi du poids. Le curseur repart de zéro : une version plus ancienne a pu recevoir des pesées
    // d'un autre appareil sans savoir les ranger, il faut les redemander au serveur.
    this.version(4).stores({ weighIns: 'id, date, dirty' }).upgrade((tx) => tx.table('meta').delete('cursor'))
    // Fourchettes de poids par semaine et par mois ; curseur remis à zéro pour la même raison.
    this.version(5).stores({ weightRanges: 'id, start, dirty' }).upgrade((tx) => tx.table('meta').delete('cursor'))
    this.on('populate', () => this.seed())
    this.on('ready', () => this.refreshLibrary())
  }

  kind<K extends Kind>(kind: K): Table<Tables[K], string> {
    return this.table(kind)
  }

  async seed(): Promise<void> {
    await this.categories.bulkPut(seedCategories)
    await this.exercises.bulkPut(seedExercises)
    await this.settings.put(defaultSettings)
    await this.timers.bulkPut(seedTimers)
  }

  /** Réécrit la bibliothèque figée quand l'application en apporte une nouvelle version (voir seed.ts). */
  async refreshLibrary(): Promise<void> {
    const current = (await this.meta.get('libraryVersion'))?.value
    if (typeof current === 'number' && current >= LIBRARY_VERSION) return
    await this.transaction('rw', [this.categories, this.exercises, this.timers, this.meta], async () => {
      for (const [table, rows] of [[this.categories, seedCategories], [this.exercises, seedExercises], [this.timers, seedTimers]] as const) {
        const keep = new Set(rows.map((r) => r.id))
        await (table as Table<SyncBase & { builtin?: 0 | 1 }, string>).bulkPut(rows)
        // Lignes de la bibliothèque retirées depuis : supprimées (douce), et aussi les anciennes
        // lignes de départ sans drapeau (v1), reconnues à leur préfixe.
        const stale = (await table.toArray()).filter((r) => !keep.has(r.id) && !r.deleted && (r.builtin || /^(cat|ex)-/.test(r.id) && r.updatedAt < Date.UTC(2021, 0, 1)))
        for (const r of stale) await table.put({ ...r, deleted: 1, dirty: 1, updatedAt: Date.now() } as never)
      }
      await this.meta.put({ key: 'libraryVersion', value: LIBRARY_VERSION })
    })
  }

  /** Vide l'appareil et remet la bibliothèque de départ (changement de compte). */
  async reset(): Promise<void> {
    await this.transaction('rw', [...KINDS, 'meta'], async () => {
      for (const k of KINDS) await this.table(k).clear()
      await this.meta.clear()
      await this.seed()
    })
  }
}

export const db = new MesoDB()