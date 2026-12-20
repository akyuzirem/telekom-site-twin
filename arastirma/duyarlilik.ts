// Sensitivity study: do the main conclusions hold when the model's assumed values change?
// Part 1, telecom cabin: each assumption moved to a low and a high value on its own, then all of them drawn at random
// together (Monte Carlo). Part 2, data hall: the four fitted values and two given ones moved by ±30 %.
// Run: npx --yes tsx arastirma/duyarlilik.ts   (writes arastirma/sonuc/duyarlilik.json)
import { readFileSync, writeFileSync } from 'node:fs'
import { DATA_HALL_EXAMPLE, DATA_HALL_INLET_C, type Site } from '../src/layers/1-equipment'
import { hallOutage } from '../src/layers/3-calc'
import { hourly, LAYOUTS, lostAt, MEAN_ANNOUNCED_MIN, type Run, runs, ruralSite, STATIONS } from './ortak'

// ── Part 1: telecom cabin ──────────────────────────────────────────────────────────────────────────────────────────

/** Gamma function (Lanczos approximation), for the Weibull mean. */
function gamma(z: number): number {
  const g = 7
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z))
  const x = z - 1
  let a = c[0]
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i)
  const t = x + g + 0.5
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a
}
/** Chance an outage outlasts the site when outage lengths follow a Weibull law with this mean; shape 1 is the
 * exponential law of the main study, below 1 more very short and very long outages, above 1 lengths closer to the mean. */
function lossChanceWeibull(rs: Run[], meanMin: number, shape: number) {
  const scale = meanMin / gamma(1 + 1 / shape)
  return rs.reduce((sum, r) => sum + Math.exp(-((lostAt(r) / scale) ** shape)), 0) / rs.length
}

type Assumptions = {
  heatCapacityJK: number; envelopeWPerK: number; cabinHeatShare: number; dcLoadKW: number; soh: number
  solarGainW: number; exchangerWPerK: number; sheddableShare: number; setpointC: number; weibullShape: number
}
const BASE: Assumptions = {
  heatCapacityJK: 600_000, envelopeWPerK: 20, cabinHeatShare: 0.45, dcLoadKW: 3, soh: 0.9,
  solarGainW: 300, exchangerWPerK: 80, sheddableShare: 0.3, setpointC: 25, weibullShape: 1,
}
/** Plausible range of each assumption and why. */
const RANGES: Record<keyof Assumptions, { low: number; high: number; label: string; log?: boolean }> = {
  heatCapacityJK: { low: 300_000, high: 1_200_000, label: 'Kabin ısı sığası (J/K)', log: true },
  envelopeWPerK: { low: 10, high: 40, label: 'Duvar iletkenliği (W/K)', log: true },
  cabinHeatShare: { low: 0.3, high: 0.6, label: 'Yükün kabinde kalan ısı payı' },
  dcLoadKW: { low: 2, high: 4, label: 'DC yük (kW)' },
  soh: { low: 0.7, high: 1.0, label: 'Akü sağlığı' },
  solarGainW: { low: 0, high: 600, label: 'Güneş kazancı (W)' },
  exchangerWPerK: { low: 40, high: 120, label: 'DC eşanjör (W/K)' },
  sheddableShare: { low: 0.15, high: 0.45, label: 'Ayrılabilir yük payı' },
  setpointC: { low: 22, high: 28, label: 'Klima ayar noktası (°C)' },
  weibullShape: { low: 0.7, high: 1.5, label: 'Kesinti süresi dağılımının biçimi (Weibull k)' },
}

const klima = LAYOUTS.find((l) => l.id === 'klima')
const hibrit = LAYOUTS.find((l) => l.id === 'hibrit')
if (!klima || !hibrit) throw new Error('layout missing')
const MEASURES = [
  { id: 'bugun', layout: klima, chem: 'vrla', shedOn: 'lvd' },
  { id: 'lfp', layout: klima, chem: 'lfp', shedOn: 'lvd' },
  { id: 'yuk', layout: klima, chem: 'vrla', shedOn: 'outage' },
  { id: 'fan', layout: hibrit, chem: 'vrla', shedOn: 'lvd' },
  { id: 'fan_yuk', layout: hibrit, chem: 'vrla', shedOn: 'outage' },
] as const

