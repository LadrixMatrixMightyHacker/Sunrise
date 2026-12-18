// Génère les icônes de la PWA : le symbole Sunrise de la version claire de l'application
// (soleil rouge, horizon noir, base gris foncé) sur le fond clair de l'application.
import sharp from 'sharp'
import { writeFile, mkdir } from 'node:fs/promises'

const BG = '#F5F5F4'
const symbol = '<path d="M22 46A28 28 0 0 1 78 46Z" fill="#E1261C"/><rect x="8" y="43.5" width="84" height="5" rx="2.5" fill="#141414"/><rect x="30" y="56" width="40" height="5" rx="2.5" fill="#3A3D42"/>'
const icon = (rx, scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="${rx}" fill="${BG}"/><g transform="translate(512 548) scale(${scale}) translate(-50 -40)">${symbol}</g></svg>`

const rounded = icon(230, 7) // favicon et icônes Android classiques
const square = icon(0, 7) // iPhone : le système arrondit lui-même les coins
const maskable = icon(0, 5) // Android « maskable » : symbole réduit dans la zone sûre

await mkdir('public', { recursive: true })
await writeFile('public/favicon.svg', rounded)
const png = (source, size, file) => sharp(Buffer.from(source)).resize(size, size).png().toFile(`public/${file}`)
await png(rounded, 192, 'icon-192.png')
await png(rounded, 512, 'icon-512.png')
await png(maskable, 512, 'icon-maskable-512.png')
await png(square, 180, 'apple-touch-icon.png')
console.log('Icônes générées dans public/')
