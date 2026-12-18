/** Tracé du parcours en SVG, sans fond de carte : fonctionne hors ligne. Départ en graphite, arrivée en rouge. */
export function RouteTrace({ track }: { track: [number, number, ...number[]][] }) {
  if (track.length < 2) return null
  const lat0 = track[0]![0]
  const k = Math.cos((lat0 * Math.PI) / 180)
  const pts = track.map(([lat, lng]) => [lng * k, -lat] as const)
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const size = Math.max(maxX - minX, maxY - minY) || 1e-6
  const pad = size * 0.08
  const view = `${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('')
  const w = size / 60
  return (
    <svg className="route" viewBox={view} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tracé du parcours">
      <path d={d} fill="none" stroke="var(--sr-primary)" strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[0]![0]} cy={pts[0]![1]} r={w * 1.6} fill="var(--sr-accent)" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={w * 1.6} fill="var(--sr-primary)" stroke="var(--surface)" strokeWidth={w * 0.6} />
    </svg>
  )
}
