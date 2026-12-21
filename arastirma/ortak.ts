// Shared pieces of the outage studies: real hourly air temperatures and a year of outages through the twin.
import { gunzipSync } from 'node:zlib'
import { cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { type Scenario, simulate } from '../src/layers/3-calc'

export const STATIONS = [
  { name: 'Antalya', id: '173000' },
  { name: 'Diyarbakır', id: '172800' },
  { name: 'Ankara', id: '171300' },
  { name: 'Erzurum', id: '170960' },
]
export const YEAR = 2024
const UTC_OFFSET_H = 3
/** Outages start every this many hours through the year. */
export const START_EVERY_H = 3
/** Each run follows the outage this long; a site still up at the end counts as lasting at least this long. */
export const RUN_H = 12
/** Mean outage durations in Turkey, 2024 (TEDAŞ 2024 sector report, Figures 13–16): unannounced 1099 min / 17.8,
 * announced 721 min / 3.37. Durations are taken as exponential around these means (an assumption: the report gives
 * means only). */
export const MEAN_UNANNOUNCED_MIN = 1099 / 17.8
export const MEAN_ANNOUNCED_MIN = 721 / 3.37

/** Outages per customer in each station's distribution region, 2024: total minutes and count a year, announced and
 * unannounced (ELDER Elektrik Dağıtım Sektör Raporu 2024, pp. 13–14, OKSÜRE and OKSIK tables). Short outages of three
 * minutes or less are left out: the battery bridges them. The mean duration is minutes over count; counts are given
 * to one decimal, so a region with few outages (Ankara, 1.4 announced) carries a rounding error of several percent. */
export const REGION_OUTAGES: Record<string, { announced: { min: number; perY: number }; unannounced: { min: number; perY: number } }> = {
  Antalya: { announced: { min: 979.8, perY: 4.5 }, unannounced: { min: 1223.0, perY: 15.1 } },
  Diyarbakır: { announced: { min: 2232.3, perY: 12.8 }, unannounced: { min: 3605.3, perY: 54.4 } },
  Ankara: { announced: { min: 421.0, perY: 1.4 }, unannounced: { min: 938.7, perY: 15.5 } },
  Erzurum: { announced: { min: 1136.8, perY: 5.4 }, unannounced: { min: 1450.3, perY: 15.7 } },
}

/** A year of outages drawn from the region's yearly count and mean duration (ELDER 2024), exponential durations, at
 * random times (seeded). */
export function regionOutages(region: string, seed: number, hours: number) {
  let s = seed >>> 0
  const r = () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
  const o = REGION_OUTAGES[region]
  const list: { startMin: number; durationMin: number }[] = []
  for (const kind of [o.announced, o.unannounced]) {
    const mean = kind.min / kind.perY
    const count = Math.round(kind.perY)
    for (let k = 0; k < count; k++) list.push({ startMin: Math.floor(r() * (hours - 48) * 60), durationMin: -mean * Math.log(1 - r()) })
  }
  return list
}

export type Layout = { id: string; name: string; cooling: Site['cooling'] }
export const LAYOUTS: Layout[] = [
  { id: 'klima', name: 'Yalnız klima', cooling: { type: 'klima', klimaKW: 2.5, cop: 3, exchangerWPerK: 0, fanKW: 0, setpointC: 25 } },
  { id: 'hibrit', name: 'Klima + DC eşanjör', cooling: { type: 'hibrit', klimaKW: 2.5, cop: 3, exchangerWPerK: 80, fanKW: 0.15, setpointC: 25 } },
  { id: 'esanjor', name: 'Yalnız DC eşanjör', cooling: { type: 'esanjor', klimaKW: 0, cop: 3, exchangerWPerK: 80, fanKW: 0.15, setpointC: 35 } },
]

/** Hourly air temperature for a year in local time (UTC+3), gaps filled linearly. NOAA ISD-lite. */
export async function hourly(station: string, year = YEAR): Promise<number[]> {
  const url = `https://noaa-isd-pds.s3.amazonaws.com/isd-lite/data/${year}/${station}-99999-${year}.gz`
  const text = gunzipSync(Buffer.from(await (await fetch(url)).arrayBuffer())).toString()
  const hours = 366 * 24
  const t: (number | null)[] = new Array(hours).fill(null)
  for (const line of text.split('\n')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 5 || f[4] === '-9999') continue
    const at = (Date.UTC(+f[0], +f[1] - 1, +f[2], +f[3]) - Date.UTC(year, 0, 1)) / 3_600_000 + UTC_OFFSET_H
    if (at >= 0 && at < hours) t[at] = +f[4] / 10
  }
  const known = t.flatMap((v, i) => (v === null ? [] : [i]))
  return t.map((v, i) => {
    if (v !== null) return v
    const after = known.find((k) => k > i) ?? known[known.length - 1]
    const before = [...known].reverse().find((k) => k < i) ?? known[0]
    if (after === before) return t[after] as number
    return (t[before] as number) + (((t[after] as number) - (t[before] as number)) * (i - before)) / (after - before)
  })
}

/** The rural template with a cooling layout and battery chemistry, health 90 %, no generator. */
export function ruralSite(layout: Layout, chemistry: 'vrla' | 'lfp'): Site {
  const s = cloneSite(templateById('kirsal').site)
  s.cooling = { ...layout.cooling }
  s.battery = { ...s.battery, chemistry, soh: 0.9 }
  s.generator = { ...s.generator, installed: false }
  return s
}

export type Run = { day: number; hour: number; outsideC: number; heatMin: number | null; batteryMin: number | null; shedMin: number | null }

/** An outage starting every START_EVERY_H hours of the year (or every `everyH`), each followed for RUN_H hours. A run
 * may begin `leadH` hours before its outage (for what the site does ahead of an announced one); times count from the
 * outage. */
export function runs(s: Site, temps: number[], extra: Partial<Scenario> = {}, everyH = START_EVERY_H, leadH = 0): Run[] {
  const out: Run[] = []
  const since = (m: number | null) => (m === null ? null : Math.max(0, m - leadH * 60))
  for (let at = Math.ceil(leadH / everyH) * everyH; at + RUN_H + 1 < temps.length; at += everyH) {
    const from = at - leadH
    const startHour = from % 24
    const outsideAt = (hour: number) => {
      const i = from + ((hour - startHour + 24) % 24)
      const lo = Math.floor(i)
      return temps[lo] + (temps[Math.min(lo + 1, temps.length - 1)] - temps[lo]) * (i - lo)
    }
    const r = simulate(s, {
      hours: RUN_H + leadH, startHour, outsideAt, outage: { startMin: leadH * 60, durationMin: RUN_H * 60 }, generatorFails: true, stepS: 60, ...extra,
    })
    out.push({ day: Math.floor(at / 24), hour: at % 24, outsideC: temps[at], heatMin: since(r.overheatMin), batteryMin: since(r.siteDownMin), shedMin: since(r.shedMin) })
  }
  return out
}

/** Minutes until the site is lost, to heat or to the battery. */
export const lostAt = (r: Run) => Math.min(r.heatMin ?? Number.POSITIVE_INFINITY, r.batteryMin ?? Number.POSITIVE_INFINITY)
export const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
export const july = (r: Run) => r.day >= 182 && r.day < 213
export const hours = (m: number) => (Number.isNaN(m) ? null : Number.isFinite(m) ? +(m / 60).toFixed(1) : null)
/** Chance that an outage of exponential length around a mean outlasts the site, over all start times. */
export const lossChance = (rs: Run[], meanMin: number) => rs.reduce((sum, r) => sum + Math.exp(-lostAt(r) / meanMin), 0) / rs.length
