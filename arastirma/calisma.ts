// Study: during a grid outage with no generator, what ends a telecom site first, the battery or the heat?
// Runs the twin's own time-stepped simulation (src/layers/3-calc/sim.ts) with real 2024 hourly air temperatures
// (NOAA ISD-lite) for four Turkish stations, three cooling layouts and two battery chemistries.
// Run: npx --yes tsx arastirma/calisma.ts   (writes arastirma/sonuc/calisma.json and prints a table)
import { mkdirSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { simulate } from '../src/layers/3-calc'

const STATIONS = [
  { name: 'Antalya', id: '173000' },
  { name: 'Diyarbakır', id: '172800' },
  { name: 'Ankara', id: '171300' },
  { name: 'Erzurum', id: '170960' },
]
const YEAR = 2024
const UTC_OFFSET_H = 3
/** Outages start every this many hours through the year. */
const START_EVERY_H = 3
/** Each run follows the outage this long; a site still up at the end counts as lasting at least this long. */
const RUN_H = 12
/** Mean outage durations in Turkey, 2024 (TEDAŞ 2024 sector report, Figures 13–16): unannounced 1099 min / 17.8,
 * announced 721 min / 3.37. Durations are taken as exponential around these means (an assumption: the report gives
 * means only). */
const MEAN_UNANNOUNCED_MIN = 1099 / 17.8
const MEAN_ANNOUNCED_MIN = 721 / 3.37

type Layout = { id: string; name: string; cooling: Site['cooling'] }
const LAYOUTS: Layout[] = [
  { id: 'klima', name: 'Yalnız klima', cooling: { type: 'klima', klimaKW: 2.5, cop: 3, exchangerWPerK: 0, fanKW: 0, setpointC: 25 } },
  { id: 'hibrit', name: 'Klima + DC eşanjör', cooling: { type: 'hibrit', klimaKW: 2.5, cop: 3, exchangerWPerK: 80, fanKW: 0.15, setpointC: 25 } },
  { id: 'esanjor', name: 'Yalnız DC eşanjör', cooling: { type: 'esanjor', klimaKW: 0, cop: 3, exchangerWPerK: 80, fanKW: 0.15, setpointC: 35 } },
]
const CHEMISTRIES = ['vrla', 'lfp'] as const

async function hourly(station: string): Promise<number[]> {
  const url = `https://noaa-isd-pds.s3.amazonaws.com/isd-lite/data/${YEAR}/${station}-99999-${YEAR}.gz`
  const text = gunzipSync(Buffer.from(await (await fetch(url)).arrayBuffer())).toString()
  const hours = 366 * 24
  const t: (number | null)[] = new Array(hours).fill(null)
  for (const line of text.split('\n')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 5 || f[4] === '-9999') continue
    const at = (Date.UTC(+f[0], +f[1] - 1, +f[2], +f[3]) - Date.UTC(YEAR, 0, 1)) / 3_600_000 + UTC_OFFSET_H
    if (at >= 0 && at < hours) t[at] = +f[4] / 10
  }
  // Fill gaps linearly between known hours (local time from here on).
  const known = t.flatMap((v, i) => (v === null ? [] : [i]))
  return t.map((v, i) => {
    if (v !== null) return v
    const after = known.find((k) => k > i) ?? known[known.length - 1]
    const before = [...known].reverse().find((k) => k < i) ?? known[0]
    if (after === before) return t[after] as number
    return (t[before] as number) + (((t[after] as number) - (t[before] as number)) * (i - before)) / (after - before)
  })
}

function site(layout: Layout, chemistry: 'vrla' | 'lfp'): Site {
  const s = cloneSite(templateById('kirsal').site)
  s.cooling = { ...layout.cooling }
  s.battery = { ...s.battery, chemistry, soh: 0.9 }
  s.generator = { ...s.generator, installed: false }
  return s
}

type Run = { day: number; hour: number; outsideC: number; heatMin: number | null; batteryMin: number | null }

function runs(s: Site, temps: number[]): Run[] {
  const out: Run[] = []
  for (let at = 0; at + RUN_H + 1 < temps.length; at += START_EVERY_H) {
    const startHour = at % 24
    const outsideAt = (hour: number) => {
      const i = at + ((hour - startHour + 24) % 24)
      const lo = Math.floor(i)
      return temps[lo] + (temps[Math.min(lo + 1, temps.length - 1)] - temps[lo]) * (i - lo)
    }
    const r = simulate(s, { hours: RUN_H, startHour, outsideAt, outage: { startMin: 0, durationMin: RUN_H * 60 }, generatorFails: true, stepS: 60 })
    out.push({ day: Math.floor(at / 24), hour: startHour, outsideC: temps[at], heatMin: r.overheatMin, batteryMin: r.siteDownMin })
  }
  return out
}

const lostAt = (r: Run) => Math.min(r.heatMin ?? Infinity, r.batteryMin ?? Infinity)
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const july = (r: Run) => r.day >= 182 && r.day < 213

function summary(all: Run[]) {
  // A cabin already past the limit before the outage (an exchanger alone on a hot day) is a design problem, not an
  // outage one: it is counted on its own and left out of the outage figures.
  const preHot = all.filter((r) => r.heatMin === 0)
  const rs = all.filter((r) => r.heatMin !== 0)
  const lost = rs.map(lostAt)
  const hot = rs.filter((r) => r.heatMin !== null && r.heatMin <= (r.batteryMin ?? Infinity))
  const pLoss = (mean: number) => lost.reduce((sum, t) => sum + Math.exp(-t / mean), 0) / lost.length
  const jul = rs.filter(july).map(lostAt)
  if (!jul.length) jul.push(Number.NaN)
  const h = (m: number) => (Number.isNaN(m) ? null : Number.isFinite(m) ? +(m / 60).toFixed(1) : null)
  return {
    preHotShare: +(preHot.length / all.length).toFixed(3),
    julyPreHotShare: +(preHot.filter(july).length / all.filter(july).length).toFixed(3),
    medianH: h(median(lost)),
    julyMedianH: h(median(jul)),
    julyWorstH: h(Math.min(...jul)),
    heatFirstShare: +(hot.length / rs.length).toFixed(3),
    julyHeatFirstShare: rs.some(july) ? +(rs.filter((r) => july(r) && hot.includes(r)).length / rs.filter(july).length).toFixed(3) : null,
    lossUnannounced: +pLoss(MEAN_UNANNOUNCED_MIN).toFixed(4),
    lossAnnounced: +pLoss(MEAN_ANNOUNCED_MIN).toFixed(4),
  }
}

const results: Record<string, unknown>[] = []
for (const st of STATIONS) {
  const temps = await hourly(st.id)
  for (const layout of LAYOUTS) {
    for (const chemistry of CHEMISTRIES) {
      const s = summary(runs(site(layout, chemistry), temps))
      results.push({ station: st.name, layout: layout.name, chemistry, ...s })
    }
  }
}
mkdirSync(new URL('./sonuc/', import.meta.url), { recursive: true })
writeFileSync(new URL('./sonuc/calisma.json', import.meta.url), `${JSON.stringify({ year: YEAR, runH: RUN_H, startEveryH: START_EVERY_H, results }, null, 2)}\n`)
console.table(results)
