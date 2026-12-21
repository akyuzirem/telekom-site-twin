// Disaster study: a region's sites through a week without grid power, as after the earthquakes of 6 February 2023.
// A few field crews bring mobile generators and refill generators. Which sites should they go to first, and what
// matters more: more crews, more generators, a better dispatch rule, or shedding load the moment the grid goes?
// The region is generic and drawn at random (seeded); battery hours come from the twin's own outage simulation with
// the real hourly temperatures of that week (NOAA ISD, Kahramanmaraş). Run: npx --yes tsx arastirma/afet.ts
import { writeFileSync } from 'node:fs'
import { BATTERIES, cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { type FieldCrews, type FieldPolicy, type FieldSite, fieldRun, fuelLph, simulate } from '../src/layers/3-calc'
import { hourly } from './ortak'

// ── The week ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** NOAA ISD station of Kahramanmaraş, and the first quake: 6 February 2023, 04:17 local time. */
const STATION = '172550'
const START_HOUR_OF_YEAR = (31 + 5) * 24 + 4
const HORIZON_H = 168
const temps = (await hourly(STATION, 2023)).slice(START_HOUR_OF_YEAR, START_HOUR_OF_YEAR + 72)

// ── A generic region (all values temsili) ─────────────────────────────────────────────────────────────────────────
/** 100 × 100 km, a city in the middle. */
const REGION_KM = 100
const CITY = { x: 50, y: 50, spreadKm: 6 }
const URBAN_SITES = 60
const RURAL_SITES = 90
/** Rural sites that carry others over their radio link to the core, and the share of rural sites behind one. */
const HUBS = 15
const BEHIND_HUB_SHARE = 0.5
const SUBSCRIBERS = { urban: 4000, rural: 600, hub: 1200 }
/** Share of sites with a fixed generator, its tank and how full it is when the grid goes. */
const FIXED_GEN_SHARE = { urban: 0.1, rural: 0.25, hub: 1 }
const TANK_L = 150
const TANK_FILL = [0.25, 1] as const
/** Share of sites lost with their building. */
const DESTROYED_SHARE = { urban: 0.1, rural: 0.03 }
/** Battery health across the fleet and the share of LFP batteries. */
const SOH_RANGE = [0.5, 1] as const
const LFP_SHARE = 0.15
/** Generator output over the site's DC load: rectifier losses and battery charging on top (temsili). */
const GEN_LOAD_OVER_DC = 1.2
/** Grid return: lognormal around a median, hours. */
const GRID_MEDIAN_H = 72
const GRID_SIGMA_LN = 0.8

const BASE_CREWS: Omit<FieldCrews, 'count' | 'mobileGens'> = {
  speedKmh: 40, roadFactor: 1.4, hookupH: 1, refuelH: 0.5, depot: { x: 0, y: 50 }, mobileTankL: 200,
}

// A small seeded generator, so every run draws the same regions.
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const normal = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

// Battery hours from the twin's outage simulation, cached by what changes them.
const batteryCache = new Map<string, number>()
function batteryHours(kind: 'urban' | 'rural' | 'hub', chem: 'vrla' | 'lfp', soh: number, shed: boolean) {
  const sohR = Math.round(soh * 20) / 20
  const key = `${kind}|${chem}|${sohR}|${shed}`
  const hit = batteryCache.get(key)
  if (hit !== undefined) return hit
  const s: Site = cloneSite(templateById(kind === 'urban' ? 'sehir' : 'kirsal').site)
  s.battery = { ...s.battery, chemistry: chem, soh: sohR }
  s.generator = { ...s.generator, installed: false }
  if (kind === 'hub') { s.dcLoadKW = 4; s.battery = { ...s.battery, strings: 3 } }
  const r = simulate(s, {
    hours: 72, startHour: 4, outsideAt: (h) => temps[Math.min(temps.length - 1, Math.floor((h - 4 + 72) % 72))],
    outage: { startMin: 0, durationMin: 72 * 60 }, generatorFails: true, shedOn: shed ? 'outage' : 'lvd', stepS: 60,
  })
  const h = Math.min(r.siteDownMin ?? 72 * 60, r.overheatMin ?? Number.POSITIVE_INFINITY) / 60
  batteryCache.set(key, h)
  return h
}

/** Preparation before the disaster: fixed-generator tanks kept full, fixed generators at every site, battery hours
 * multiplied (a larger or newer battery), or a number of generators placed beforehand, with full tanks, at the sites
 * that serve the most subscribers (their own and those behind them) and have none. */
type Prep = { fullTanks?: boolean; genEverywhere?: boolean; batteryFactor?: number; preposition?: number }
function region(seed: number, opts: { shed: boolean; gridMedianH: number } & Prep): FieldSite[] {
  const r = rng(seed)
  const sites: (FieldSite & { kind: 'urban' | 'rural' | 'hub' })[] = []
  const add = (kind: 'urban' | 'rural' | 'hub', x: number, y: number) => {
    const chem = r() < LFP_SHARE ? 'lfp' : 'vrla'
    const soh = SOH_RANGE[0] + (SOH_RANGE[1] - SOH_RANGE[0]) * r()
    const fixedGen = r() < FIXED_GEN_SHARE[kind] || !!opts.genEverywhere
    const dcKW = kind === 'urban' ? 6 : kind === 'hub' ? 4 : 3
    const grid = opts.gridMedianH * Math.exp(GRID_SIGMA_LN * normal(r))
    sites.push({
      id: sites.length, kind, x, y, subscribers: SUBSCRIBERS[kind], hub: null,
      batteryH: batteryHours(kind, chem, soh, opts.shed) * (opts.batteryFactor ?? 1),
      rechargeH: 1 / BATTERIES[chem].maxChargeC,
      fixedGen, tankL: fixedGen ? TANK_L : 0, fuelL: fixedGen ? TANK_L * (opts.fullTanks ? (r(), 1) : TANK_FILL[0] + (TANK_FILL[1] - TANK_FILL[0]) * r()) : 0,
      genLph: fuelLph(12, dcKW * GEN_LOAD_OVER_DC),
      gridBackH: grid > HORIZON_H ? Number.POSITIVE_INFINITY : grid,
      destroyed: r() < (kind === 'urban' ? DESTROYED_SHARE.urban : DESTROYED_SHARE.rural),
    })
  }
  for (let i = 0; i < URBAN_SITES; i++) add('urban', CITY.x + CITY.spreadKm * normal(r), CITY.y + CITY.spreadKm * normal(r))
  for (let i = 0; i < HUBS; i++) add('hub', REGION_KM * r(), REGION_KM * r())
  const hubs = sites.filter((s) => s.kind === 'hub')
  for (let i = 0; i < RURAL_SITES; i++) {
    add('rural', REGION_KM * r(), REGION_KM * r())
    const s = sites[sites.length - 1]
    if (r() < BEHIND_HUB_SHARE) s.hub = hubs.reduce((a, b) => (Math.hypot(a.x - s.x, a.y - s.y) < Math.hypot(b.x - s.x, b.y - s.y) ? a : b)).id
  }
  if (opts.preposition) {
    const served = (s: FieldSite) => s.subscribers + sites.filter((c) => c.hub === s.id).reduce((a, c) => a + c.subscribers, 0)
    for (const s of sites.filter((x) => !x.fixedGen).sort((a, b) => served(b) - served(a)).slice(0, opts.preposition)) {
      s.fixedGen = true
      s.tankL = TANK_L
      s.fuelL = TANK_L
    }
  }
  return sites
}

const SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i)
const POLICIES: FieldPolicy[] = ['nearest', 'deadline', 'value']
const CREWS = [1, 2, 4, 8]
const GENS = [10, 30, 60, 100]

