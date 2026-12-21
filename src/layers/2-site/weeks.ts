import { WEEKS } from './weeks-data'

/** A week of measured weather, one value per hour from its first hour, local time (UTC+3). */
export type Week = {
  id: string
  city: string
  name: string
  lat: number
  lon: number
  /** Day of the year (1–365) and clock hour of the first value. */
  startDay: number
  startHour: number
  /** Air temperature, °C. */
  airC: number[]
  /** Light on the tilted array as a share of 1000 W/m². */
  sun: number[]
  /** DC output of the array behind its charge controller, kW per kWp. */
  pvPerKWp: number[]
}

export { WEEKS }
export const weekById = (id: string) => WEEKS.find((w) => w.id === id) ?? WEEKS[0]
