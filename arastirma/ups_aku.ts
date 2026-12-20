// UPS battery for the data hall, sized with the BESS twin's cell model. Three questions:
//   1. How many battery minutes are useful? When the generator does not come, the hall stays under 32 °C only as long
//      as stored cold lasts; minutes beyond that keep the servers running in a room past its limit.
//   2. What does it cost in battery to put the fans and pumps on the UPS, for lead-acid (VRLA) and for LFP?
//      VRLA from a published constant-power table, LFP from the BESS twin's cell model.
//   3. How long does each chemistry last at the battery room temperature, and how much battery is bought in 15 years?
// LFP is modelled with bess-twin's equivalent-circuit cell model and ageing model; the bess-twin repository has to sit
// next to this one (or BESS_TWIN_DIR point to it). Run: npx --yes tsx arastirma/ups_aku.ts   (writes sonuc/ups_aku.json)
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { BATTERIES, DATA_HALL_EXAMPLE, DATA_HALL_INLET_C } from '../src/layers/1-equipment'
import { hallOutage } from '../src/layers/3-calc'

const bessDir = process.env.BESS_TWIN_DIR ?? resolve(import.meta.dirname, '../../bess-twin')
const bessCalc = await import(pathToFileURL(`${bessDir}/src/layers/3-calc/index.ts`).href)
const bessEquip = await import(pathToFileURL(`${bessDir}/src/layers/1-equipment/index.ts`).href)

// ── The hall and its loads ────────────────────────────────────────────────────────────────────────────────────────
const fit = JSON.parse(readFileSync(new URL('./sonuc/vm_calisma.json', import.meta.url), 'utf8'))
const KW_PER_RACK = 8
const hall = { ...DATA_HALL_EXAMPLE, ...fit.fit, kwPerRack: KW_PER_RACK }
const IT_KW = hall.racks * KW_PER_RACK
/** Fans and pumps per kW of IT, and the chiller on top, from the data hall study (vm_calisma.ts). */
const MOVERS_SHARE: number = fit.battery.moversShareOfItBattery
const WITH_CHILLER_SHARE: number = fit.battery.chillerShareOfItBattery
/** UPS inverter efficiency from battery to load (temsili). */
const INVERTER_EFFICIENCY = 0.95

// ── 1. Useful minutes: how long stored cold holds the hall when the generator never comes ────────────────────────
const TANKS_M3 = [0, 2.3, 5, 10, 20, 40]
const holdS = (tankM3: number) =>
  hallOutage({ ...hall, tankM3 }, {
    genStartS: Number.POSITIVE_INFINITY, chillerRestartS: Number.POSITIVE_INFINITY, fansOnUps: true, pumpsOnUps: true, durationS: 7200, stepS: 1,
  }).overLimitS ?? 7200
const hold = TANKS_M3.map((m3) => ({ tankM3: m3, holdS: holdS(m3) }))
/** Without the fans and pumps on the UPS nothing moves the heat, whatever the battery. */
const holdWithoutMoversS =
  hallOutage({ ...hall, tankM3: 40 }, {
    genStartS: Number.POSITIVE_INFINITY, chillerRestartS: Number.POSITIVE_INFINITY, fansOnUps: false, pumpsOnUps: false, durationS: 600, stepS: 1,
  }).overLimitS ?? 600

// ── 2. Battery size ───────────────────────────────────────────────────────────────────────────────────────────────
// VRLA: a high-rate UPS block's published constant-power table (12 V block, to 1.67 V per cell at 25 °C): watts one
// block holds for a number of minutes, and its mass. Read from a maker's datasheet (source in the README); a block's
// amp-hours are not given for these products, so VRLA is compared by blocks and mass, not by kWh. End of life at 80 %
// of capacity: the ageing factor 1.25 of IEEE Std 485.
const VRLA_BLOCK_W: [number, number][] = [[2, 6207], [4, 5325], [5, 5026], [6, 4794], [15, 3240]]
const VRLA_BLOCK_KG = 43.9
const AGEING_FACTOR = 1.25
/** Blocks per kW of DC load for this many minutes at end of life; null outside the table's 2–15 minutes. */
const vrlaBlocksPerKW = (minutes: number) => {
  if (minutes < VRLA_BLOCK_W[0][0] || minutes > VRLA_BLOCK_W.at(-1)![0]) return null
  const i = VRLA_BLOCK_W.findIndex(([m]) => m >= minutes)
  const [m1, w1] = VRLA_BLOCK_W[i]
  const [m0, w0] = VRLA_BLOCK_W[Math.max(0, i - 1)]
  const w = m1 === m0 ? w1 : w0 + ((w1 - w0) * (minutes - m0)) / (m1 - m0)
  return (1000 / w) * AGEING_FACTOR
}