/** Share of subscriber-hours with service over the week, averaged over the regions. */
function availability(opts: { shed: boolean; gridMedianH: number; crews: number; gens: number; policy: FieldPolicy; speedKmh?: number; fuelPerDayL?: number } & Prep) {
  let sum = 0
  const each: number[] = []
  for (const seed of SEEDS) {
    const sites = region(seed, opts)
    const total = sites.reduce((a, s) => a + s.subscribers, 0) * HORIZON_H
    const fuel = opts.fuelPerDayL === undefined ? {} : { fuelStockL: opts.fuelPerDayL, fuelSupplyLph: opts.fuelPerDayL / 24 }
    const r = fieldRun(sites, { ...BASE_CREWS, ...fuel, speedKmh: opts.speedKmh ?? BASE_CREWS.speedKmh, count: opts.crews, mobileGens: opts.gens }, opts.policy, HORIZON_H)
    const a = 1 - r.lostSubscriberH / total
    each.push(a)
    sum += a
  }
  each.sort((x, y) => x - y)
  return { mean: +(sum / SEEDS.length).toFixed(4), p10: +each[2].toFixed(4), p90: +each[17].toFixed(4) }
}

// Curves of the share served through the week for one region, to draw.
function curve(opts: { shed: boolean; crews: number; gens: number; policy: FieldPolicy }) {
  const sites = region(SEEDS[0], { shed: opts.shed, gridMedianH: GRID_MEDIAN_H })
  return fieldRun(sites, { ...BASE_CREWS, count: opts.crews, mobileGens: opts.gens }, opts.policy, HORIZON_H).servedShare.map((v) => +v.toFixed(3))
}

