// Layer 1 · Equipment. Representative parameters for the parts of a telecom site's power system. The values are
// typical teaching values, not any manufacturer's product; a real study reads them from the datasheet.

export type Chemistry = 'vrla' | 'lfp'

export type BatteryModel = {
  chemistry: Chemistry
  name: string
  /** Nominal cell voltage, V. */
  cellV: number
  /** Cells in series for a -48 V string. */
  cellsPerString: number
  /** Float (standby) voltage of the string, V. */
  floatV: number
  /** Voltage at the low voltage disconnect, V. */
  lvdV: number
  /** Share of the nameplate capacity usable before the disconnect (depth of discharge window). */
  usableDoD: number
  /** Round-trip efficiency, charge and discharge together. */
  rte: number
  /** Cycles to end of life at a deep (about 80 %) discharge. */
  cycleLife: number
  /** Design (calendar) life at 25 °C, years. */
  designLifeY: number
  /** Temperature rise that halves the calendar life, °C. VRLA follows the common 10 °C rule; the LFP figure is
   * representative only, since lithium cells have no single industry rule. */
  halvingC: number
  /** Largest charge rate as a share of the capacity per hour (C-rate). */
  maxChargeC: number
  /** Below this temperature the battery may not be charged, °C (LFP lithium plating). */
  minChargeC: number | null
  /** Highest rated operating temperature, °C. */
  maxOperatingC: number
  /** Weight per kWh, kg. */
  kgPerKWh: number
}

export const BATTERIES: Record<Chemistry, BatteryModel> = {
  vrla: {
    chemistry: 'vrla', name: 'VRLA (kurşun asit)', cellV: 2, cellsPerString: 24, floatV: 54, lvdV: 43.2, usableDoD: 0.8,
    rte: 0.82, cycleLife: 400, designLifeY: 10, halvingC: 10, maxChargeC: 0.1, minChargeC: null, maxOperatingC: 40, kgPerKWh: 30,
  },
  lfp: {
    chemistry: 'lfp', name: 'LFP (lityum demir fosfat)', cellV: 3.2, cellsPerString: 15, floatV: 53.5, lvdV: 45, usableDoD: 0.9,
    rte: 0.95, cycleLife: 4000, designLifeY: 15, halvingC: 20, maxChargeC: 0.5, minChargeC: 0, maxOperatingC: 55, kgPerKWh: 9,
  },
}

/** Air temperature limits for telecom equipment in a temperature-controlled location, °C: ETSI EN 300 019-1-3
 * V2.4.1, Table 1, class 3.1. The standard notes that the exceptional conditions may follow a failure of the
 * temperature control, so the exceptional high is the limit for a cabin whose cooling has stopped. */
export const EQUIPMENT_AIR_C = { normalHigh: 40, exceptionalHigh: 45 }

/** A rectifier module and its efficiency across load: low at light load, flat near half load. */
export const RECTIFIER = { moduleKW: 3, peakEfficiency: 0.965 }
export function rectifierEfficiency(loadShare: number) {
  const x = Math.min(Math.max(loadShare, 0.02), 1)
  return RECTIFIER.peakEfficiency * (1 - 0.12 * Math.exp(-x / 0.08)) - 0.01 * Math.max(0, x - 0.6)
}

/** Diesel generator sizes on offer, kVA. Ratings assume a power factor of 0.8. */
export const GENERATOR_SIZES = [10, 15, 20, 30] as const
export const GENERATOR = {
  ratedPf: 0.8,
  /** Below this share of its rating a diesel should not run for long (wet stacking). */
  minLoadShare: 0.3,
  /** Seconds from the start command until the set takes the load. */
  startS: 30,
  /** Fuel use, litres per hour: a no-load share of the rating plus a share of the output (Willans line). */
  fuelIdlePerKW: 0.06,
  fuelPerKWOut: 0.25,
}

export type CoolingType = 'klima' | 'esanjor' | 'hibrit'
export const COOLING: Record<CoolingType, { name: string; note: string }> = {
  klima: { name: 'Yalnız klima', note: 'Kompresörlü klima; dış sıcaklığın altına inebilir ama en çok enerjiyi harcar.' },
  esanjor: { name: 'Yalnız ısı eşanjörü', note: 'Dolaylı free cooling; kabin temiz kalır, ama asla dış sıcaklığın altına inemez.' },
  hibrit: { name: 'Eşanjör + klima', note: 'Dışarısı yeterince soğuksa eşanjör, değilse klima çalışır.' },
}

/** Ways to cool a cabin through an outage (representative figures).
 *  `esanjor`: DC fans on a heat exchanger. `disHava`: filtered outside air; 1000 m³/h carries about 300 W/K, 100 W covers
 *  a fan with a part-clogged filter. `dcKlima`: a 48 V inverter unit; units of this class are sold near 1.85 kW with a COP
 *  of 3, and it lets the cabin warm to 35 °C first, 5 K under the equipment's normal limit. `pcm`: a salt hydrate or
 *  paraffin; published materials hold about 170–245 kJ/kg. `precool`: the main unit, ahead of an announced outage. */
export const OUTAGE_COOLING = {
  esanjor: { exchangerWPerK: 80, fanKW: 0.15 },
  disHava: { exchangerWPerK: 300, fanKW: 0.1 },
  dcKlima: { kW: 1.85, cop: 3, setpointC: 35 },
  pcm: { kg: 50, meltC: 30, latentKJPerKg: 190, wPerK: 200 },
  precool: { leadMin: 180, setpointC: 18 },
}
