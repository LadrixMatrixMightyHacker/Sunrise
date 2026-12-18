// Génère les icônes de la PWA à partir de l'icône Sunrise (design/sunrise/icones).
import sharp from 'sharp'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const icon = await readFile('design/sunrise/icones/sunrise-icone-claire.svg', 'utf8')
// Version « maskable » : fond plein bord à bord, symbole réduit dans la zone sûre.
const maskable = icon.replace('rx="230"', 'rx="0"').replace('scale(7)', 'scale(5)')

await mkdir('public', { recursive: true })
await writeFile('public/favicon.svg', icon)
const png = (source, size, file) => sharp(Buffer.from(source)).resize(size, size).png().toFile(`public/${file}`)
await png(icon, 192, 'icon-192.png')
await png(icon, 512, 'icon-512.png')
await png(maskable, 512, 'icon-maskable-512.png')
await png(maskable, 180, 'apple-touch-icon.png')
console.log('Icônes générées dans public/')
