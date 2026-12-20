// Layer 1 · A chilled-water data hall, for the cooling-outage study: the room, its IT load and the cold it stores.

/** IT inlet air limits for class A1 equipment, °C (ASHRAE TC 9.9, Thermal Guidelines for Data Processing
 * Environments): the recommended band ends at 27 °C, the allowable band at 32 °C. */
export const DATA_HALL_INLET_C = { recommendedHigh: 27, allowableHigh: 32 }

export type DataHall = {
  /** Racks in the hall; their mass stays the same when the density changes. */
  racks: number
  /** Average IT power per rack, kW. */
  kwPerRack: number
  /** Air in the room and its raised-floor plenum, m³. */
  airM3: number
  /** Mass of one populated rack, kg. */
  rackKg: number
  /** Specific heat of the rack's solid parts as they take part in a few minutes' warming, kJ/(kg·K). */
  solidKJPerKgK: number
  /** Heat path from one rack's solid parts to the room air, kW/K. */
  solidKWPerKPerRack: number
  /** Chilled water in the pipes and coils, m³. */
  pipeM3: number
  /** Extra chilled-water storage, m³. */
  tankM3: number
  /** Chilled water supply set point, °C. */
  chwC: number
  /** Design rise of the chilled water across the coils at full IT load, K; sets the water flow. */
  chwDeltaK: number
  /** Room air (IT inlet) temperature the cooling holds in normal operation, °C. */
  roomC: number
  /** Cooling coil and chiller capacity as a share of the IT load. */
  crahShare: number
  chillerShare: number
}

/** The hall of Example 1 in Schneider Electric White Paper 179 (Lin, Zhang, VanGilder, 2013): 30 m × 24 m × 4 m with
 * a 0.6 m plenum, 100 racks of 545 kg at 4 kW, chilled water at 7.2 °C with an 8.3 K rise, coil and chiller at 150 % of the IT load.
 * The room starts at 27.5 °C (81.5 °F, read off the paper's Figures 4 and 5). The paper does not give the solids'
 * specific heat, the heat path from them to the air or the chilled water in the pipes; those are fitted to the paper's
 * published curves (arastirma/vm_kalibrasyon.ts). */
export const DATA_HALL_EXAMPLE: DataHall = {
  racks: 100, kwPerRack: 4, airM3: 30 * 24 * 4 + 30 * 24 * 0.6, rackKg: 545,
  solidKJPerKgK: 0.64, solidKWPerKPerRack: 0.5, pipeM3: 0.1, tankM3: 0, chwC: 7.2, chwDeltaK: 8.3, roomC: 27.5, crahShare: 1.5, chillerShare: 1.5,
}
