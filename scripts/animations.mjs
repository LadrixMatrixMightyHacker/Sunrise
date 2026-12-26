// Prépare le fichier d'animations à importer dans Réglages > Animations des exercices.
// Usage : node scripts/animations.mjs <dossier exercises-dataset> <fichier de sortie .json>
// Images © Gym visual : usage privé uniquement. Ne jamais mettre le fichier produit dans le dépôt ni sur le site.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Exercice Sunrise (sans « ex- ») → numéro dans exercises-dataset.
// Sans animation fidèle : hip thrust, côtes, rameur, VTT, sac, paos, technique, sparring, box jumps, épaules, thoracique.
export const SOURCES = {
  squat: '0043', 'squat-avant': '0042', bench: '0025', incline: '0314', deadlift: '0032', rdl: '0085', press: '1457',
  row: '0027', pullup: '0652', dips: '0251', lunge: '0336', curl: '0031', clean: '0648',
  'incline-barre': '0047', 'bench-halteres': '0289', 'chest-press': '0576', ecarte: '0308', 'ecarte-poulie': '0227',
  pompes: '0662', 'press-halteres': '0405', laterales: '0334', oiseau: '0380', 'face-pull': '0203', shrug: '0095',
  'tirage-vertical': '0198', 'tirage-horizontal': '0861', 'row-halteres': '0293', 'row-inverse': '0499', chinup: '1326',
  'curl-marteau': '0313', 'triceps-poulie': '0201', 'barre-front': '0060', presse: '0739', goblet: '1760', bulgare: '0410',
  'step-up': '0114', 'leg-extension': '0585', 'leg-curl': '0599', mollets: '1372', sumo: '0117', 'trap-bar': '0811',
  'good-morning': '0044', lombaires: '0489', 'clean-press': '0028', thruster: '3305',
  endurance: '0685', 'sortie-longue': '0685', tempo: '0685', fractionne: '0685', vma: '0685', trail: '0685', recup: '0685',
  velo: '2138', corde: '2612', skierg: '2142', elliptique: '2141', shadow: '2271',
  burpees: '1160', swing: '0549', farmer: '2133', gainage: '2135', medball: '1354', 'mountain-climber': '0630',
  'squat-saute': '0514', 'battle-ropes': '0128', pneu: '2459', crunch: '0274', 'releve-jambes': '0472',
  'russian-twist': '0687', 'roue-abdos': '0857',
  hanches: '1604', chevilles: '1368', ischios: '1511', psoas: '1564', adducteurs: '2571', pectoraux: '1271',
  'mollets-mur': '1377', fessiers: '1424', flancs: '0794', 'chien-haut': '1366',
}

const [folder, out] = process.argv.slice(2)
if (folder && out) {
  const videos = join(folder, 'videos')
  const files = new Map(readdirSync(videos).map((f) => [f.slice(0, 4), f]))
  const animations = {}
  for (const [id, source] of Object.entries(SOURCES)) {
    const file = files.get(source)
    if (!file) throw new Error(`Animation ${source} absente du dossier (exercice ${id}).`)
    animations[`ex-${id}`] = `data:image/gif;base64,${readFileSync(join(videos, file)).toString('base64')}`
  }
  writeFileSync(out, JSON.stringify({ app: 'sunrise-animations', version: 1, credit: '© Gym visual, https://gymvisual.com/', animations }))
  console.log(`${Object.keys(animations).length} animations écrites dans ${out}`)
}
