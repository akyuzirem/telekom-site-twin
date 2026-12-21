// Hybrid site study: a telecom site with a PV array, a battery and a generator, run through a year of measured weather.
// Light and air temperature come from PVGIS (EU Joint Research Centre: SARAH-3 satellite irradiance, ERA5 air
// temperature) for 2023; the array's DC output per kWp comes from ges-twin's module chain; the site, its battery,
// generator and cabin are this twin's; the LFP battery's ageing comes from bess-twin. ges-twin and bess-twin have to sit
// next to this repository (or GES_TWIN_DIR / BESS_TWIN_DIR). Run: npx --yes tsx arastirma/hibrit.ts
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cloneSite, ratings, type Site, templateById } from '../src/layers/1-equipment'
import { type Scenario, type SimResult, simulate } from '../src/layers/3-calc'
import { REGION_OUTAGES } from './ortak'

const gesDir = process.env.GES_TWIN_DIR ?? resolve(import.meta.dirname, '../../ges-twin')
const bessDir = process.env.BESS_TWIN_DIR ?? resolve(import.meta.dirname, '../../bess-twin')
const gesCalc = await import(pathToFileURL(`${gesDir}/src/layers/3-calc/index.ts`).href)
const gesEquip = await import(pathToFileURL(`${gesDir}/src/layers/1-equipment/index.ts`).href)
const bessCalc = await import(pathToFileURL(`${bessDir}/src/layers/3-calc/index.ts`).href)
const bessEquip = await import(pathToFileURL(`${bessDir}/src/layers/1-equipment/index.ts`).href)

// ── Weather ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const YEAR = 2023
const HOURS = 8760
const UTC_OFFSET_H = 3
const CITIES = [
  { name: 'Antalya', lat: 36.9, lon: 30.8 },
  { name: 'Kahramanmaraş', lat: 37.58, lon: 36.93 },
  { name: 'Erzurum', lat: 39.9, lon: 41.27 },
]
/** Array tilts, facing south: about the yearly optimum at these latitudes, and a steep tilt off-grid designers use to
 * favour winter. */
const TILTS = [30, 55]
/** The monofacial module of ges-twin's catalogue, and the charge controller between the array and the 48 V bus. */
const MODULE = gesEquip.MODULES.find((m: { id: string }) => m.id === 'mono-550')
const MPPT_EFFICIENCY = 0.97 // temsili

type Weather = { airC: number[]; sun: number[]; pvPerKWp: number[] }
/** One year of hourly weather in local time (UTC+3) for a tilted, south-facing array. */
async function weather(lat: number, lon: number, tilt: number): Promise<Weather> {
  const url = `https://re.jrc.ec.europa.eu/api/v5_3/seriescalc?lat=${lat}&lon=${lon}&startyear=${YEAR}&endyear=${YEAR}&outputformat=json&components=1&angle=${tilt}&aspect=0`
  const rows: Record<string, number>[] = (await (await fetch(url)).json()).outputs.hourly
  if (rows.length !== HOURS) throw new Error(`PVGIS gave ${rows.length} hours`)
  // The series is in UTC; local hour i is UTC hour i − 3. The first three local hours borrow the last of the year.
  const at = (i: number) => rows[(i - UTC_OFFSET_H + HOURS) % HOURS]
  const airC: number[] = [], sun: number[] = [], pvPerKWp: number[] = []
  for (let i = 0; i < HOURS; i++) {
    const r = at(i)
    const poa = r['Gb(i)'] + r['Gd(i)'] + r['Gr(i)']
    airC.push(r.T2m)
    sun.push(poa / 1000)
    pvPerKWp.push(gesCalc.pvDcPerKwp(poa, r.T2m, MODULE.tempCoeffPmax) * MPPT_EFFICIENCY)
  }
  return { airC, sun, pvPerKWp }
}

const year = (w: Weather, extra: Partial<Scenario> = {}): Partial<Scenario> => ({
  hours: HOURS, startHour: 0, outsideByHour: w.airC, sunByHour: w.sun, pvPerKWpByHour: w.pvPerKWp, stepS: 300, ...extra,
})

/** Hours in the run the site was out of service, from the five-minute samples. */
const downH = (r: SimResult) => r.samples.filter((s) => !s.siteUp).length / 12

