// Study: the same measures with each region's own outages. The national means of calisma.ts become the means of the
// station's distribution region, and the counts a year turn the chance per outage into service losses a year.
// Run: npx --yes tsx arastirma/bolge.ts   (writes arastirma/sonuc/bolge.json and prints a table)
import { writeFileSync } from 'node:fs'
import {
  hourly, LAYOUTS, lossChance, MEAN_ANNOUNCED_MIN, MEAN_UNANNOUNCED_MIN, REGION_OUTAGES, type Run, runs, ruralSite, STATIONS, YEAR,
} from './ortak'

const klima = LAYOUTS.find((l) => l.id === 'klima')
const hibrit = LAYOUTS.find((l) => l.id === 'hibrit')
if (!klima || !hibrit) throw new Error('layout missing')
// The six rows of the decision map (karar_haritasi.ts).
const MEASURES = [
  { name: 'Bugünkü düzen: klima + VRLA akü', layout: klima, chem: 'vrla', shedOn: 'lvd' },
  { name: 'Aküyü LFP yap', layout: klima, chem: 'lfp', shedOn: 'lvd' },
  { name: 'Kesinti başında yük ayır', layout: klima, chem: 'vrla', shedOn: 'outage' },
  { name: 'Aküden beslenen DC fan ekle', layout: hibrit, chem: 'vrla', shedOn: 'lvd' },
  { name: 'DC fan + LFP akü', layout: hibrit, chem: 'lfp', shedOn: 'lvd' },
  { name: 'DC fan + kesinti başında yük ayır', layout: hibrit, chem: 'vrla', shedOn: 'outage' },
] as const

const results: Record<string, unknown>[] = []
for (const st of STATIONS) {
  const temps = await hourly(st.id)
  const reg = REGION_OUTAGES[st.name]
  const meanA = reg.announced.min / reg.announced.perY
  const meanU = reg.unannounced.min / reg.unannounced.perY
  for (const m of MEASURES) {
    const rs: Run[] = runs(ruralSite(m.layout, m.chem), temps, { shedOn: m.shedOn }).filter((r) => r.heatMin !== 0)
    const pA = lossChance(rs, meanA)
    const pU = lossChance(rs, meanU)
    results.push({
      station: st.name, measure: m.name,
      meanAnnouncedMin: Math.round(meanA), meanUnannouncedMin: Math.round(meanU),
      lossAnnouncedNational: +lossChance(rs, MEAN_ANNOUNCED_MIN).toFixed(3),
      lossUnannouncedNational: +lossChance(rs, MEAN_UNANNOUNCED_MIN).toFixed(3),
      lossAnnounced: +pA.toFixed(3), lossUnannounced: +pU.toFixed(3),
      lossesPerYear: +(reg.announced.perY * pA + reg.unannounced.perY * pU).toFixed(2),
      announcedLossesPerYear: +(reg.announced.perY * pA).toFixed(2),
      unannouncedLossesPerYear: +(reg.unannounced.perY * pU).toFixed(2),
    })
  }
}
writeFileSync(new URL('./sonuc/bolge.json', import.meta.url), `${JSON.stringify({ year: YEAR, results }, null, 2)}\n`)
console.table(results.map((r) => ({ ...r, measure: String(r.measure).slice(0, 26) })))
