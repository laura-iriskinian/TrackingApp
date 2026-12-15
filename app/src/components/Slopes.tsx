import type { Slope } from '../data/types'
import { fmtNum } from '../lib/dates'

// Les champs restent en texte pendant la saisie, pour accepter « 7, » le temps de taper « 7,5 »
export interface SlopeRow { pct: string; min: string; t?: number }

const toNum = (v: string) => {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

export const slopeRows = (slopes?: Slope[]): SlopeRow[] =>
  (slopes ?? []).map(s => ({ pct: fmtNum(s.pct), min: s.min != null ? fmtNum(s.min) : '', t: s.t }))

// Seules les lignes avec une pente sont gardées
export const rowsToSlopes = (rows: SlopeRow[]): Slope[] => rows.flatMap(r => {
  const pct = toNum(r.pct), min = toNum(r.min)
  if (pct == null || pct > 40) return []
  return [{ pct, ...(min != null ? { min } : {}), ...(r.t ? { t: r.t } : {}) }]
})

// Inclinaison du tapis, un palier par changement.
// En direct (pendant la séance), ajouter un changement remplit la durée du palier d'avant avec le temps écoulé.
export function Slopes({ rows, live, onChange }: { rows: SlopeRow[]; live?: boolean; onChange: (rows: SlopeRow[]) => void }) {
  const patch = (i: number, p: Partial<SlopeRow>) => onChange(rows.map((r, j) => {
    if (j !== i) return r
    const next = { ...r, ...p }
    // Le premier palier commence quand on note sa pente
    if (live && !next.t && p.pct) next.t = Date.now()
    return next
  }))
  const add = () => {
    const now = Date.now()
    const done = rows.map((r, i) => {
      if (!live || i !== rows.length - 1 || r.min.trim() || !r.t) return r
      const m = Math.round((now - r.t) / 60000)
      return m >= 1 ? { ...r, min: String(m) } : r
    })
    const last = rows[rows.length - 1]
    onChange([...done, { pct: last?.pct ?? '', min: '', ...(live ? { t: now } : {}) }])
  }
  return (
    <div className="parts slopes">
      <span className="eyebrow">Inclinaison · facultatif</span>
      {rows.map((r, i) => (
        <div key={i} className="part">
          <span className="data">{rows.length > 1 ? `Palier ${i + 1}` : 'Pente'}</span>
          <label className="edit-cell">
            <input inputMode="decimal" autoComplete="off" placeholder="—" value={r.pct} aria-label={`Palier ${i + 1}, pente en %`}
              onChange={e => patch(i, { pct: e.target.value })} />
            <span className="data">%</span>
          </label>
          <label className="edit-cell">
            <input inputMode="decimal" autoComplete="off" placeholder="—" value={r.min} aria-label={`Palier ${i + 1}, durée en minutes`}
              onChange={e => patch(i, { min: e.target.value })} />
            <span className="data">min</span>
          </label>
          <button className="link edit-del" aria-label={`Retirer le palier ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button className="link part-add" onClick={add}>{rows.length ? '+ Changement d’inclinaison' : '+ Inclinaison'}</button>
      {live && rows.length > 0 && <p className="sub">À chaque changement, touche « + Changement » : la durée du palier d’avant se remplit toute seule.</p>}
    </div>
  )
}
