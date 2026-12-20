// Battery life against cooling energy: how warm may the cabin run in a normal year, and what does each degree cost
// in battery life, in cooling energy and in outage ride-through? Run with: npx --yes tsx arastirma/aku_omru.ts
import { writeFileSync } from 'node:fs'
import { BATTERIES, type Site } from '../src/layers/1-equipment'
import { calendarLifeFromTemps, cooling, snapshot } from '../src/layers/3-calc'
import { hourly, july, LAYOUTS, lossChance, lostAt, MEAN_ANNOUNCED_MIN, ruralSite, runs, STATIONS } from './ortak'

/** Cooler setpoints tried on the hybrid cabin, °C. */
const SETPOINTS = [20, 25, 30, 35]
/** The same daylight curve as the outage simulation: solar gain on the cabin through the day. */
const sun = (hour: number) => Math.max(0, Math.sin((Math.PI * (hour - 6)) / 12))

// LFP calendar ageing as in bess-twin (src/layers/3-calc/aging.ts, LFP defaults): 1.8 % in the first year at 25 °C
// and half charge, growing with √t, Arrhenius 50 kJ/mol; a battery kept on float sits near full charge, which the
// same model weighs as 1 + 0.6 × (100 − 50) / 50 = 1.6. Generic values for the chemistry (temsili).
const LFP_CALENDAR_PCT = 1.8
const LFP_ACTIVATION_JMOL = 50_000
const LFP_FLOAT_SOC_FACTOR = 1.6
/** End of life for a telecom battery: 80 % of its capacity left. */
const END_OF_LIFE_LOSS_PCT = 20

/** Years until LFP loses 20 % on float under a temperature record. With loss = a·k(T)·√t the square of the loss
 * grows at a²·k², so a changing temperature acts through the root mean square of k. */
function lfpArrheniusYears(temps: number[]) {
  const k = (c: number) => Math.exp((LFP_ACTIVATION_JMOL / 8.314) * (1 / 298.15 - 1 / (c + 273.15)))
  const rms = Math.sqrt(temps.reduce((sum, t) => sum + k(t) ** 2, 0) / temps.length)
  return (END_OF_LIFE_LOSS_PCT / (LFP_CALENDAR_PCT * LFP_FLOAT_SOC_FACTOR * rms)) ** 2
}

/** A normal year hour by hour: cabin temperature and the energy the cooling draws. */
function year(site: Site, temps: number[]) {
  const rectLossW = snapshot(site, 20).rectifierLossKW * 1000
  const cabin: number[] = []
  let coolingKWh = 0
  temps.forEach((t, i) => {
    const heatW = site.dcLoadKW * site.cabinHeatShare * 1000 + rectLossW + site.solarGainW * sun(i % 24)
    const c = cooling(site, heatW, t)
    cabin.push(c.cabinC)
    coolingKWh += c.coolingKW
  })
  const mean = cabin.reduce((a, b) => a + b, 0) / cabin.length
  return {
    coolingKWh: Math.round(coolingKWh),
    meanCabinC: +mean.toFixed(1),
    hoursAbove30: cabin.filter((c) => c > 30).length,
    hoursAbove40: cabin.filter((c) => c > 40).length,
    vrlaLifeY: +calendarLifeFromTemps(BATTERIES.vrla.designLifeY, cabin, BATTERIES.vrla.halvingC).toFixed(1),
    vrlaLifeFromMeanY: +Math.min(10, 10 * 2 ** (-(mean - 25) / 10)).toFixed(1),
    lfpLifeY: +calendarLifeFromTemps(BATTERIES.lfp.designLifeY, cabin, BATTERIES.lfp.halvingC).toFixed(1),
    lfpArrheniusY: +lfpArrheniusYears(cabin).toFixed(1),
  }
}

/** Outage side of the same setpoint: chance an announced outage outlasts the site, and July share lost to heat. */
function outages(site: Site, temps: number[]) {
  const rs = runs(site, temps).filter((r) => r.heatMin !== 0)
  const jul = rs.filter(july)
  return {
    announcedLossPct: Math.round(lossChance(rs, MEAN_ANNOUNCED_MIN) * 100),
    julyHeatFirstPct: Math.round((jul.filter((r) => r.heatMin !== null && r.heatMin <= lostAt(r)).length / jul.length) * 100),
  }
}

const out: Record<string, unknown> = {}
for (const st of STATIONS) {
  const temps = await hourly(st.id)
  const meanOut = temps.reduce((a, b) => a + b, 0) / temps.length
  const rows: Record<string, unknown>[] = []
  const klima = LAYOUTS.find((l) => l.id === 'klima')
  const hibrit = LAYOUTS.find((l) => l.id === 'hibrit')
  const esanjor = LAYOUTS.find((l) => l.id === 'esanjor')
  if (!klima || !hibrit || !esanjor) throw new Error('layout missing')
  rows.push({ layout: 'klima', setpointC: 25, ...year(ruralSite(klima, 'vrla'), temps) })
  for (const sp of SETPOINTS) {
    const site = (chem: 'vrla' | 'lfp') => {
      const s = ruralSite(hibrit, chem)
      s.cooling.setpointC = sp
      return s
    }
    rows.push({
      layout: 'hibrit', setpointC: sp, ...year(site('vrla'), temps),
      outageVrla: outages(site('vrla'), temps), outageLfp: outages(site('lfp'), temps),
    })
  }
  rows.push({ layout: 'esanjor', setpointC: null, ...year(ruralSite(esanjor, 'vrla'), temps) })
  out[st.name] = { meanOutsideC: +meanOut.toFixed(1), rows }
  console.log(st.name, `dış ort. ${meanOut.toFixed(1)} °C`)
  for (const r of rows) console.log(' ', JSON.stringify(r))
}
writeFileSync(new URL('./sonuc/aku_omru.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