// LFP: a high-rate cell of the kind UPS batteries use (temsili: 50 Ah, 4 C continuous), run through bess-twin's
// equivalent-circuit model at constant power. End of life is 80 % capacity, with the resistance grown as bess-twin's
// ageing model has it (2 % per % of capacity lost: +40 %). The cell starts full (float) at the room temperature.
const UPS_CELL = {
  id: 'lfp-ups-50', label: 'LFP 50 Ah yüksek akımlı (temsili)', chemistry: 'LFP', format: 'prismatic', capacityAh: 50, nominalV: 3.2,
  minV: 2.5, maxV: 3.65, useMinV: 2.8, useMaxV: 3.6, sizeMm: [148, 130, 27], massKg: 1.1, cycles: 4000, maxC: 4,
}
const END_OF_LIFE_SOH = 0.8
function endOfLifeCell() {
  const b = bessEquip.cellBehaviour(UPS_CELL)
  const growth = 1 + (b.resistanceGrowth * (1 - END_OF_LIFE_SOH) * 100) / 100
  return { ...UPS_CELL, capacityAh: UPS_CELL.capacityAh * END_OF_LIFE_SOH, dcirMOhm: b.dcirMOhm * growth }
}
/** The most power one cell holds for this many minutes without its management system cutting it, W; and its peak temperature. */
function lfpCellPowerW(minutes: number, roomC: number, eol = true) {
  const cell = eol ? endOfLifeCell() : UPS_CELL
  const p = bessCalc.cellParams(cell)
  const env = { coolantC: roomC, coolWK: bessEquip.COOLING.air.wKkg * cell.massKg, ambientC: roomC, leakWK: 0.03 * cell.massKg }
  const run = (w: number) => bessCalc.simulateCell(p, bessCalc.restingCell(100, roomC), () => w, minutes * 60, env, 5)
  const holds = (w: number) => run(w).samples.every((s: { limitedBy: string | null; soc: number }) => s.limitedBy === null && s.soc > 0)
  let lo = 0
  let hi = cell.maxC * cell.capacityAh * cell.maxV
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (holds(mid)) lo = mid
    else hi = mid
  }
  const r = run(lo)
  const peakC = Math.max(...r.samples.map((s: { tempC: number }) => s.tempC))
  // What sets the limit: the rate (current) or the energy (the cell empties to its lowest voltage).
  const last = r.samples.at(-1)
  return { w: lo, peakC, endSoc: last.soc, limitedBy: holds(lo * 1.01) ? null : run(lo * 1.01).samples.find((s: { limitedBy: string | null }) => s.limitedBy)?.limitedBy ?? 'soc' }
}
const lfpKWhPerKW = (minutes: number, roomC = 25) => {
  const nameplateWh = UPS_CELL.capacityAh * UPS_CELL.nominalV
  return nameplateWh / lfpCellPowerW(minutes, roomC).w
}

/** Cell-level energy density of the representative LFP cell, kWh/kg, and the mass a module, rack and BMS add on top
 * of the cells (temsili). */
const LFP_CELL_KWH_PER_KG = (UPS_CELL.capacityAh * UPS_CELL.nominalV) / 1000 / UPS_CELL.massKg
const LFP_PACK_MASS_FACTOR = 1.6
const MINUTES = [2, 5, 10, 15, 30]
const sizing = MINUTES.map((m) => {
  const vb = vrlaBlocksPerKW(m)
  const cell = lfpCellPowerW(m, 25)
  const lf = (UPS_CELL.capacityAh * UPS_CELL.nominalV) / cell.w
  return {
    minutes: m,
    vrlaBlocksPerKW: vb === null ? null : +vb.toFixed(3),
    vrlaKgPerKW: vb === null ? null : +(vb * VRLA_BLOCK_KG).toFixed(1),
    lfpKWhPerKW: +lf.toFixed(3),
    lfpKgPerKW: +((lf / LFP_CELL_KWH_PER_KG) * LFP_PACK_MASS_FACTOR).toFixed(1),
    lfpCellC: +(cell.w / (UPS_CELL.capacityAh * END_OF_LIFE_SOH * UPS_CELL.nominalV)).toFixed(2),
    lfpPeakCellC: +cell.peakC.toFixed(1),
    lfpLimitedBy: cell.limitedBy,
  }
})