// ── LFP ageing, from bess-twin ────────────────────────────────────────────────────────────────────────────────────────
/** A prismatic LFP cell of bess-twin's catalogue stands in for the site's LFP string (temsili). */
const CELL = bessEquip.CELLS.find((c: { id: string }) => c.id === 'lfp-280')
/** The battery's duty over the year, as bess-twin's ageing model reads it, and the years to 80 % capacity. */
function lfpLife(site: Site, r: SimResult) {
  const kWh = ratings(site).nameplateKWh
  const socs = r.samples.map((s) => s.soc)
  const meanSoc = (socs.reduce((a, b) => a + b, 0) / socs.length) * 100
  // Mean daily swing of the state of charge.
  let swing = 0
  for (let d = 0; d < 365; d++) {
    const day = socs.slice(d * 288, (d + 1) * 288)
    swing += Math.max(...day) - Math.min(...day)
  }
  const dod = Math.max(1, (swing / 365) * 100)
  const discharging = r.samples.filter((s) => s.batteryKW < -0.05)
  const cRate = discharging.length ? discharging.reduce((a, s) => a - s.batteryKW, 0) / discharging.length / kWh : 0.05
  const cellTempC = r.samples.reduce((a, s) => a + s.cabinC, 0) / r.samples.length
  const duty = { cyclesPerDay: r.equivalentCycles / 365, dod, meanSoc, cellTempC, cRate }
  const to80 = bessCalc.agingProjection(CELL, duty, 40).to80 ?? 40
  return { ...duty, years80: Math.min(40, to80) }
}

// ── 1. Off-grid site: how much sun and battery take the generator off ─────────────────────────────────────────────────
const PV_KWP = [0, 3, 6, 9, 12]
const STRINGS = [1, 2, 4, 6]
/** Diesel at the pump, December 2026, TL/L (Paratic, 8 Dec 2026: 85.50 Istanbul, 86.92 Ankara). */
const DIESEL_TL_PER_L = 86

/** State of charge at which the generator stops, against the twin's default of 0.9; it starts at 0.3. */
const GEN_STOP_SOC = [0.9, 0.7, 0.5]

function offGridSite(pvKWp: number, strings: number, generator = true): Site {
  const s = cloneSite(templateById('sebekesiz').site)
  s.pvKWp = pvKWp
  s.battery = { ...s.battery, strings }
  s.generator = { ...s.generator, installed: generator }
  return s
}

// ── 2. Grid-connected rural site: PV against the grid bill, and the generator in the region's outages ────────────────
/** A year of outages drawn from the region's yearly count and mean duration (ELDER 2024), exponential durations, at
 * random times (seeded). */
function regionOutages(region: string, seed: number) {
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
    for (let k = 0; k < count; k++) list.push({ startMin: Math.floor(r() * (HOURS - 48) * 60), durationMin: -mean * Math.log(1 - r()) })
  }
  return list
}
function ruralSite(pvKWp: number, chemistry: 'vrla' | 'lfp'): Site {
  const s = cloneSite(templateById('kirsal').site)
  s.pvKWp = pvKWp
  s.battery = { ...s.battery, chemistry, soh: 0.9 }
  return s
}

// ── 3. A week without grid or generator: what the sun adds ───────────────────────────────────────────────────────────
/** Local hour of the year for a date and hour. */
const hourOf = (month: number, day: number, hour: number) => (Date.UTC(YEAR, month - 1, day, hour) - Date.UTC(YEAR, 0, 1)) / 3_600_000
const WEEK_H = 168
const WEEKS = [
  { name: '6 Şubat (deprem haftası)', start: hourOf(2, 6, 4) },
  { name: '15 Temmuz', start: hourOf(7, 15, 4) },
]

// ── Run ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const out: Record<string, unknown> = { year: YEAR, mpptEfficiency: MPPT_EFFICIENCY, module: MODULE.id, dieselTlPerL: DIESEL_TL_PER_L }
const resource: unknown[] = []
const offGrid: unknown[] = []
const tilt: unknown[] = []
const genStop: unknown[] = []
const solarOnly: unknown[] = []
const rural: unknown[] = []
const week: unknown[] = []