function siteFor(m: (typeof MEASURES)[number], a: Assumptions): Site {
  const s = ruralSite(m.layout, m.chem)
  s.cabin = { heatCapacityJK: a.heatCapacityJK, envelopeWPerK: a.envelopeWPerK }
  s.cabinHeatShare = a.cabinHeatShare
  s.dcLoadKW = a.dcLoadKW
  s.battery.soh = a.soh
  s.solarGainW = a.solarGainW
  s.sheddableShare = a.sheddableShare
  s.cooling.setpointC = a.setpointC
  if (s.cooling.type !== 'klima') s.cooling.exchangerWPerK = a.exchangerWPerK
  return s
}
/** Chance per announced outage for each measure, and the three conclusions of the main study. */
function evaluate(temps: number[], a: Assumptions, everyH: number) {
  const p = Object.fromEntries(MEASURES.map((m) => {
    const rs = runs(siteFor(m, a), temps, { shedOn: m.shedOn }, everyH).filter((r) => r.heatMin !== 0)
    return [m.id, lossChanceWeibull(rs, MEAN_ANNOUNCED_MIN, a.weibullShape)]
  })) as Record<(typeof MEASURES)[number]['id'], number>
  return {
    p: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, +v.toFixed(3)])),
    /** LFP alone gains less than 3 points. */
    lfpNoGain: p.bugun - p.lfp < 0.03,
    /** Fan and early shedding together cut the chance by at least 40 %. */
    comboCuts: p.fan_yuk <= 0.6 * p.bugun,
    /** Together they beat either alone. */
    comboBest: p.fan_yuk < p.fan && p.fan_yuk < p.yuk,
    ratio: +(p.fan_yuk / p.bugun).toFixed(2),
  }
}

// A small seeded generator, so the random draws are the same on every run.
let seed = 20241
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const draw = (): Assumptions => Object.fromEntries((Object.keys(RANGES) as (keyof Assumptions)[]).map((k) => {
  const r = RANGES[k]
  const u = random()
  return [k, r.log ? r.low * (r.high / r.low) ** u : r.low + (r.high - r.low) * u]
})) as Assumptions

const MC_SAMPLES = 200
/** The Monte Carlo runs start an outage every 6 hours instead of 3, to keep the run short. */
const MC_EVERY_H = 6
const telecom: Record<string, unknown> = {}
for (const st of STATIONS.filter((x) => x.name === 'Antalya' || x.name === 'Erzurum')) {
  const temps = await hourly(st.id)
  const base = evaluate(temps, BASE, 3)
  const oneAtATime = (Object.keys(RANGES) as (keyof Assumptions)[]).flatMap((k) =>
    (['low', 'high'] as const).map((side) => ({ param: k, label: RANGES[k].label, side, value: RANGES[k][side], ...evaluate(temps, { ...BASE, [k]: RANGES[k][side] }, 3) })))
  const samples = Array.from({ length: MC_SAMPLES }, () => evaluate(temps, draw(), MC_EVERY_H))
  const share = (f: (r: ReturnType<typeof evaluate>) => boolean) => +(samples.filter(f).length / samples.length).toFixed(3)
  const ratios = samples.map((r) => r.ratio).sort((x, y) => x - y)
  telecom[st.name] = {
    base, oneAtATime,
    monteCarlo: {
      samples: MC_SAMPLES, lfpNoGain: share((r) => r.lfpNoGain), comboCuts: share((r) => r.comboCuts), comboBest: share((r) => r.comboBest),
      ratioP05: ratios[Math.floor(0.05 * MC_SAMPLES)], ratioMedian: ratios[Math.floor(0.5 * MC_SAMPLES)], ratioP95: ratios[Math.floor(0.95 * MC_SAMPLES)], ratioMax: ratios[MC_SAMPLES - 1],
    },
  }
  console.log(st.name, 'temel', base)
  console.table(oneAtATime.map((r) => ({ param: r.param, side: r.side, value: r.value, ...r.p, ratio: r.ratio, lfpNoGain: r.lfpNoGain, comboCuts: r.comboCuts, comboBest: r.comboBest })))
  console.log(st.name, 'Monte Carlo', (telecom[st.name] as { monteCarlo: unknown }).monteCarlo)
}

