import { expect, it } from 'vitest'
import { cleanTrack, haversine, runStats, type Fix } from '../src/domain/gps'

// Ligne droite vers le nord : 0,001° de latitude ≈ 111 m.
const line = (n: number, every = 30000): Fix[] => Array.from({ length: n }, (_, i) => [48 + i * 0.001, 2, i * every, 5])

it('mesure une distance avec la formule de haversine', () => {
  expect(haversine([48, 2], [48.001, 2])).toBeCloseTo(111.2, 0)
})

it('cumule la distance et les temps au kilomètre', () => {
  const s = runStats(line(20, 15000))
  expect(s.distance / 1000).toBeCloseTo(2.11, 1)
  expect(s.splits.map((x) => x.km)).toEqual([1, 2])
  expect(s.splits[0]!.seconds).toBeGreaterThan(125)
  expect(s.splits[0]!.seconds).toBeLessThan(140)
})

it('écarte les positions imprécises et les sauts impossibles', () => {
  const t = line(4, 10000)
  t.splice(2, 0, [49, 2, 15000, 5], [48.0015, 2, 16000, 80])
  expect(cleanTrack(t)).toHaveLength(4)
})

it('compte une coupure quand le GPS se tait (écran verrouillé)', () => {
  const t = line(5, 10000)
  t[3]![2] += 60000
  t[4]![2] += 60000
  expect(runStats(t).gaps).toBe(1)
})

it('garde une sortie courte avec une précision moyenne (40 m)', () => {
  // 300 m vers le nord, un point toutes les 5 s, précision annoncée 40 m.
  const t: Fix[] = Array.from({ length: 31 }, (_, i) => [48 + i * 0.00009, 2, i * 5000, 40])
  const s = runStats(cleanTrack(t))
  expect(s.distance).toBeGreaterThan(250)
  expect(s.distance).toBeLessThan(320)
})

it('écarte un premier point faux au lieu de bloquer la suite', () => {
  const t: Fix[] = [[48.01, 2, 0, 30], ...Array.from({ length: 10 }, (_, i): Fix => [48 + i * 0.0001, 2, 2000 + i * 3000, 8])]
  const kept = cleanTrack(t)
  expect(kept[0]![0]).toBe(48)
  expect(runStats(kept).distance).toBeCloseTo(100, -1)
})
