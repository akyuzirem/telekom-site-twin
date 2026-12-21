// Generator control study: a grid-connected rural site with PV in a long outage. Does letting the generator rest while
// the sun carries the load pay, and what stands in its way? Uses the measured weeks of the site layer (PVGIS 2023) and,
// for a whole year, regional outages (ELDER 2024) on the same weather.
// Run: npx --yes tsx arastirma/jenerator_kontrol.ts (ges-twin next to this repository, or GES_TWIN_DIR)
import { writeFileSync } from 'node:fs'
import { cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { WEEKS } from '../src/layers/2-site'
import { type Scenario, type SimResult, simulate } from '../src/layers/3-calc'
import { CITIES, HOURS, TILTS, weather } from './hava'
import { LAYOUTS, regionOutages, REGION_OUTAGES } from './ortak'

const WEEK_H = 168
const STEP_S = 60
const DIESEL_TL_PER_L = 86
const CONTROLS: { id: string; extra: Partial<Scenario> }[] = [
  { id: 'hep çalışır', extra: {} },
  { id: 'dinlenir, %50', extra: { genControl: 'sun', genStartSoc: 0.5 } },
  { id: 'dinlenir, %30', extra: { genControl: 'sun', genStartSoc: 0.3 } },
]
function site(cooling: Site['cooling'], chemistry: 'vrla' | 'lfp', pvKWp: number, strings: number): Site {
  const s = cloneSite(templateById('kirsal').site)
  return { ...s, cooling: { ...cooling }, pvKWp, battery: { ...s.battery, chemistry, strings, soh: 0.9 } }
}
const figures = (r: SimResult) => ({
  fuelL: +r.fuelL.toFixed(1), genRunH: +r.genRunH.toFixed(1), genStarts: r.genStarts, lowLoadH: +r.genLowLoadH.toFixed(1),
  maxCabinC: +r.maxCabinC.toFixed(1), minSoc: +r.minSoc.toFixed(2), cycles: +r.equivalentCycles.toFixed(2), down: r.siteDownMin !== null,
})

const week: Record<string, unknown>[] = []
for (const w of WEEKS) for (const layout of LAYOUTS.filter((l) => l.id !== 'esanjor')) for (const [chemistry, strings] of [['vrla', 2], ['lfp', 2], ['lfp', 4]] as const) {
  for (const pvKWp of [0, 6, 12]) for (const control of CONTROLS) {
    const r = simulate(site(layout.cooling, chemistry, pvKWp, strings), {
      hours: WEEK_H, startHour: w.startHour, outsideByHour: w.airC, sunByHour: w.sun, pvPerKWpByHour: w.pvPerKWp,
      outage: { startMin: 0, durationMin: WEEK_H * 60 }, stepS: STEP_S, ...control.extra,
    })
    week.push({ week: w.id, cooling: layout.name, battery: `${chemistry} ${strings}`, pvKWp, control: control.id, ...figures(r) })
  }
}

const year: Record<string, unknown>[] = []
await Promise.all(CITIES.filter((c) => REGION_OUTAGES[c.name]).map(async (city) => {
  const w = await weather(city.lat, city.lon, TILTS[0])
  const outages = regionOutages(city.name, 7, HOURS)
  for (const layout of LAYOUTS.filter((l) => l.id !== 'esanjor')) for (const control of CONTROLS.slice(0, 2)) {
    const r = simulate(site(layout.cooling, 'lfp', 6, 2), {
      hours: HOURS, startHour: 0, outsideByHour: w.airC, sunByHour: w.sun, pvPerKWpByHour: w.pvPerKWp, outage: null, outages, stepS: STEP_S, ...control.extra,
    })
    year.push({ city: city.name, cooling: layout.name, control: control.id, outages: outages.length, ...figures(r) })
  }
}))
year.sort((a, b) => String(a.city).localeCompare(String(b.city), 'tr'))

writeFileSync(new URL('./sonuc/jenerator_kontrol.json', import.meta.url), `${JSON.stringify({ dieselTlPerL: DIESEL_TL_PER_L, week, year }, null, 2)}\n`)
console.table(week.filter((r) => r.pvKWp === 6 && r.battery !== 'lfp 4'))
console.table(year)
