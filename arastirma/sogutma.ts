// Cooling options study: what keeps a telecom cabin cool when its air conditioner has lost the grid? A DC fan with a
// heat exchanger, filtered outside air, a 48 V air conditioner on the battery, a phase change material and cooling the
// cabin down before an announced outage, alone and together.
//  1. A year of outages without a generator (NOAA 2024 temperatures, ELDER 2024 regional outages): losses a year.
//  2. Six measured weeks without the grid (PVGIS 2023), sun, battery and a generator that rests: fuel.
//  3. The electricity the cabin's cooling takes in a normal year.
// Run: npx --yes tsx arastirma/sogutma.ts   (one process per station; writes arastirma/sonuc/sogutma.json)
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { cloneSite, OUTAGE_COOLING, type Site, templateById } from '../src/layers/1-equipment'
import { WEEKS } from '../src/layers/2-site'
import { simulate } from '../src/layers/3-calc'
import { hourly, hours, july, LAYOUTS, lossChance, lostAt, median, REGION_OUTAGES, type Run, runs, ruralSite, STATIONS } from './ortak'

type Cooling = Site['cooling']
const klima = LAYOUTS[0].cooling, fan = LAYOUTS[1].cooling
const freshAir: Cooling = { ...fan, ...OUTAGE_COOLING.disHava }
const DC = OUTAGE_COOLING.dcKlima, PCM = OUTAGE_COOLING.pcm, PRECOOL = OUTAGE_COOLING.precool
const LEAD_H = PRECOOL.leadMin / 60

type Option = { id: string; name: string; cooling: Cooling; precool?: typeof PRECOOL }
const OPTIONS: Option[] = [
  { id: 'klima', name: 'Yalnız klima (bugün)', cooling: klima },
  { id: 'fan', name: 'DC fan (eşanjör)', cooling: fan },
  { id: 'hava', name: 'Doğrudan dış hava', cooling: freshAir },
  { id: 'dcklima', name: 'DC klima', cooling: { ...klima, dcKlima: DC } },
  { id: 'pcm', name: 'Isı deposu (PCM)', cooling: { ...klima, pcm: PCM } },
  { id: 'on', name: 'Ön soğutma', cooling: klima, precool: PRECOOL },
  { id: 'fan+dcklima', name: 'DC fan + DC klima', cooling: { ...fan, dcKlima: DC } },
  { id: 'hava+dcklima', name: 'Dış hava + DC klima', cooling: { ...freshAir, dcKlima: DC } },
  { id: 'fan+pcm', name: 'DC fan + PCM', cooling: { ...fan, pcm: PCM } },
  { id: 'fan+on', name: 'DC fan + ön soğutma', cooling: fan, precool: PRECOOL },
]
const kirsal = LAYOUTS[0]
const siteWith = (cooling: Cooling, chemistry: 'vrla' | 'lfp') => ({ ...ruralSite(kirsal, chemistry), cooling: { ...cooling } })

function losses(station: string, temps: number[], o: Option, chemistry: 'vrla' | 'lfp', shedOn: 'lvd' | 'outage') {
  const reg = REGION_OUTAGES[station]
  const s = siteWith(o.cooling, chemistry)
  const plain = runs(s, temps, { shedOn })
  // Only an announced outage gives time to cool the cabin down first.
  const known = o.precool ? runs(s, temps, { shedOn, precool: o.precool }, undefined, LEAD_H) : plain
  const chance = (rs: Run[], kind: { min: number; perY: number }) => kind.perY * lossChance(rs, kind.min / kind.perY)
  const announced = chance(known, reg.announced), unannounced = chance(plain, reg.unannounced)
  const jul = known.filter(july)
  return {
    lossesPerYear: +(announced + unannounced).toFixed(2), announced: +announced.toFixed(2), unannounced: +unannounced.toFixed(2),
    medianH: hours(median(known.map(lostAt))), julyMedianH: hours(median(jul.map(lostAt))),
    julyHeatFirst: +(jul.filter((r) => r.heatMin !== null && r.heatMin <= (r.batteryMin ?? Number.POSITIVE_INFINITY)).length / jul.length).toFixed(2),
  }
}

