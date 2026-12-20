import { DATA_HALL_INLET_C, type DataHall } from '../1-equipment'

// Layer 3 · A data hall through the loss of its cooling: a well-mixed model with three heat stores. The room air, the
// solid parts of the IT equipment and the chilled water (pipes and any tank) each have one temperature. The IT load
// heats the solid parts, which pass the heat to the air; the coils move it from the air into the water; the chiller
// takes it out of the water once it has restarted and climbed back to capacity. The same kind of model as the
// "well-mixed-air model" of White Paper 179.

/** Volumetric heat capacity of room air, kJ/(m³·K). */
const AIR_KJ_PER_M3K = 1.2 * 1.006
/** Volumetric heat capacity of water, kJ/(m³·K). */
const WATER_KJ_PER_M3K = 4186
/** How hard the coil valves hold the room at its set point, as a multiple of the coil conductance. */
const COIL_CONTROL_GAIN = 5
/** How hard the chiller holds the water at its set point: full capacity this many kelvin above it. */
const CHILLER_FULL_AT_K = 1

export const airHeatCapacityKJPerK = (m3: number) => m3 * AIR_KJ_PER_M3K

export type HallOutage = {
  /** Seconds until the generator carries the cooling plant. */
  genStartS: number
  /** Seconds from the power loss until the chiller cools again (it also needs the generator). */
  chillerRestartS: number
  /** Seconds the restarted chiller takes to climb from nothing to full capacity (0 = at once). */
  chillerRampS?: number
  /** Coil fans and chilled-water pumps fed by the UPS, so they never stop. */
  fansOnUps: boolean
  pumpsOnUps: boolean
  durationS: number
  stepS: number
}

export type HallSample = { s: number; airC: number; solidC: number; waterC: number; coilKW: number }

export function hallOutage(h: DataHall, o: HallOutage) {
  const pKW = h.racks * h.kwPerRack
  const cAir = airHeatCapacityKJPerK(h.airM3)
  const cSolid = h.racks * h.rackKg * h.solidKJPerKgK
  const cWater = (h.pipeM3 + h.tankM3) * WATER_KJ_PER_M3K
  const gSolid = h.racks * h.solidKWPerKPerRack
  // The coils are sized for crahShare × the load with the room at its set point and the water at its supply; the
  // water flow carries the full IT load at the design rise, which caps what the coils can pass to the water.
  const coilUA = (h.crahShare * pKW) / (h.roomC - h.chwC)
  const flowKWPerK = pKW / h.chwDeltaK
  const chillerKW = h.chillerShare * pKW
  const chillerFrom = Math.max(o.genStartS, o.chillerRestartS)
  let air = h.roomC
  let solid = h.roomC + pKW / gSolid
  let water = h.chwC
  const start = { air, solid, water }
  let chillerKJ = 0
  let peakC = air
  let overLimitS: number | null = null
  const samples: HallSample[] = []
  const steps = Math.round(o.durationS / o.stepS)
  for (let i = 0; i <= steps; i++) {
    const s = i * o.stepS
    const genOn = s >= o.genStartS
    const coilsWork = (o.fansOnUps || genOn) && (o.pumpsOnUps || genOn)
    const ramp = s < chillerFrom ? 0 : o.chillerRampS ? Math.min(1, (s - chillerFrom) / o.chillerRampS) : 1
    const toAir = gSolid * (solid - air)
    const coilKW = coilsWork
      ? Math.max(0, Math.min(coilUA * (air - water), flowKWPerK * (air - water), pKW + COIL_CONTROL_GAIN * coilUA * (air - h.roomC)))
      : 0
    const chillKW = ramp * Math.max(0, Math.min(chillerKW, (chillerKW * (water - h.chwC)) / CHILLER_FULL_AT_K))
    samples.push({ s, airC: air, solidC: solid, waterC: water, coilKW })
    if (i === steps) break
    solid += ((pKW - toAir) * o.stepS) / cSolid
    air += ((toAir - coilKW) * o.stepS) / cAir
    water += ((coilKW - chillKW) * o.stepS) / cWater
    chillerKJ += chillKW * o.stepS
    peakC = Math.max(peakC, air)
    if (overLimitS === null && air > DATA_HALL_INLET_C.allowableHigh) overLimitS = s + o.stepS
  }
  const storedKJ = cAir * (air - start.air) + cSolid * (solid - start.solid) + cWater * (water - start.water)
  return { samples, peakC, overLimitS, storedKJ, chillerKJ }
}

/** Smallest chilled-water tank that keeps the room at or below a limit through the outage, m³ (0 if none is needed). */
export function tankForLimit(h: DataHall, o: HallOutage, limitC: number, maxM3 = 200) {
  const peak = (m3: number) => hallOutage({ ...h, tankM3: m3 }, o).peakC
  if (peak(0) <= limitC) return 0
  if (peak(maxM3) > limitC) return Number.POSITIVE_INFINITY
  let lo = 0
  let hi = maxM3
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2
    if (peak(mid) > limitC) lo = mid
    else hi = mid
  }
  return hi
}