/** Installed battery for a load and minutes: LFP in kWh nameplate, VRLA in blocks (null outside the table). */
const lfpKWh = (loadKW: number, minutes: number) => (loadKW / INVERTER_EFFICIENCY) * lfpKWhPerKW(minutes)
const vrlaBlocks = (loadKW: number, minutes: number) => {
  const b = vrlaBlocksPerKW(minutes)
  return b === null ? null : Math.ceil((loadKW / INVERTER_EFFICIENCY) * b)
}
const tonnes = (blocks: number | null) => (blocks === null ? null : +((blocks * VRLA_BLOCK_KG) / 1000).toFixed(1))
const LOADS = [
  { id: 'bt', label: 'Yalnız BT', kw: IT_KW },
  { id: 'bt_fan_pompa', label: 'BT + fan ve pompa', kw: IT_KW * (1 + MOVERS_SHARE) },
  { id: 'bt_sogutucu', label: 'BT + fan, pompa ve soğutucu', kw: IT_KW * (1 + WITH_CHILLER_SHARE) },
]
const designs = [5, 10].map((minutes) => ({
  minutes,
  loads: LOADS.map((l) => ({ ...l, kw: Math.round(l.kw), vrlaBlocks: vrlaBlocks(l.kw, minutes), vrlaT: tonnes(vrlaBlocks(l.kw, minutes)), lfpKWh: Math.round(lfpKWh(l.kw, minutes)) })),
}))

// ── 3. Life at the battery room temperature ───────────────────────────────────────────────────────────────────────
// VRLA: the twin's rule (design life halves every 10 °C above 25 °C). LFP: bess-twin's semi-empirical ageing on float
// (kept full, a few tests a year), years to 80 %; and the twin's simpler rule (15 y, halves every 20 °C) beside it.
const HORIZON_Y = 15
const ROOM_C = [20, 25, 30, 35]
const FLOAT_DUTY = { cyclesPerDay: 12 / 365, dod: 20, meanSoc: 100, cRate: 1 }
const life = ROOM_C.map((roomC) => {
  const vrlaY = Math.min(BATTERIES.vrla.designLifeY, BATTERIES.vrla.designLifeY * 2 ** (-(roomC - 25) / BATTERIES.vrla.halvingC))
  const lfpRuleY = Math.min(BATTERIES.lfp.designLifeY, BATTERIES.lfp.designLifeY * 2 ** (-(roomC - 25) / BATTERIES.lfp.halvingC))
  const lfpModelY = bessCalc.agingProjection(UPS_CELL, { ...FLOAT_DUTY, cellTempC: roomC }, 60).to80 ?? 60
  const sets = (y: number) => Math.ceil(HORIZON_Y / y - 1e-9)
  const btFan = IT_KW * (1 + MOVERS_SHARE)
  return {
    roomC,
    vrlaY: +vrlaY.toFixed(1), lfpRuleY: +lfpRuleY.toFixed(1), lfpModelY: +lfpModelY.toFixed(1),
    vrlaSets: sets(vrlaY), lfpSets: sets(Math.min(lfpRuleY, lfpModelY)),
    vrla15yBlocks: sets(vrlaY) * (vrlaBlocks(btFan, 5) ?? 0),
    lfp15yKWh: Math.round(sets(Math.min(lfpRuleY, lfpModelY)) * lfpKWh(btFan, 5)),
  }
})

// ── Battery minutes that match the stored cold ────────────────────────────────────────────────────────────────────
const matched = hold.map((h) => {
  const minutes = h.holdS / 60
  const kw = IT_KW * (1 + MOVERS_SHARE)
  return { ...h, holdMin: +minutes.toFixed(1), vrlaBlocks: vrlaBlocks(kw, minutes), vrlaT: tonnes(vrlaBlocks(kw, minutes)), lfpKWh: Math.round(lfpKWh(kw, minutes)) }
})

const out = {
  itKW: IT_KW, kwPerRack: KW_PER_RACK, limitC: DATA_HALL_INLET_C.allowableHigh, moversShare: MOVERS_SHARE, withChillerShare: WITH_CHILLER_SHARE,
  holdWithoutMoversS, matched, sizing, designs, life, upsCell: UPS_CELL, vrlaBlockW: VRLA_BLOCK_W, vrlaBlockKg: VRLA_BLOCK_KG, ageingFactor: AGEING_FACTOR, lfpPackMassFactor: LFP_PACK_MASS_FACTOR,
}
console.log('fan/pompa UPS dışında, 40 m³ depoyla bile:', holdWithoutMoversS, 's')
console.table(matched)
console.table(sizing)
for (const d of designs) { console.log(`${d.minutes} dk`); console.table(d.loads) }
console.table(life)
writeFileSync(new URL('./sonuc/ups_aku.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
