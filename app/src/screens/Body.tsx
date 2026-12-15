import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { BASE_MEASURES, db, newId } from '../data/db'
import { slug } from '../data/exercises'
import type { Measure, MeasureKind } from '../data/types'
import { fmtNum, longDate, MONTHS, parse, today } from '../lib/dates'
import { lastMonths, measureSeries, monthlyHistory } from '../lib/records'
import { LineChart } from '../components/LineChart'
import { ConfirmSheet, useToast } from '../components/ui'

const PREV_KEY = 'nextrep-body-prev'
const PERIOD_KEY = 'nextrep-body-period'
const PERIODS: [number, string][] = [[0, 'Tout'], [12, '1 an'], [6, '6 mois'], [3, '3 mois'], [1, '1 mois']]

// « −4,2 kg », « +1 cm », « stable »
const gap = (d: number, unit: string) => (d === 0 ? 'stable' : (d > 0 ? '+' : '−') + fmtNum(Math.abs(d)) + ' ' + unit)
const monthName = (m: string) => { const s = MONTHS[parse(m + '-01').getMonth()]; return s[0].toUpperCase() + s.slice(1) + ' ' + m.slice(0, 4) }
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`

const toNum = (v: string) => {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : undefined
}

const stored = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const store = (key: string, v: string) => { try { localStorage.setItem(key, v) } catch { /* stockage indisponible : réglage non retenu */ } }

// Toutes les valeurs notées un jour donné, même si elles sont sur plusieurs lignes
const valuesOn = (measures: Measure[], date: string) =>
  Object.assign({}, ...measures.filter(m => m.date === date).sort((a, b) => a.updatedAt - b.updatedAt).map(m => m.values)) as Record<string, number>

// Mesures du corps : poids, mensurations et mesures personnelles, avec une courbe et tout l'historique
export function Body() {
  const custom = useLiveQuery(() => db.measureKinds.toArray()) ?? []
  const measures = useLiveQuery(() => db.measures.toArray())
  const kinds = [...BASE_MEASURES, ...custom]
  const [kind, setKind] = useState('weight')
  const [sheet, setSheet] = useState<'add' | 'kind' | 'del-kind' | null>(null)
  const [edit, setEdit] = useState<string | null>(null) // date de la mesure modifiée
  const [del, setDel] = useState<string | null>(null) // date de la valeur à supprimer
  const [all, setAll] = useState(false) // historique : cette mesure, ou toutes
  const [period, setPeriod] = useState(() => Number(stored(PERIOD_KEY)) || 0)
  const toast = useToast()
  // L'écart avec la mesure d'avant est facultatif, l'écart depuis le début est toujours affiché
  const [showPrev, setShowPrev] = useState(() => stored(PREV_KEY) === '1')
  const togglePrev = () => { setShowPrev(!showPrev); store(PREV_KEY, showPrev ? '0' : '1') }
  const pickPeriod = (n: number) => { setPeriod(n); store(PERIOD_KEY, String(n)) }
  if (!measures) return null

  const k = kinds.find(x => x.id === kind) ?? kinds[0]
  const pts = measureSeries(measures, k.id)
  const shown = lastMonths(pts, period, today())
  const first = pts[0], last = pts[pts.length - 1], prev = pts[pts.length - 2]
  const since = first && last && pts.length > 1 ? +(last.y - first.y).toFixed(1) : null
  const diff = last && prev ? +(last.y - prev.y).toFixed(1) : null
  const periodGap = period && shown.length > 1 ? +(shown[shown.length - 1].y - shown[0].y).toFixed(1) : null
  const ys = shown.map(p => p.y)
  const unitOf = (id: string) => kinds.find(x => x.id === id)?.unit ?? ''
  const nameOf = (id: string) => kinds.find(x => x.id === id)?.name

  const removeValue = async (date: string) => {
    const rows = measures.filter(m => m.date === date && m.values[k.id] != null)
    for (const m of rows) {
      const { [k.id]: _, ...values } = m.values
      if (Object.keys(values).length) await db.measures.put({ ...m, values, updatedAt: Date.now() })
      else await db.measures.delete(m.id)
    }
  }

  // Historique de toutes les mesures, jour par jour
  const days = [...new Set(measures.map(m => m.date))].sort().reverse()
  const dayMonths = new Map<string, string[]>()
  for (const d of days) dayMonths.set(d.slice(0, 7), [...(dayMonths.get(d.slice(0, 7)) ?? []), d])

  return (
    <>
      <div className="chips body-kinds" role="group" aria-label="Mesure">
        {kinds.map(x => <button key={x.id} aria-pressed={x.id === k.id} onClick={() => setKind(x.id)}>{x.name}</button>)}
        <button onClick={() => setSheet('kind')}>+ Autre</button>
      </div>

      <section className="card">
        <div className="body-head">
          <div>
            <span className="sub">{k.name}{last ? ' · ' + longDate(last.x).toLowerCase() : ''}</span>
            <span className="big">{last ? fmtNum(last.y) : '—'}<span className="unit">{k.unit}</span></span>
            {since != null && <span className="data"><b className="body-since">{gap(since, k.unit)}</b> depuis le début ({longDate(first.x).toLowerCase()} {first.x.slice(0, 4)})</span>}
            {showPrev && diff != null && <span className="data">{gap(diff, k.unit)} depuis la mesure d'avant</span>}
          </div>
        </div>
        {pts.length > 1 && (
          <div className="seg body-period" role="group" aria-label="Période de la courbe">
            {PERIODS.map(([n, l]) => <button key={n} aria-pressed={period === n} onClick={() => pickPeriod(n)}>{l}</button>)}
          </div>
        )}
        <LineChart points={shown} unit={k.unit} label={`${k.name}, mesure par mesure`} />
        {shown.length > 1 && (
          <p className="data body-stats">
            {periodGap != null && <><b className="body-since">{gap(periodGap, k.unit)}</b> sur la période · </>}
            plus bas {fmtNum(Math.min(...ys))} · plus haut {fmtNum(Math.max(...ys))} {k.unit} · {plural(shown.length, 'mesure')}
          </p>
        )}
        {pts.length > 1 && (
          <button className="link body-prev" aria-pressed={showPrev} onClick={togglePrev}>
            {showPrev ? 'Masquer l\'écart avec la mesure d\'avant' : 'Afficher l\'écart avec la mesure d\'avant'}
          </button>
        )}
        <button className="btn" onClick={() => setSheet('add')}>Noter une mesure</button>
      </section>

      {days.length > 0 && (
        <section className="card">
          <div className="body-hist-head">
            <h2>Historique</h2>
            <div className="seg" role="group" aria-label="Historique à afficher">
              <button aria-pressed={!all} onClick={() => setAll(false)}>{k.name}</button>
              <button aria-pressed={all} onClick={() => setAll(true)}>Tout</button>
            </div>
          </div>
          <p className="sub">Touche une ligne pour la modifier.</p>

          {!all && !pts.length && <p className="sub">Aucune valeur pour « {k.name} ».</p>}

          {!all && monthlyHistory(pts).map(m => (
            <div key={m.month} className="body-month">
              <h3 className="eyebrow">
                {monthName(m.month)} · {plural(m.points.length, 'mesure')}
                {m.change != null && <> · <span className="body-since">{gap(m.change, k.unit)}</span></>}
              </h3>
              <div className="list">
                {m.points.map(p => {
                  const i = pts.findIndex(x => x.x === p.x), before = pts[i - 1]
                  return (
                    <div key={p.x} className="li body-row">
                      <button className="body-edit" onClick={() => setEdit(p.x)} aria-label={`Modifier la mesure du ${longDate(p.x).toLowerCase()}`}>{longDate(p.x)}</button>
                      <span className="m-val">
                        {showPrev && before && <span className="data">{gap(+(p.y - before.y).toFixed(1), k.unit)}</span>}
                        <b className="data">{fmtNum(p.y)} {k.unit}</b>
                        <button className="link edit-del" aria-label={`Supprimer la mesure du ${longDate(p.x).toLowerCase()}`} onClick={() => setDel(p.x)}>×</button>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          {all && [...dayMonths].map(([month, list]) => (
            <div key={month} className="body-month">
              <h3 className="eyebrow">{monthName(month)} · {plural(list.length, 'jour')}</h3>
              <div className="list">
                {list.map(d => {
                  const v = valuesOn(measures, d)
                  return (
                    <button key={d} className="li body-row body-edit" onClick={() => setEdit(d)} aria-label={`Modifier les mesures du ${longDate(d).toLowerCase()}`}>
                      <span>{longDate(d)}</span>
                      <span className="data body-all">
                        {Object.entries(v).map(([id, n]) => <span key={id}>{nameOf(id) ?? 'Autre'} <b>{fmtNum(n)} {unitOf(id)}</b></span>)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </section>
      )}
      {custom.some(c => c.id === k.id) && (
        <button className="link danger-link" onClick={() => setSheet('del-kind')}>Supprimer la mesure « {k.name} »</button>
      )}

      {sheet === 'add' && <AddMeasure kinds={kinds} first={k.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); toast('Mesure enregistrée') }} />}
      {edit && (
        <AddMeasure kinds={kinds} first={k.id} editDate={edit} initial={valuesOn(measures, edit)}
          onClose={() => setEdit(null)} onSaved={() => { setEdit(null); toast('Mesure modifiée') }} />
      )}
      {del && (
        <ConfirmSheet danger title="Supprimer cette mesure ?" confirmLabel="Supprimer"
          text={`${k.name} du ${longDate(del).toLowerCase()} ${del.slice(0, 4)} : ${fmtNum(valuesOn(measures, del)[k.id] ?? 0)} ${k.unit}. Les autres mesures de ce jour sont gardées.`}
          onClose={() => setDel(null)}
          onConfirm={async () => { await removeValue(del); setDel(null); toast('Mesure supprimée') }} />
      )}
      {sheet === 'kind' && <NewKind onClose={() => setSheet(null)} onCreated={id => { setSheet(null); setKind(id) }} />}
      {sheet === 'del-kind' && (
        <ConfirmSheet danger title={`Supprimer « ${k.name} » ?`} text="Cette mesure et toutes ses valeurs seront effacées." confirmLabel="Supprimer"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            for (const p of pts) await removeValue(p.x)
            await db.measureKinds.delete(k.id)
            setKind('weight'); setSheet(null)
          }} />
      )}
    </>
  )
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
}

interface AddProps {
  kinds: MeasureKind[]
  first: string
  editDate?: string // modification des mesures d'un jour déjà noté
  initial?: Record<string, number>
  onClose: () => void
  onSaved: () => void
}

// Saisie d'une ou plusieurs mesures à une date. Une seule ligne par jour : les valeurs du même jour sont complétées.
// En modification, un champ vidé efface la valeur, et un changement de date déplace les valeurs.
function AddMeasure({ kinds, first, editDate, initial = {}, onClose, onSaved }: AddProps) {
  useEscape(onClose)
  const [date, setDate] = useState(editDate ?? today())
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(initial).map(([id, n]) => [id, fmtNum(n)])))
  const ordered = [...kinds.filter(k => k.id === first), ...kinds.filter(k => k.id !== first)]
  const values = Object.fromEntries(Object.entries(vals).flatMap(([k, v]) => (toNum(v) != null ? [[k, toNum(v)!]] : [])))
  const save = async () => {
    await db.transaction('rw', db.measures, async () => {
      if (editDate) {
        // On retire d'abord les valeurs du jour d'origine affichées dans le formulaire
        for (const m of await db.measures.where('date').equals(editDate).toArray()) {
          const rest = Object.fromEntries(Object.entries(m.values).filter(([id]) => !kinds.some(x => x.id === id)))
          if (Object.keys(rest).length) await db.measures.put({ ...m, values: rest, updatedAt: Date.now() })
          else await db.measures.delete(m.id)
        }
      }
      const same = await db.measures.where('date').equals(date).first()
      if (same) await db.measures.put({ ...same, values: { ...same.values, ...values }, updatedAt: Date.now() })
      else await db.measures.add({ id: newId(), date, values, updatedAt: Date.now() })
    })
    onSaved()
  }
  return (
    <div className="veil" onClick={onClose}>
      <div className="sheet picker" role="dialog" aria-modal="true" aria-labelledby="am-t" onClick={e => e.stopPropagation()}>
        <div className="picker-head">
          <h2 id="am-t">{editDate ? 'Modifier la mesure' : 'Noter une mesure'}</h2>
          <button className="link" onClick={onClose}>Fermer</button>
        </div>
        <div className="picker-list">
          <div className="field">
            <label htmlFor="am-d">Date</label>
            <input id="am-d" className="input" type="date" max={today()} value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <p className="sub">{editDate ? 'Vide un champ pour effacer cette valeur.' : 'Remplis seulement ce que tu as mesuré.'}</p>
          <div className="measure-grid">
            {ordered.map((k, i) => (
              <div key={k.id} className="field">
                <label htmlFor={'am-' + k.id}>{k.name} ({k.unit})</label>
                <input id={'am-' + k.id} className="input" inputMode="decimal" autoComplete="off" autoFocus={i === 0}
                  value={vals[k.id] ?? ''} onChange={e => setVals(v => ({ ...v, [k.id]: e.target.value }))} />
              </div>
            ))}
          </div>
        </div>
        <button className="btn" disabled={!date || !Object.keys(values).length} onClick={save}>Enregistrer</button>
      </div>
    </div>
  )
}

function NewKind({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  useEscape(onClose)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<'cm' | 'kg'>('cm')
  const create = async () => {
    const n = name.trim().replace(/\s+/g, ' ').slice(0, 40)
    const id = 'perso-' + (slug(n) || newId().slice(0, 8))
    await db.measureKinds.put({ id, name: n, unit })
    onCreated(id)
  }
  return (
    <div className="veil" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="nk-t" onClick={e => e.stopPropagation()}>
        <h2 id="nk-t">Nouvelle mesure</h2>
        <div className="field">
          <label htmlFor="nk-n">Nom</label>
          <input id="nk-n" className="input" autoFocus maxLength={40} placeholder="Ex. Mollet" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="seg" role="group" aria-label="Unité">
          {(['cm', 'kg'] as const).map(u => <button key={u} aria-pressed={unit === u} onClick={() => setUnit(u)}>{u}</button>)}
        </div>
        <button className="btn" disabled={!name.trim()} onClick={create}>Créer</button>
        <button className="btn soft" onClick={onClose}>Annuler</button>
      </div>
    </div>
  )
}
