import { GENERATOR } from '../1-equipment'

// Layer 3 · Calculations: the formula card. Each function is one line of the card, so a lesson, a test and the
// simulation all use the same arithmetic.

/** Stored energy, kWh: volts × amp-hours. */
export const energyKWh = (volts: number, ah: number) => (volts * ah) / 1000

/** A bank of identical blocks: series adds voltage, parallel adds capacity; the energy depends only on the count. */
export function bank(blockV: number, blockAh: number, series: number, parallel: number) {
  const volts = blockV * series
  const ah = blockAh * parallel
  return { volts, ah, kWh: energyKWh(volts, ah) }
}

/** Hours the usable energy carries a load. */
export const autonomyH = (usableKWh: number, loadKW: number) => (loadKW > 0 ? usableKWh / loadKW : Number.POSITIVE_INFINITY)

/** Input power for an output through an efficiency: divide, never multiply by (1 + loss). */
export const inputKW = (outputKW: number, efficiency: number) => outputKW / efficiency

/** Apparent power, kVA, for an active power and a power factor. */
export const apparentKVA = (kw: number, pf: number) => kw / pf

/** Thermal Ohm's law: the temperature rise that drives a heat flow through a conductance (W/K). */
export const deltaT = (heatW: number, wPerK: number) => heatW / wPerK

/** Conductance a heat exchanger needs to hold the cabin at a temperature; infinite when it is hotter outside. */
export const requiredWPerK = (heatW: number, insideC: number, outsideC: number) =>
  insideC > outsideC ? heatW / (insideC - outsideC) : Number.POSITIVE_INFINITY

/** Electricity a compressor cooler draws to move a heat load. */
export const coolerKW = (heatKW: number, cop: number) => heatKW / cop

/** Heat the outdoor unit rejects: the heat moved plus the electricity spent moving it. */
export const outdoorUnitKW = (heatKW: number, cop: number) => heatKW + coolerKW(heatKW, cop)

/** Calendar life at a mean temperature: halves with every `halvingC` above 25 °C, never above the design life. */
export const calendarLifeY = (designLifeY: number, meanC: number, halvingC: number) =>
  Math.min(designLifeY, designLifeY * 2 ** (-(meanC - 25) / halvingC))

/** Calendar life over a temperature record (equal steps, °C): each step wears at 2^((T − 25) / halving), never
 * slower than at 25 °C, and the life is the design life over the mean wear rate. Warm spells count for more than the
 * mean temperature suggests, because the wear grows faster than linearly with temperature. */
export function calendarLifeFromTemps(designLifeY: number, temps: number[], halvingC: number) {
  const meanRate = temps.reduce((sum, t) => sum + Math.max(1, 2 ** ((t - 25) / halvingC)), 0) / temps.length
  return designLifeY / meanRate
}

/** Life the cycles allow at a number of deep cycles a year. */
export const cycleLifeY = (cycleLife: number, cyclesPerYear: number) =>
  cyclesPerYear > 0 ? cycleLife / cyclesPerYear : Number.POSITIVE_INFINITY

/** Share of a generator's rating a load uses. */
export const generatorLoadShare = (kw: number, kva: number) => kw / (kva * GENERATOR.ratedPf)

/** Diesel fuel use, litres per hour, for a set of a rating at an output. */
export const fuelLph = (ratedKW: number, outputKW: number) =>
  GENERATOR.fuelIdlePerKW * ratedKW + GENERATOR.fuelPerKWOut * Math.max(0, outputKW)
