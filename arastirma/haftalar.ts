// Cuts the weeks the 3D site plays out of the measured year and writes them as the site layer's data.
// Run: npx --yes tsx arastirma/haftalar.ts
import { writeFileSync } from 'node:fs'
import { CITIES, hourOf, TILTS, weather, YEAR } from './hava'

const WEEK_H = 168
/** Same start hour as the hybrid study's weeks (the February one starts at the hour of the 2023 earthquake). */
const START_HOUR = 4
const SPANS = [{ id: 'subat', name: '6–12 Şubat', month: 2, day: 6 }, { id: 'temmuz', name: '15–21 Temmuz', month: 7, day: 15 }]
const IDS: Record<string, string> = { Antalya: 'antalya', Kahramanmaraş: 'kahramanmaras', Erzurum: 'erzurum' }

const round = (list: number[], digits: number) => `[${list.map((v) => +v.toFixed(digits)).join(', ')}]`
const rows: string[] = []
for (const city of CITIES) {
  const w = await weather(city.lat, city.lon, TILTS[0])
  for (const span of SPANS) {
    const start = hourOf(span.month, span.day, START_HOUR)
    const cut = (list: number[]) => list.slice(start, start + WEEK_H)
    rows.push(`  {
    id: '${IDS[city.name]}-${span.id}', city: '${city.name}', name: '${span.name}', lat: ${city.lat}, lon: ${city.lon}, startDay: ${Math.floor(start / 24) + 1}, startHour: ${START_HOUR},
    airC: ${round(cut(w.airC), 1)},
    sun: ${round(cut(w.sun), 3)},
    pvPerKWp: ${round(cut(w.pvPerKWp), 4)},
  },`)
  }
}
writeFileSync(new URL('../src/layers/2-site/weeks-data.ts', import.meta.url), `// Written by arastirma/haftalar.ts; do not edit by hand. Source: PVGIS 5.3 (© European Union), SARAH-3 irradiance on a
// plane tilted ${TILTS[0]}° to the south and ERA5 air temperature, ${YEAR}; PV output per kWp from ges-twin's module chain.
import type { Week } from './weeks'

export const WEEKS: Week[] = [
${rows.join('\n')}
]
`)
