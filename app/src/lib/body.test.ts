import { describe, expect, it } from 'vitest'
import { lastMonths, measureSeries, monthlyHistory } from './records'
import type { Measure } from '../data/types'

const M = (date: string, weight: number, updatedAt = 0): Measure => ({ id: date + updatedAt, date, values: { weight }, updatedAt })

describe('historique des mesures', () => {
  it('garde toutes les mesures, une par jour', () => {
    const pts = measureSeries([M('2026-03-02', 80), M('2026-01-05', 82), M('2026-03-02', 79.5, 5)], 'weight')
    expect(pts).toEqual([{ x: '2026-01-05', y: 82 }, { x: '2026-03-02', y: 79.5 }])
  })

  it('regroupe par mois, du plus récent au plus ancien, avec l’écart du mois', () => {
    const pts = measureSeries([
      M('2025-12-28', 85), M('2026-01-05', 84), M('2026-01-20', 83.2), M('2026-02-10', 82.5),
    ], 'weight')
    const h = monthlyHistory(pts)
    expect(h.map(m => m.month)).toEqual(['2026-02', '2026-01', '2025-12'])
    expect(h[0].change).toBe(-0.7) // 83,2 → 82,5
    expect(h[1].change).toBe(-1.8) // 85 → 83,2
    expect(h[1].points.map(p => p.x)).toEqual(['2026-01-20', '2026-01-05'])
    expect(h[2].change).toBeNull() // une seule mesure, rien avant
    expect(h.flatMap(m => m.points)).toHaveLength(4)
  })

  it('limite la courbe aux derniers mois, ou montre tout', () => {
    const pts = [{ x: '2025-01-01', y: 1 }, { x: '2026-10-01', y: 2 }, { x: '2026-12-10', y: 3 }]
    expect(lastMonths(pts, 0, '2026-12-15')).toHaveLength(3)
    expect(lastMonths(pts, 3, '2026-12-15').map(p => p.y)).toEqual([2, 3])
    expect(lastMonths(pts, 1, '2026-12-15').map(p => p.y)).toEqual([3])
  })
})
