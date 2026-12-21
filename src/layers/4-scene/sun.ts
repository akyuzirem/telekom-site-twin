// Layer 4 · Where the sun stands over the 3D site, and how clear the sky looks for the light that was measured.

export type Direction = { x: number; y: number; z: number }
const RAD = Math.PI / 180
/** Türkiye's clock is UTC+3 all year. */
const CLOCK_UTC_OFFSET_H = 3
/** Tilt of the site's array, facing south: the tilt the measured light belongs to. */
export const ARRAY_TILT_DEG = 30

/** Unit vector towards the sun for a day of the year and a clock hour (x east, y up, z south). Cooper's declination;
 * the equation of time (up to a quarter of an hour) is left out. */
export function sunDirection(day: number, clockHour: number, lat: number, lon: number): Direction {
  const declination = 23.45 * RAD * Math.sin(((284 + day) / 365) * 2 * Math.PI)
  const hourAngle = (clockHour - CLOCK_UTC_OFFSET_H + lon / 15 - 12) * 15 * RAD
  const phi = lat * RAD
  return {
    x: -Math.cos(declination) * Math.sin(hourAngle),
    y: Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
    z: Math.sin(phi) * Math.cos(declination) * Math.cos(hourAngle) - Math.cos(phi) * Math.sin(declination),
  }
}

/** Light a clear sky leaves on the array around noon, as a share of 1000 W/m² (representative). */
const CLEAR_SHARE = 0.95
/** 0 = overcast, 1 = clear: the measured light on the tilted array against what the sun's angle would allow. */
export function clearness(sunShare: number, d: Direction) {
  const incidence = d.y * Math.cos(ARRAY_TILT_DEG * RAD) + d.z * Math.sin(ARRAY_TILT_DEG * RAD)
  return Math.min(1, Math.max(0, sunShare / (CLEAR_SHARE * Math.max(0.12, incidence))))
}