/** How much the chosen figures matter: one of them changed at a time, VRLA, load shed at the disconnect. */
const SWEEP: Option[] = [
  ...[28, 32, 38].map((c) => ({ id: `dcklima ${c}`, name: `DC klima, ayar ${c} °C`, cooling: { ...klima, dcKlima: { ...DC, setpointC: c } } })),
  ...[2].map((cop) => ({ id: `cop ${cop}`, name: `DC klima, COP ${cop}`, cooling: { ...klima, dcKlima: { ...DC, cop } } })),
  ...[25, 100].map((kg) => ({ id: `pcm ${kg}`, name: `PCM ${kg} kg`, cooling: { ...klima, pcm: { ...PCM, kg } } })),
  ...[100].map((w) => ({ id: `pcm yol ${w}`, name: `PCM, ısı yolu ${w} W/K`, cooling: { ...klima, pcm: { ...PCM, wPerK: w } } })),
  ...[22, 14].map((c) => ({ id: `on ${c}`, name: `Ön soğutma ${c} °C`, cooling: klima, precool: { ...PRECOOL, setpointC: c } })),
  ...[150].map((w) => ({ id: `hava ${w}`, name: `Dış hava ${w} W/K`, cooling: { ...freshAir, exchangerWPerK: w } })),
]

async function station(name: string) {
  const st = STATIONS.find((x) => x.name === name)
  if (!st) throw new Error(name)
  const temps = await hourly(st.id)
  const outage: Record<string, unknown>[] = []
  for (const o of OPTIONS) for (const chemistry of ['vrla', 'lfp'] as const) for (const shedOn of ['lvd', 'outage'] as const) {
    outage.push({ station: name, option: o.id, name: o.name, chemistry, shedOn, ...losses(name, temps, o, chemistry, shedOn) })
  }
  const sweep = SWEEP.map((o) => ({ station: name, option: o.id, name: o.name, ...losses(name, temps, o, 'vrla', 'lvd') }))
  // A normal year on the grid: what is left of the site's energy after the load is the cooling (and its rectifier share).
  const yearKWh = (cooling: Cooling, share = 1) => {
    const s = siteWith(cooling, 'vrla')
    return simulate({ ...s, cooling: { ...s.cooling, cop: s.cooling.cop * share } }, { hours: temps.length, startHour: 0, outsideByHour: temps, outage: null, stepS: 60 }).gridKWh
  }
  const bare = yearKWh(klima, 1e6)
  const energy = OPTIONS.filter((o) => ['klima', 'fan', 'hava'].includes(o.id)).map((o) => ({ station: name, option: o.id, coolingKWh: Math.round(yearKWh(o.cooling) - bare) }))
  return { outage, sweep, energy }
}

function weeks() {
  const rows: Record<string, unknown>[] = []
  for (const w of WEEKS) for (const o of OPTIONS.filter((x) => !x.precool)) for (const strings of [2, 4]) for (const pvKWp of [6, 12]) {
    const base = cloneSite(templateById('kirsal').site)
    const s: Site = { ...base, cooling: { ...o.cooling }, pvKWp, battery: { ...base.battery, chemistry: 'lfp', strings, soh: 0.9 } }
    const go = (genControl: 'outage' | 'sun') => simulate(s, {
      hours: 168, startHour: w.startHour, outsideByHour: w.airC, sunByHour: w.sun, pvPerKWpByHour: w.pvPerKWp,
      outage: { startMin: 0, durationMin: 168 * 60 }, stepS: 60, genControl, genStartSoc: 0.5,
    })
    const always = go('outage'), sun = go('sun')
    rows.push({
      week: w.id, option: o.id, name: o.name, strings, pvKWp, fuelAlwaysL: +always.fuelL.toFixed(1), fuelSunL: +sun.fuelL.toFixed(1), genRunH: +sun.genRunH.toFixed(1),
      genStarts: sun.genStarts, lowLoadH: +sun.genLowLoadH.toFixed(1), maxCabinC: +sun.maxCabinC.toFixed(1), minSoc: +sun.minSoc.toFixed(2),
      coolingDcKWh: +sun.coolingDcKWh.toFixed(1), down: sun.siteDownMin !== null || always.siteDownMin !== null,
    })
  }
  return rows
}

const only = process.argv[2]
if (only) process.stdout.write(JSON.stringify(await station(only)))
else {
  const run = promisify(execFile)
  const parts = await Promise.all(STATIONS.map(async (st) => JSON.parse(
    (await run(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), st.name], { maxBuffer: 1 << 26 })).stdout) as Awaited<ReturnType<typeof station>>))
  const result = { dc: DC, pcm: PCM, precool: PRECOOL, freshAir, outage: parts.flatMap((p) => p.outage), sweep: parts.flatMap((p) => p.sweep), energy: parts.flatMap((p) => p.energy), week: weeks() }
  writeFileSync(new URL('./sonuc/sogutma.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`)
}
