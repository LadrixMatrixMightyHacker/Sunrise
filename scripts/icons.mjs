// Génère les icônes de la PWA : le symbole Sunrise de la version claire de l'application, dessiné
// à la même échelle que l'icône de Crescent (même ligne d'horizon, même trait de base, astre de
// même diamètre), pour que les deux applications aillent ensemble sur l'écran d'accueil.
// Les noms de fichiers portent une version : changer V oblige téléphones et PC à recharger l'icône.
import sharp from 'sharp'
import { readdir, unlink, writeFile, mkdir } from 'node:fs/promises'

export const V = 'v3'
const BG = '#F5F5F4'

// Repère 64 × 64, comme Crescent : horizon de x 6 à 58 en y 27, base de x 23 à 41 en y 34.5,
// traits de 3,6 à bouts ronds (comme les PNG de Crescent), le tout réduit à 80 % et centré. Le soleil a le diamètre de la lune (28).
const symbol = `<g transform="translate(6.4 15.2) scale(0.8)">
  <path d="M18 27A14 14 0 0 1 46 27Z" fill="#E1261C"/>
  <line x1="6" y1="27" x2="58" y2="27" stroke="#141414" stroke-width="3.6" stroke-linecap="round"/>
  <line x1="23" y1="34.5" x2="41" y2="34.5" stroke="#3A3D42" stroke-width="3.6" stroke-linecap="round"/></g>`
const icon = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${BG}"/>${symbol}</svg>`

await mkdir('public', { recursive: true })
for (const f of await readdir('public')) if (/^(icon-|apple-touch-icon)/.test(f) && f.endsWith('.png')) await unlink(`public/${f}`)
await writeFile('public/favicon.svg', icon(14))
const png = (size, file) => sharp(Buffer.from(icon(0)), { density: 72 * size / 64 * 4 }).resize(size, size).png().toFile(`public/${file}`)
await png(192, `icon-192-${V}.png`)
await png(512, `icon-512-${V}.png`)
await png(180, `apple-touch-icon-${V}.png`)
console.log('Icônes générées dans public/')