// ── Part 2: data hall ──────────────────────────────────────────────────────────────────────────────────────────────

const fit = JSON.parse(readFileSync(new URL('./sonuc/vm_kalibrasyon.json', import.meta.url), 'utf8')).params
const HALL_KW = 8
const hallBase = { ...DATA_HALL_EXAMPLE, ...fit, kwPerRack: HALL_KW }
const HALL_MEASURES = [
  { id: 'temel', ups: false, chillerS: 720, tankM3: 0 },
  { id: 'ups', ups: true, chillerS: 720, tankM3: 0 },
  { id: 'hizli', ups: false, chillerS: 300, tankM3: 0 },
  { id: 'depo', ups: false, chillerS: 720, tankM3: 2.3 },
  { id: 'hepsi', ups: true, chillerS: 300, tankM3: 2.3 },
]
type HallKey = 'solidKJPerKgK' | 'solidKWPerKPerRack' | 'pipeM3' | 'chillerRampS' | 'airM3' | 'rackKg'
const HALL_KEYS: HallKey[] = ['solidKJPerKgK', 'solidKWPerKPerRack', 'pipeM3', 'chillerRampS', 'airM3', 'rackKg']
function hallTimes(change: Partial<Record<HallKey, number>>) {
  const h = { ...hallBase, ...change }
  return Object.fromEntries(HALL_MEASURES.map((m) => {
    const r = hallOutage({ ...h, tankM3: m.tankM3 }, {
      genStartS: 60, chillerRestartS: m.chillerS, chillerRampS: h.chillerRampS, fansOnUps: m.ups, pumpsOnUps: m.ups, durationS: 1800, stepS: 1,
    })
    return [m.id, r.overLimitS ?? Number.POSITIVE_INFINITY]
  })) as Record<string, number>
}
/** The conclusion: at 8 kW no single measure holds 32 °C for a minute, and all of them together hold it for two. */
const hallHolds = (t: Record<string, number>) => Math.max(t.ups, t.hizli, t.depo) < 60 && t.hepsi >= 120
const hallOAT = HALL_KEYS.flatMap((k) => [0.7, 1.3].map((f) => {
  const value = (hallBase as Record<HallKey, number>)[k] * f
  const t = hallTimes({ [k]: value })
  return { param: k, factor: f, ...t, holds: hallHolds(t) }
}))
const hallSamples = Array.from({ length: MC_SAMPLES }, () => {
  const change = Object.fromEntries(HALL_KEYS.map((k) => [k, (hallBase as Record<HallKey, number>)[k] * (0.7 + 0.6 * random())]))
  return hallTimes(change)
})
const hall = {
  kwPerRack: HALL_KW, base: hallTimes({}), oneAtATime: hallOAT,
  monteCarlo: {
    samples: MC_SAMPLES, holds: +(hallSamples.filter(hallHolds).length / MC_SAMPLES).toFixed(3),
    hepsiMinS: Math.min(...hallSamples.map((t) => t.hepsi)), hepsiMaxS: Math.max(...hallSamples.map((t) => t.hepsi)),
    singleMaxS: Math.max(...hallSamples.map((t) => Math.max(t.ups, t.hizli, t.depo))),
  },
  limitC: DATA_HALL_INLET_C.allowableHigh,
}
console.table(hallOAT)
console.log('salon Monte Carlo', hall.monteCarlo, 'temel', hall.base)

writeFileSync(new URL('./sonuc/duyarlilik.json', import.meta.url), `${JSON.stringify({ base: BASE, ranges: RANGES, telecom, hall }, null, 2)}\n`)
