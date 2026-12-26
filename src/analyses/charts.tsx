import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, fmtFull, fmtShort, isoDate, mondayOf, parseDate } from '../domain/dates'

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } } as const
const margin = { top: 12, right: 12, bottom: 0, left: 0 }

function Tip({ value, label }: { value: string; label: string }) {
  return <div className="tip"><b className="num">{value}</b><span className="muted">{label}</span></div>
}

/** Zone entre deux valeurs, du jour `from` au jour `to` compris. */
export interface Band { from: string; to: string; min: number; max: number; strong?: boolean }

export interface TrendPoint { date: string; value: number; detail?: string }

/** Évolution dans le temps. L'axe respecte les vraies dates : une coupure se voit. */
export function TrendChart({ points, format, reversed, goal, bands = [], caption }: {
  points: TrendPoint[]
  format: (v: number) => string
  /** Pour une allure : plus bas est meilleur, donc affiché plus haut. */
  reversed?: boolean
  /** Objectif : ligne pointillée horizontale, toujours visible dans le graphique. */
  goal?: number
  /** Fourchettes visées, en zones grises (`strong` : plus foncée). L'axe des dates va jusqu'à la dernière. */
  bands?: Band[]
  caption: string
}) {
  const detailed = points.some((p) => p.detail)
  const data = points.map((p) => ({ ...p, t: parseDate(p.date).getTime() }))
  const time = (iso: string) => parseDate(iso).getTime()
  const start = time(points[0]!.date)
  const end = Math.max(time(points.at(-1)!.date), ...bands.map((b) => time(addDays(b.to, 1))))
  const areas = bands.map((b) => ({ ...b, x1: Math.max(start, time(b.from)), x2: Math.min(end, time(addDays(b.to, 1))) })).filter((b) => b.x2 > b.x1)
  return (
    <>
      <div className="chart" role="img" aria-label={`${caption} : de ${format(points[0]!.value)} à ${format(points.at(-1)!.value)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="t" type="number" scale="time" domain={bands.length ? [start, end] : ['dataMin', 'dataMax']} tickFormatter={(t: number) => fmtShort(isoDate(new Date(t)))} minTickGap={32} {...axis} />
            <YAxis domain={['auto', 'auto']} reversed={reversed} width={52} tickFormatter={format} tickCount={5} {...axis} />
            <Tooltip cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }} isAnimationActive={false} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as TrendPoint | undefined
              return active && p ? <Tip value={format(p.value)} label={[fmtFull(p.date), p.detail].filter(Boolean).join(', ')} /> : null
            }} />
            {areas.map((b) => <ReferenceArea key={`${b.from}-${b.to}`} x1={b.x1} x2={b.x2} y1={b.min} y2={b.max} ifOverflow="extendDomain" stroke="none" fill="var(--sr-accent)" fillOpacity={b.strong ? 0.28 : 0.12} />)}
            {goal !== undefined && <ReferenceLine y={goal} ifOverflow="extendDomain" stroke="var(--sr-accent)" strokeWidth={1.5} strokeDasharray="6 4" />}
            <Line dataKey="value" type="linear" stroke="var(--series)" strokeWidth={2} isAnimationActive={false}
              dot={data.length > 30 ? false : { r: 4, fill: 'var(--series)', stroke: 'var(--surface)', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: 'var(--series)', stroke: 'var(--surface)', strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="table">
        <summary>Voir les valeurs</summary>
        <table>
          <thead><tr><th>Date</th>{detailed && <th>Série</th>}<th>Valeur</th></tr></thead>
          <tbody>{[...points].reverse().map((p) => <tr key={p.date}><td>{fmtFull(p.date)}</td>{detailed && <td>{p.detail}</td>}<td>{format(p.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  )
}

/** Graduations rondes dans l'unité affichée (kg, heures, km). */
export function niceTicks(max: number, unit = 1): number[] {
  const raw = max / unit / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw)! * power * unit
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step)
}

/** Volume par semaine en courbe : lisible même sur « Tout », où des barres deviendraient des traits. */
export function WeekLine({ weeks, format, formatAxis, axisUnit, caption }: {
  weeks: { week: string; value: number }[]
  format: (v: number) => string
  formatAxis: (v: number) => string
  axisUnit: number
  caption: string
}) {
  const ticks = niceTicks(Math.max(...weeks.map((w) => w.value)), axisUnit)
  // La semaine en cours est incomplète : point creux, pour ne pas la lire comme une baisse.
  const running = weeks.at(-1)!.week === mondayOf(isoDate())
  return (
    <>
      <div className="chart" role="img" aria-label={`${caption}, dernière semaine : ${format(weeks.at(-1)!.value)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={weeks} margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="week" tickFormatter={fmtShort} minTickGap={24} {...axis} />
            <YAxis width={52} tickFormatter={formatAxis} ticks={ticks} domain={[0, ticks.at(-1)!]} interval={0} {...axis} />
            <Tooltip cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }} isAnimationActive={false} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as { week: string; value: number } | undefined
              return active && p ? <Tip value={format(p.value)} label={`Semaine du ${fmtShort(p.week)}${running && p.week === weeks.at(-1)!.week ? ', en cours' : ''}`} /> : null
            }} />
            {/* Segments droits : une courbe lissée dessinerait des valeurs qui n'existent pas entre deux semaines. */}
            <Line dataKey="value" type="linear" stroke="var(--series)" strokeWidth={2.5} isAnimationActive={false}
              dot={({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) => {
                const open = running && index === weeks.length - 1
                if (!open && weeks.length > 20) return <g key={index} />
                return <circle key={index} cx={cx} cy={cy} r={open ? 5 : 3} fill={open ? 'var(--surface)' : 'var(--series)'} stroke={open ? 'var(--series)' : 'var(--surface)'} strokeWidth={2} />
              }}
              activeDot={{ r: 6, fill: 'var(--series)', stroke: 'var(--surface)', strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {running && <p className="muted small">Point creux : semaine en cours, incomplète.</p>}
      <details className="table">
        <summary>Voir les valeurs</summary>
        <table>
          <thead><tr><th>Semaine du</th><th>Total</th></tr></thead>
          <tbody>{[...weeks].reverse().map((w) => <tr key={w.week}><td>{fmtFull(w.week)}</td><td>{format(w.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  )
}

/**
 * Couleurs des séries superposées, toutes issues de la charte : rouge pour la série principale,
 * graphite pour la comparaison, puis alerte et succès quand il en faut davantage.
 */
export const SERIES_COLORS = ['var(--sr-primary)', 'var(--sr-accent)', 'var(--sr-warning)', 'var(--sr-success)']

/** Un tracé par série, pour les distinguer sans la couleur. */
export const SERIES_DASHES = [undefined, '8 4', '2 4', '10 4 2 4']

export interface Series { key: string; label: string; color: string; dash?: string; points: TrendPoint[] }

/** Plusieurs courbes sur le même axe de temps (charge et 1RM, ou plusieurs exercices). */
export function MultiTrend({ series, format, caption }: { series: Series[]; format: (v: number) => string; caption: string }) {
  const all = series.flatMap((s) => s.points.map((p) => parseDate(p.date).getTime()))
  const domain = [Math.min(...all), Math.max(...all)]
  const many = series.some((s) => s.points.length > 30)
  return (
    <>
      <div className="chart chart-tall" role="img" aria-label={caption}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="t" type="number" scale="time" domain={domain} allowDuplicatedCategory={false} tickFormatter={(t: number) => fmtShort(isoDate(new Date(t)))} minTickGap={32} {...axis} />
            <YAxis dataKey="value" domain={['auto', 'auto']} width={52} tickFormatter={format} tickCount={5} {...axis} />
            <Tooltip cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }} isAnimationActive={false} content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const date = (payload[0]!.payload as TrendPoint).date
              return (
                <div className="tip">
                  <span className="muted">{fmtFull(date)}</span>
                  {payload.map((e) => <span key={String(e.name)} className="tip-row"><i style={{ background: e.color }} />{e.name} : <b className="num">{format(Number(e.value))}</b></span>)}
                </div>
              )
            }} />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }} />
            {series.map((s) => (
              <Line key={s.key} name={s.label} data={s.points.map((p) => ({ ...p, t: parseDate(p.date).getTime() }))} dataKey="value" type="linear"
                stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} isAnimationActive={false}
                dot={many ? false : { r: 3, fill: s.color, stroke: 'var(--surface)', strokeWidth: 1.5, strokeDasharray: 'none' }} activeDot={{ r: 5, fill: s.color, stroke: 'var(--surface)', strokeWidth: 2, strokeDasharray: 'none' }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="table">
        <summary>Voir les valeurs</summary>
        <table>
          <thead><tr><th>Date</th><th>Courbe</th><th>Valeur</th></tr></thead>
          <tbody>{series.flatMap((s) => s.points.map((p) => ({ s, p }))).sort((a, b) => b.p.date.localeCompare(a.p.date)).map(({ s, p }) => (
            <tr key={s.key + p.date}><td>{fmtFull(p.date)}</td><td>{s.label}</td><td>{format(p.value)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </>
  )
}

/** Toile d'araignée : une branche par axe, période choisie en rouge, période précédente en graphite. */
export function RadarWeb({ axes, current, previous, caption }: {
  axes: string[]
  current: number[]
  previous?: number[]
  caption: string
}) {
  const data = axes.map((name, i) => ({ name, current: current[i]!, previous: previous?.[i] ?? 0 }))
  return (
    <>
    <div className="chart chart-radar" role="img" aria-label={caption}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
          <PolarGrid stroke="var(--line)" />
          <PolarAngleAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 12 }} />
          {previous && <Radar name="Période précédente" dataKey="previous" stroke="var(--sr-accent)" strokeDasharray="6 4" fill="var(--sr-accent)" fillOpacity={0.08} isAnimationActive={false} />}
          <Radar name="Période choisie" dataKey="current" stroke="var(--sr-primary)" strokeWidth={2} fill="var(--sr-primary)" fillOpacity={0.18} isAnimationActive={false} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
    <details className="table">
      <summary>Voir les valeurs</summary>
      <table>
        <thead><tr><th>Catégorie</th>{previous && <th>Avant</th>}<th>Période choisie</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.name}><td>{d.name}</td>{previous && <td>{d.previous}</td>}<td>{d.current}</td></tr>)}</tbody>
      </table>
    </details>
    </>
  )
}

export const NoData = ({ children }: { children: string }) => <p className="muted">{children}</p>
/** Barres empilées par semaine : une couleur par catégorie (qualités semaine par semaine). */
export function WeekStack({ weeks, keys, caption }: {
  weeks: ({ week: string } & Record<string, number | string>)[]
  keys: { key: string; label: string; color: string }[]
  caption: string
}) {
  return (
    <>
    <div className="chart chart-tall" role="img" aria-label={caption}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={weeks} margin={margin}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="week" tickFormatter={(w: string) => fmtShort(w)} minTickGap={16} {...axis} />
          <YAxis allowDecimals={false} width={28} {...axis} />
          <Tooltip cursor={{ fill: 'var(--sr-surface-muted)' }} isAnimationActive={false} content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null
            const rows = payload.filter((p) => Number(p.value) > 0)
            return (
              <div className="tip">
                <b>Semaine du {fmtShort(String(label))}</b>
                {rows.map((p) => <span key={String(p.dataKey)} className="muted">{p.name} : {p.value} séance{Number(p.value) > 1 ? 's' : ''}</span>)}
              </div>
            )
          }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {keys.map((k) => <Bar key={k.key} dataKey={k.key} name={k.label} stackId="s" fill={k.color} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
    <details className="table">
      <summary>Voir les valeurs</summary>
      <table>
        <thead><tr><th>Semaine du</th><th>Séances</th></tr></thead>
        <tbody>{[...weeks].reverse().map((w) => (
          <tr key={w.week}><td className="nowrap" style={{ paddingLeft: 0 }}>{fmtShort(w.week)}</td><td>{keys.filter((k) => Number(w[k.key]) > 0).map((k) => `${k.label} ${w[k.key]}`).join(', ') || 'Aucune'}</td></tr>
        ))}</tbody>
      </table>
    </details>
    </>
  )
}
