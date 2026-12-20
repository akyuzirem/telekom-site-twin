// Study: does shedding the non-critical load early keep a cabin without cooling below the limit for longer, and what
// does that cost in full service? Same year of outages as calisma.ts, VRLA battery, three shedding policies.
// Run: npx --yes tsx arastirma/yuk_ayirma.ts   (writes arastirma/sonuc/yuk_ayirma.json and prints a table)
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  hourly, hours, july, LAYOUTS, lossChance, lostAt, MEAN_ANNOUNCED_MIN, median, RUN_H, type Run, runs, ruralSite, START_EVERY_H,
  STATIONS, YEAR,
} from './ortak'

const POLICIES = [
  { id: 'lvd', name: 'Yalnız LVD-1 (bugünkü)' },
  { id: 'heat', name: 'Kabin 40 °C olunca' },
  { id: 'outage', name: 'Kesinti başlar başlamaz' },
] as const

function summary(all: Run[]) {
  const rs = all.filter((r) => r.heatMin !== 0)
  const jul = rs.filter(july)
  // Full service lasts until the first shed or the loss of the site, whichever comes first.
  const full = (r: Run) => Math.min(r.shedMin ?? Number.POSITIVE_INFINITY, lostAt(r))
  return {
    julyMedianLostH: hours(median(jul.map(lostAt))),
    julyMedianFullH: hours(median(jul.map(full))),
    julyHeatFirstShare: +(jul.filter((r) => r.heatMin !== null && r.heatMin <= (r.batteryMin ?? Number.POSITIVE_INFINITY)).length / jul.length).toFixed(3),
    julyLossAnnounced: +lossChance(jul, MEAN_ANNOUNCED_MIN).toFixed(3),
    yearLossAnnounced: +lossChance(rs, MEAN_ANNOUNCED_MIN).toFixed(3),
  }
}

const results: Record<string, unknown>[] = []
for (const st of STATIONS) {
  const temps = await hourly(st.id)
  for (const layout of LAYOUTS.filter((l) => l.id !== 'esanjor')) {
    for (const policy of POLICIES) {
      const s = summary(runs(ruralSite(layout, 'vrla'), temps, { shedOn: policy.id }))
      results.push({ station: st.name, layout: layout.name, policy: policy.name, ...s })
    }
  }
}
mkdirSync(new URL('./sonuc/', import.meta.url), { recursive: true })
writeFileSync(new URL('./sonuc/yuk_ayirma.json', import.meta.url), `${JSON.stringify({ year: YEAR, runH: RUN_H, startEveryH: START_EVERY_H, results }, null, 2)}\n`)
console.table(results)