const grid: Record<string, unknown>[] = [{ crews: 0, gens: 0, policy: 'none', ...availability({ shed: false, gridMedianH: GRID_MEDIAN_H, crews: 0, gens: 0, policy: 'deadline' }) }]
for (const crews of CREWS) for (const gens of GENS) for (const policy of POLICIES) {
  grid.push({ crews, gens, policy, ...availability({ shed: false, gridMedianH: GRID_MEDIAN_H, crews, gens, policy }) })
}
console.table(grid)

// Before the disaster: what preparation buys, with four crews and the value rule.
/** Fuel reaching the region's crews, litres a day; the first day's worth is on hand at the start (temsili). */
const FUEL_PER_DAY_L = [2000, 1000]
const PREP: [string, Prep & { shed?: boolean; mobile?: number }][] = [
  ['bugün', {}],
  ['kesinti başında yük ayır', { shed: true }],
  ['sabit jeneratör depoları hep dolu', { fullTanks: true }],
  ['akü süresi iki katı', { batteryFactor: 2 }],
  ['30 jeneratör mobil yerine önceden en çok aboneli sahalara', { preposition: 30, mobile: 0 }],
  ['her sahada sabit jeneratör, depo dolu', { genEverywhere: true, fullTanks: true }],
]
const prep: Record<string, unknown>[] = []
for (const [label, p] of PREP) for (const fuelPerDayL of [undefined, ...FUEL_PER_DAY_L]) {
  prep.push({ label, fuelPerDayL: fuelPerDayL ?? 'sınırsız', ...availability({ gridMedianH: GRID_MEDIAN_H, crews: 4, gens: p.mobile ?? 30, policy: 'value', fuelPerDayL, ...p, shed: p.shed ?? false }) })
}

// Fuel scarce: does the dispatch rule matter more?
const fuelRows: Record<string, unknown>[] = []
for (const fuelPerDayL of [undefined, ...FUEL_PER_DAY_L]) for (const policy of POLICIES) {
  fuelRows.push({ fuelPerDayL: fuelPerDayL ?? 'sınırsız', policy, ...availability({ shed: false, gridMedianH: GRID_MEDIAN_H, crews: 4, gens: 30, policy, fuelPerDayL }) })
}
console.table(fuelRows)
console.table(prep)

// Sensitivity at four crews, ten generators: grid return sooner or later, slower roads.
const sens: Record<string, unknown>[] = []
for (const [label, extra] of [['şebeke 1 günde', { gridMedianH: 24 }], ['şebeke 7 günde', { gridMedianH: 168 }], ['yollar 20 km/sa', { speedKmh: 20 }]] as const) {
  for (const policy of POLICIES) for (const shed of [false, true]) {
    sens.push({ label, policy, shed, ...availability({ shed, gridMedianH: GRID_MEDIAN_H, crews: 4, gens: 10, policy, ...extra }) })
  }
}
console.table(sens)

// The fleet the twin's simulation gives: battery hours by kind, health and shedding.
const fleet = [...batteryCache.entries()].map(([k, h]) => ({ key: k, hours: +h.toFixed(1) }))
const sample = region(SEEDS[0], { shed: false, gridMedianH: GRID_MEDIAN_H })
const stats = {
  sites: sample.length, destroyed: sample.filter((s) => s.destroyed).length, fixedGens: sample.filter((s) => s.fixedGen).length,
  behindHub: sample.filter((s) => s.hub !== null).length, gridWithinWeek: sample.filter((s) => Number.isFinite(s.gridBackH)).length,
  medianBatteryH: +[...sample.map((s) => s.batteryH)].sort((a, b) => a - b)[Math.floor(sample.length / 2)].toFixed(1),
  weekTempC: { min: Math.min(...temps), max: Math.max(...temps) },
}
console.log(stats)
const curves = {
  none: curve({ shed: false, crews: 0, gens: 0, policy: 'deadline' }),
  noneShed: curve({ shed: true, crews: 0, gens: 0, policy: 'deadline' }),
  nearest: curve({ shed: false, crews: 4, gens: 10, policy: 'nearest' }),
  value: curve({ shed: false, crews: 4, gens: 10, policy: 'value' }),
  valueShed: curve({ shed: true, crews: 4, gens: 10, policy: 'value' }),
}
writeFileSync(new URL('./sonuc/afet.json', import.meta.url), `${JSON.stringify({ stats, grid, prep, fuel: fuelRows, sens, curves, fleet }, null, 2)}\n`)
