// Écrit demo/sunrise-demo.json (à importer en localhost depuis Réglages > Importer une sauvegarde).
// Ne pas importer sur le vrai téléphone : les fausses séances se mêleraient aux vraies.
import { mkdir, writeFile } from 'node:fs/promises'
import { buildDemo } from '../src/db/demo.ts'

const demo = buildDemo()
await mkdir('demo', { recursive: true })
await writeFile('demo/sunrise-demo.json', JSON.stringify(demo))
console.log(`demo/sunrise-demo.json : ${demo.tables.sessionLogs.length} séances, ${demo.tables.setLogs.length} séries`)
