import { isWork, sidesOf } from '../data/sets'
import type { Measure, SetLog, Workout } from '../data/types'
import { volume } from './summary'
import { avgIncline } from './slopes'

// Charge maximale estimée sur une répétition (formule d'Epley), pour comparer des séries aux répétitions différentes
export const e1rm = (s: SetLog) =>
  s.weight && s.reps ? (s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30)) : 0

export interface Best { weight: number; e1rm: number; km: number; min: number }

// Meilleures valeurs sur un ensemble de séries, échauffements exclus. Côté par côté : le meilleur des deux.
export function bestOf(sets: SetLog[]): Best {
  const b: Best = { weight: 0, e1rm: 0, km: 0, min: 0 }
  for (const s of sets.filter(isWork).flatMap(sidesOf)) {
    b.weight = Math.max(b.weight, s.weight ?? 0)
    b.e1rm = Math.max(b.e1rm, e1rm(s))
    b.km = Math.max(b.km, s.km ?? 0)
    b.min = Math.max(b.min, s.min ?? 0)
  }
  return b
}

export const setsOf = (workouts: Workout[], exerciseId: string) =>
  workouts.flatMap(w => w.entries.filter(e => e.exerciseId === exerciseId).flatMap(e => e.sets))

// Record battu par cette série par rapport aux séries d'avant : charge, sinon 1RM estimé
export function recordBeaten(before: SetLog[], s: SetLog): 'weight' | 'e1rm' | null {
  if (!isWork(s) || !before.some(x => isWork(x) && x.weight)) return null
  const b = bestOf(before), now = bestOf([s])
  if (!now.weight) return null
  if (now.weight > b.weight) return 'weight'
  if (now.e1rm > b.e1rm + 0.01) return 'e1rm'
  return null
}

export type ExMetric = 'weight' | 'volume' | 'e1rm' | 'km' | 'min' | 'incline'

// Une valeur par séance, dans l'ordre des dates
export function seriesOf(workouts: Workout[], exerciseId: string, m: ExMetric) {
  return [...workouts].sort((a, b) => a.date.localeCompare(b.date)).flatMap(w => {
    const sets = w.entries.filter(e => e.exerciseId === exerciseId).flatMap(e => e.sets)
    const inclines = sets.map(avgIncline).filter(n => n > 0)
    const y = m === 'volume' ? volume(sets) : m === 'incline' ? (inclines.length ? Math.max(...inclines) : 0) : bestOf(sets)[m]
    return y > 0 ? [{ x: w.date, y }] : []
  })
}

// Une valeur par jour, dans l'ordre des dates. Si un jour a deux lignes (anciennes données), la plus récente l'emporte.
export function measureSeries(measures: Measure[], kind: string) {
  const byDay = new Map<string, number>()
  for (const m of [...measures].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt)) {
    if (m.values[kind] != null) byDay.set(m.date, m.values[kind])
  }
  return [...byDay].map(([x, y]) => ({ x, y }))
}

type Point = { x: string; y: number }

// Historique complet, du plus récent au plus ancien, regroupé par mois.
// Écart du mois : dernière valeur du mois moins dernière valeur du mois d'avant (ou première du mois, s'il n'y en a pas avant).
export function monthlyHistory(pts: Point[]) {
  const months: { month: string; points: Point[]; change: number | null }[] = []
  let prevEnd: number | undefined
  for (const p of pts) {
    const k = p.x.slice(0, 7)
    let m = months[months.length - 1]
    if (!m || m.month !== k) {
      if (m) prevEnd = m.points[m.points.length - 1].y
      months.push((m = { month: k, points: [], change: null }))
    }
    m.points.push(p)
    const from = prevEnd ?? m.points[0].y
    m.change = prevEnd == null && m.points.length < 2 ? null : +(p.y - from).toFixed(1)
  }
  return months.reverse().map(m => ({ ...m, points: [...m.points].reverse() }))
}

// Points des derniers mois seulement (0 : tout)
export function lastMonths(pts: Point[], months: number, today: string) {
  if (!months) return pts
  const d = new Date(today + 'T12:00:00')
  d.setMonth(d.getMonth() - months)
  const from = d.toISOString().slice(0, 10)
  return pts.filter(p => p.x >= from)
}