for (const city of CITIES) {
  const w30 = await weather(city.lat, city.lon, TILTS[0])
  const w55 = await weather(city.lat, city.lon, TILTS[1])
  const kWhPerKWp = (w: Weather) => w.pvPerKWp.reduce((a, b) => a + b, 0)
  const month = (w: Weather, m: number) => {
    const a = hourOf(m, 1, 0), b = m === 12 ? HOURS : hourOf(m + 1, 1, 0)
    return w.pvPerKWp.slice(a, b).reduce((x, y) => x + y, 0) / ((b - a) / 24)
  }
  resource.push({
    city: city.name,
    kWhPerKWp30: +kWhPerKWp(w30).toFixed(0), kWhPerKWp55: +kWhPerKWp(w55).toFixed(0),
    dailyByMonth30: Array.from({ length: 12 }, (_, m) => +month(w30, m + 1).toFixed(2)),
    dailyByMonth55: Array.from({ length: 12 }, (_, m) => +month(w55, m + 1).toFixed(2)),
    airC: { min: Math.min(...w30.airC), max: Math.max(...w30.airC), mean: +(w30.airC.reduce((a, b) => a + b, 0) / HOURS).toFixed(1) },
  })

  // 1. Off-grid sizing at the yearly tilt, and the two tilts at one size.
  for (const pv of PV_KWP) {
    for (const strings of STRINGS) {
      const site = offGridSite(pv, strings)
      const r = simulate(site, year(w30))
      const life = lfpLife(site, r)
      offGrid.push({
        city: city.name, pvKWp: pv, strings, batteryKWh: ratings(site).nameplateKWh,
        fuelL: +r.fuelL.toFixed(0), fuelTL: Math.round(r.fuelL * DIESEL_TL_PER_L), genRunH: +r.genRunH.toFixed(0), genStarts: r.genStarts,
        pvKWh: +r.pvKWh.toFixed(0), downH: downH(r), cyclesPerY: +r.equivalentCycles.toFixed(0),
        meanSoc: +life.meanSoc.toFixed(0), dailyDoD: +life.dod.toFixed(0), cabinMeanC: +life.cellTempC.toFixed(1), lfpYears80: +life.years80.toFixed(1),
      })
    }
  }
  for (const [deg, w] of [[30, w30], [55, w55]] as const) {
    const r = simulate(offGridSite(6, 2), year(w))
    tilt.push({ city: city.name, tiltDeg: deg, fuelL: +r.fuelL.toFixed(0), genRunH: +r.genRunH.toFixed(0), pvKWh: +r.pvKWh.toFixed(0) })
  }
  // Where the generator stops: at 90 % (the twin's default) the battery is too full for the next day's sun.
  for (const pv of [6, 12]) {
    for (const strings of [2, 4, 6]) {
      for (const stop of GEN_STOP_SOC) {
        const site = offGridSite(pv, strings)
        const r = simulate(site, year(w30, { genStopSoc: stop }))
        genStop.push({
          city: city.name, pvKWp: pv, strings, stopSoc: stop, fuelL: +r.fuelL.toFixed(0), genRunH: +r.genRunH.toFixed(0), genStarts: r.genStarts,
          pvKWh: +r.pvKWh.toFixed(0), downH: downH(r), lfpYears80: +lfpLife(site, r).years80.toFixed(1),
        })
      }
    }
  }
  // Sun and battery alone, no generator: hours out of service in the year.
  for (const pv of [6, 12]) {
    for (const strings of [2, 6]) {
      for (const [deg, w] of [[30, w30], [55, w55]] as const) {
        const r = simulate(offGridSite(pv, strings, false), year(w))
        solarOnly.push({ city: city.name, pvKWp: pv, strings, tiltDeg: deg, downH: downH(r), availability: +(1 - downH(r) / HOURS).toFixed(4) })
      }
    }
  }

  // 2. Grid-connected rural site. Kahramanmaraş has no region in the outage table: its outages are left out.
  const region = REGION_OUTAGES[city.name] ? city.name : null
  const outages = region ? regionOutages(region, 7) : []
  for (const chem of ['vrla', 'lfp'] as const) {
    for (const pv of [0, 3, 6]) {
      const r = simulate(ruralSite(pv, chem), year(w30, { outage: null, outages }))
      rural.push({
        city: city.name, chemistry: chem, pvKWp: pv, outages: outages.length,
        gridKWh: +r.gridKWh.toFixed(0), pvKWh: +r.pvKWh.toFixed(0), fuelL: +r.fuelL.toFixed(1), genRunH: +r.genRunH.toFixed(1), downH: downH(r),
      })
    }
  }

  // 3. A week with neither grid nor generator, from a date: when the site goes dark, and how long it is out.
  for (const wk of WEEKS) {
    const slice = (list: number[]) => list.slice(wk.start, wk.start + WEEK_H)
    const weekOf = { outsideByHour: slice(w30.airC), sunByHour: slice(w30.sun), pvPerKWpByHour: slice(w30.pvPerKWp) }
    for (const [label, chem, strings] of [['VRLA 2 dizi', 'vrla', 2], ['LFP 2 dizi', 'lfp', 2], ['LFP 4 dizi', 'lfp', 4]] as const) {
      for (const pv of [0, 3, 6]) {
        const s = ruralSite(pv, chem)
        s.battery.strings = strings
        s.generator.installed = false
        const r = simulate(s, { hours: WEEK_H, startHour: 4, ...weekOf, outage: { startMin: 0, durationMin: WEEK_H * 60 }, shedOn: 'outage', stepS: 300 })
        week.push({
          city: city.name, week: wk.name, battery: label, pvKWp: pv,
          firstDownH: r.siteDownMin === null ? null : +(r.siteDownMin / 60).toFixed(1), upShare: +(1 - downH(r) / WEEK_H).toFixed(3),
        })
      }
    }
  }
  console.log(`${city.name} bitti`)
}

Object.assign(out, { resource, offGrid, tilt, genStop, solarOnly, rural, week })
writeFileSync(new URL('./sonuc/hibrit.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
console.table(resource.map((r) => { const { dailyByMonth30, dailyByMonth55, ...rest } = r as Record<string, unknown>; return rest }))
console.table(offGrid.filter((r) => (r as { strings: number }).strings === 2))
console.table(tilt)
console.table(genStop)
console.table(solarOnly)
console.table(rural)
console.table(week)
