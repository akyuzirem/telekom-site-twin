import type { Chemistry, PartId, Site } from '../1-equipment'
import type { CableId } from './flows'
import { ARRAY_TILT_DEG } from './sun'

// Layer 4 · Where everything stands on the 3D site, in metres: x to the east, y up, z to the south. The array faces
// south with the tower behind it, so the tower's shadow never falls on the modules around noon. Sizes are
// representative, not a survey of a real site.

export type Point = [number, number, number]
export type Box = { x: number; z: number; w: number; d: number; h: number }

/** The 550 Wp module of ges-twin's catalogue. */
export const MODULE = { wp: 550, lengthM: 2.279, widthM: 1.134 }
const MODULE_GAP_M = 0.02
/** Two modules up the slope, portrait. */
const ROWS = 2
/** East edge of the array; it grows to the west. */
const ARRAY_EAST_X = 0.9

export function arrayLayout(pvKWp: number) {
  const modules = Math.ceil(Math.round((pvKWp * 1000) / MODULE.wp * 100) / 100)
  const columns = Math.ceil(modules / ROWS)
  const pitchX = MODULE.widthM + MODULE_GAP_M
  const pitchSlope = MODULE.lengthM + MODULE_GAP_M
  const width = columns * pitchX
  const slope = ROWS * pitchSlope
  return { modules, columns, rows: ROWS, pitchX, pitchSlope, width, slope, x: ARRAY_EAST_X - width / 2, z: 0, tiltDeg: ARRAY_TILT_DEG }
}

/** The equipment cabin: a walk-in shelter drawn without its south wall, so the racks can be seen. */
export const CABIN = { x: 4.9, z: 0, w: 4.6, d: 2.4, floorY: 0.3, topY: 2.95 }
/** Racks in the cabin by their centre, west to east. */
export const RACKS = { batteryA: 3.35, batteryB: 4.02, telecom: 4.85, rectifier: 5.6, ats: 6.65, w: 0.6, d: 0.6, h: 2 }
export const TOWER = { x: 4.4, z: -5.8, base: 3, top: 0.9, h: 15 }
export const GENERATOR = { x: 10.3, z: 0.3, w: 2.4, d: 1.1, h: 1.5 }
export const FENCE = { x: -0.5, z: -1.5, w: 26, d: 15 }
export const POLE = { x: 10.5, z: -7, h: 8 }

export type BatteryBox = { x: number; y: number; z: number; w: number; h: number; d: number }
/** Battery boxes in the two racks, filled from the bottom: an LFP string is one 48 V module, a VRLA string four 12 V
 * front-terminal blocks side by side. */
export function batteryModules(chemistry: Chemistry, strings: number): BatteryBox[] {
  const list: BatteryBox[] = []
  for (let s = 0; s < strings; s++) {
    const x = s % 2 === 0 ? RACKS.batteryA : RACKS.batteryB
    const y = CABIN.floorY + 0.36 + Math.floor(s / 2) * 0.56
    if (chemistry === 'lfp') list.push({ x, y, z: 0, w: 0.5, h: 0.24, d: 0.5 })
    else for (let b = 0; b < 4; b++) list.push({ x: x + (b - 1.5) * 0.128, y, z: 0, w: 0.118, h: 0.32, d: 0.52 })
  }
  return list
}

/** Footprint and height of each part; the camera, the outline and the labels read these. */
export function siteLayout(site: Site) {
  const array = arrayLayout(site.pvKWp)
  const rad = (array.tiltDeg * Math.PI) / 180
  const parts: Partial<Record<PartId, Box>> = {
    kabin: { x: CABIN.x, z: CABIN.z, w: CABIN.w, d: CABIN.d, h: CABIN.topY },
    aku: { x: (RACKS.batteryA + RACKS.batteryB) / 2, z: 0, w: 1.3, d: RACKS.d, h: 2.3 },
    redresor: { x: RACKS.rectifier, z: 0, w: RACKS.w, d: RACKS.d, h: 2.3 },
    ats: { x: RACKS.ats, z: 0, w: 0.5, d: 0.35, h: 1.8 },
    klima: { x: CABIN.x + CABIN.w / 2 + 0.24, z: 0, w: 0.48, d: 1, h: 2.4 },
    kule: { x: TOWER.x, z: TOWER.z, w: TOWER.base, d: TOWER.base, h: TOWER.h },
  }
  if (array.modules > 0) parts.ges = { x: array.x, z: array.z, w: array.width, d: array.slope * Math.cos(rad), h: 0.7 + array.slope * Math.sin(rad) }
  if (site.generator.installed) parts.jenerator = { x: GENERATOR.x, z: GENERATOR.z, w: GENERATOR.w, d: GENERATOR.d, h: GENERATOR.h }
  if (site.gridConnected) parts.sebeke = { x: POLE.x, z: POLE.z, w: 1.6, d: 0.5, h: POLE.h }
  return { array, parts, fence: FENCE }
}

const BUS_Y = 2.42
const BUS_Z = 0.35
/** Cable runs from source to load. They run above ground so the flow can be seen; on a real site most are in ducts. */
export const CABLE_ROUTES: Record<CableId, Point[]> = {
  'grid-ats': [[POLE.x, 5.6, -6.8], [POLE.x, 0.1, -6.8], [8.5, 0.1, -6.8], [8.5, 0.1, 1.7], [6.6, 0.1, 1.7], [6.6, 0.42, 1.2], [6.6, 0.42, 0.4], [6.6, 0.9, 0.24]],
  'gen-ats': [[9.4, 0.4, 0.9], [9.4, 0.1, 1.2], [9.4, 0.1, 2.05], [6.85, 0.1, 2.05], [6.85, 0.42, 1.2], [6.85, 0.42, 0.4], [6.85, 0.9, 0.24]],
  'ats-rect': [[6.6, 1.75, 0.2], [6.6, 2.25, 0.3], [5.75, 2.25, 0.3], [5.75, 1.95, 0.32]],
  'ats-klima': [[6.8, 1.75, 0.2], [6.8, 2.05, 0.3], [7.3, 2.05, 0.3]],
  'rect-dc': [[5.45, 1.95, 0.32], [5.45, BUS_Y, BUS_Z], [4.95, BUS_Y, BUS_Z]],
  'dc-cab': [[4.95, BUS_Y, BUS_Z], [4.95, 1.9, 0.34]],
  'cab-tower': [[4.75, 1.95, 0.32], [4.75, 3.2, BUS_Z], [4.4, 3.2, BUS_Z], [4.4, 3.2, -4.2], [4.4, 13.4, -5.2]],
  charge: [[4.95, BUS_Y, BUS_Z], [3.7, BUS_Y, BUS_Z], [3.7, 1.95, 0.34]],
  discharge: [[3.7, 1.95, 0.34], [3.7, BUS_Y, BUS_Z], [4.95, BUS_Y, BUS_Z]],
  'pv-dc': [[0.5, 1.45, 0.2], [0.5, 0.1, 0.2], [1.6, 0.1, 0.2], [1.6, 0.1, 1.7], [2.9, 0.1, 1.7], [2.9, 0.42, 1.2], [2.9, 0.42, 0.5], [2.9, 2.58, 0.5], [4.95, 2.58, 0.45]],
}
