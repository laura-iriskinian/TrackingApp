import type { SetLog, Slope } from '../data/types'
import { fmtNum } from './dates'

// Minutes de chaque palier. Le dernier, s'il n'a pas de durée, prend ce qui reste de la durée totale.
export function slopeMinutes(slopes: Slope[], total?: number): (number | undefined)[] {
  const mins = slopes.map(s => s.min)
  const last = mins.length - 1
  if (last >= 0 && mins[last] == null && total && mins.slice(0, last).every(m => m != null)) {
    const rest = total - mins.slice(0, last).reduce<number>((a, m) => a + m!, 0)
    if (rest > 0) mins[last] = rest
  }
  return mins
}

// Inclinaison moyenne : pondérée par les minutes si chaque palier a sa durée, sinon moyenne simple
export function avgIncline(s: Pick<SetLog, 'slopes' | 'min'>): number {
  const slopes = s.slopes ?? []
  if (!slopes.length) return 0
  const mins = slopeMinutes(slopes, s.min)
  const sum = mins.reduce<number>((a, m) => a + (m ?? 0), 0)
  const avg = mins.every(m => m != null) && sum > 0
    ? slopes.reduce((a, p, i) => a + p.pct * mins[i]!, 0) / sum
    : slopes.reduce((a, p) => a + p.pct, 0) / slopes.length
  return Math.round(avg * 10) / 10
}

// « pente 8 % », « pente 5 % 10 min → 8 % 15 min → 12 % (moy. 8,1 %) », ou, avec beaucoup de changements,
// « pente 5 à 12 %, 7 paliers (moy. 8,1 %) »
export function slopeText(s: Pick<SetLog, 'slopes' | 'min'>): string {
  const slopes = s.slopes ?? []
  if (!slopes.length) return ''
  if (slopes.length === 1) return `pente ${fmtNum(slopes[0].pct)} %`
  const avg = ` (moy. ${fmtNum(avgIncline(s))} %)`
  if (slopes.length > 4) {
    const p = slopes.map(x => x.pct)
    return `pente ${fmtNum(Math.min(...p))} à ${fmtNum(Math.max(...p))} %, ${slopes.length} paliers${avg}`
  }
  return 'pente ' + slopes.map(x => fmtNum(x.pct) + ' %' + (x.min != null ? ' ' + fmtNum(x.min) + ' min' : '')).join(' → ') + avg
}

// Paliers à enregistrer : sans l'heure de début, qui ne sert que pendant la séance
export const cleanSlopes = (slopes?: Slope[]) => {
  const out = (slopes ?? []).map(({ pct, min }) => (min != null ? { pct, min } : { pct }))
  return out.length ? out : undefined
}
