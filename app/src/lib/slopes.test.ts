import { describe, expect, it } from 'vitest'
import { avgIncline, cleanSlopes, slopeMinutes, slopeText } from './slopes'
import { entrySummary } from './summary'
import { CATALOG } from '../data/exercises'

describe('inclinaison sur tapis', () => {
  it('pondère la moyenne par les minutes, sinon moyenne simple', () => {
    expect(avgIncline({ slopes: [{ pct: 5, min: 10 }, { pct: 10, min: 30 }] })).toBe(8.8)
    expect(avgIncline({ slopes: [{ pct: 5 }, { pct: 10 }] })).toBe(7.5)
    expect(avgIncline({})).toBe(0)
  })

  it('donne au dernier palier ce qui reste de la durée totale', () => {
    expect(slopeMinutes([{ pct: 5, min: 10 }, { pct: 12 }], 40)).toEqual([10, 30])
    expect(avgIncline({ slopes: [{ pct: 6, min: 10 }, { pct: 12 }], min: 40 })).toBe(10.5)
  })

  it('résume les paliers', () => {
    expect(slopeText({ slopes: [{ pct: 8 }] })).toBe('pente 8 %')
    expect(slopeText({ slopes: [{ pct: 5, min: 10 }, { pct: 12, min: 10 }] })).toBe('pente 5 % 10 min → 12 % 10 min (moy. 8,5 %)')
    const many = [3, 6, 9, 12, 15].map(pct => ({ pct }))
    expect(slopeText({ slopes: many })).toBe('pente 3 à 15 %, 5 paliers (moy. 9 %)')
    const ex = CATALOG.find(e => e.id === 'marche-inclinee')
    expect(entrySummary({ exerciseId: 'marche-inclinee', sets: [{ min: 30, slopes: [{ pct: 10 }], done: true }] }, ex)).toBe('30 min · pente 10 %')
  })

  it('n’enregistre pas l’heure de début des paliers', () => {
    expect(cleanSlopes([{ pct: 5, min: 3, t: 123 }, { pct: 7, t: 456 }])).toEqual([{ pct: 5, min: 3 }, { pct: 7 }])
    expect(cleanSlopes([])).toBeUndefined()
  })
})
