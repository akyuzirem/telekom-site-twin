// Study: during a grid outage with no generator, what ends a telecom site first, the battery or the heat?
// Runs the twin's own time-stepped simulation (src/layers/3-calc/sim.ts) with real 2024 hourly air temperatures
// (NOAA ISD-lite) for four Turkish stations, three cooling layouts and two battery chemistries.
// Run: npx --yes tsx arastirma/calisma.ts   (writes arastirma/sonuc/calisma.json and prints a table)
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  hourly, hours, july, LAYOUTS, lossChance, lostAt, MEAN_ANNOUNCED_MIN, MEAN_UNANNOUNCED_MIN, median, RUN_H, type Run, runs, ruralSite,
  START_EVERY_H, STATIONS, YEAR,
} from './ortak'

const CHEMISTRIES = ['vrla', 'lfp'] as const

function summary(all: Run[]) {
  // A cabin already past the limit before the outage (an exchanger alone on a hot day) is a design problem, not an
  // outage one: it is counted on its own and left out of the outage figures.
  const preHot = all.filter((r) => r.heatMin === 0)
  const rs = all.filter((r) => r.heatMin !== 0)
  const lost = rs.map(lostAt)
  const hot = rs.filter((r) => r.heatMin !== null && r.heatMin <= (r.batteryMin ?? Number.POSITIVE_INFINITY))
  const jul = rs.filter(july).map(lostAt)
  if (!jul.length) jul.push(Number.NaN)
  return {
    preHotShare: +(preHot.length / all.length).toFixed(3),
    julyPreHotShare: +(preHot.filter(july).length / all.filter(july).length).toFixed(3),
    medianH: hours(median(lost)),
    julyMedianH: hours(median(jul)),
    julyWorstH: hours(Math.min(...jul)),
    heatFirstShare: +(hot.length / rs.length).toFixed(3),
    julyHeatFirstShare: rs.some(july) ? +(rs.filter((r) => july(r) && hot.includes(r)).length / rs.filter(july).length).toFixed(3) : null,
    lossUnannounced: +lossChance(rs, MEAN_UNANNOUNCED_MIN).toFixed(4),
    lossAnnounced: +lossChance(rs, MEAN_ANNOUNCED_MIN).toFixed(4),
  }
}

const results: Record<string, unknown>[] = []
for (const st of STATIONS) {
  const temps = await hourly(st.id)
  for (const layout of LAYOUTS) {
    for (const chemistry of CHEMISTRIES) {
      results.push({ station: st.name, layout: layout.name, chemistry, ...summary(runs(ruralSite(layout, chemistry), temps)) })
    }
  }
}
mkdirSync(new URL('./sonuc/', import.meta.url), { recursive: true })
writeFileSync(new URL('./sonuc/calisma.json', import.meta.url), `${JSON.stringify({ year: YEAR, runH: RUN_H, startEveryH: START_EVERY_H, results }, null, 2)}\n`)
console.table(results)
