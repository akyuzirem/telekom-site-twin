// Measured weather for the hybrid site: hourly light and air temperature from PVGIS (EU Joint Research Centre: SARAH-3
// satellite irradiance, ERA5 air temperature), and the DC output per kWp from ges-twin's module chain. ges-twin has to
// sit next to this repository (or GES_TWIN_DIR).
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const gesDir = process.env.GES_TWIN_DIR ?? resolve(import.meta.dirname, '../../ges-twin')
const gesCalc = await import(pathToFileURL(`${gesDir}/src/layers/3-calc/index.ts`).href)
const gesEquip = await import(pathToFileURL(`${gesDir}/src/layers/1-equipment/index.ts`).href)

export const YEAR = 2023
export const HOURS = 8760
const UTC_OFFSET_H = 3
export const CITIES = [
  { name: 'Antalya', lat: 36.9, lon: 30.8 },
  { name: 'Kahramanmaraş', lat: 37.58, lon: 36.93 },
  { name: 'Erzurum', lat: 39.9, lon: 41.27 },
]
/** Array tilts, facing south: about the yearly optimum at these latitudes, and a steep tilt off-grid designers use to
 * favour winter. */
export const TILTS = [30, 55]
/** The monofacial module of ges-twin's catalogue, and the charge controller between the array and the 48 V bus. */
export const MODULE = gesEquip.MODULES.find((m: { id: string }) => m.id === 'mono-550')
export const MPPT_EFFICIENCY = 0.97 // temsili

export type Weather = { airC: number[]; sun: number[]; pvPerKWp: number[] }
/** One year of hourly weather in local time (UTC+3) for a tilted, south-facing array. */
export async function weather(lat: number, lon: number, tilt: number): Promise<Weather> {
  const url = `https://re.jrc.ec.europa.eu/api/v5_3/seriescalc?lat=${lat}&lon=${lon}&startyear=${YEAR}&endyear=${YEAR}&outputformat=json&components=1&angle=${tilt}&aspect=0`
  const rows: Record<string, number>[] = (await (await fetch(url)).json()).outputs.hourly
  if (rows.length !== HOURS) throw new Error(`PVGIS gave ${rows.length} hours`)
  // The series is in UTC; local hour i is UTC hour i − 3. The first three local hours borrow the last of the year.
  const at = (i: number) => rows[(i - UTC_OFFSET_H + HOURS) % HOURS]
  const airC: number[] = [], sun: number[] = [], pvPerKWp: number[] = []
  for (let i = 0; i < HOURS; i++) {
    const r = at(i)
    const poa = r['Gb(i)'] + r['Gd(i)'] + r['Gr(i)']
    airC.push(r.T2m)
    sun.push(poa / 1000)
    pvPerKWp.push(gesCalc.pvDcPerKwp(poa, r.T2m, MODULE.tempCoeffPmax) * MPPT_EFFICIENCY)
  }
  return { airC, sun, pvPerKWp }
}

/** Local hour of the year for a date and hour. */
export const hourOf = (month: number, day: number, hour: number) => (Date.UTC(YEAR, month - 1, day, hour) - Date.UTC(YEAR, 0, 1)) / 3_600_000
