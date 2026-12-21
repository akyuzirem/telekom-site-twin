import { BATTERIES, type Site } from '../1-equipment'
import type { Sample, Snapshot } from '../3-calc'

// Layer 4 · What the scene shows, built from either a steady snapshot or a sample of a simulated run.

export type SceneInput = Pick<Sample, 'gridOn' | 'source' | 'gen' | 'genLoadShare' | 'soc' | 'batteryKW' | 'cabinC' | 'siteUp' | 'shed' | 'pvKW' | 'cooler' | 'busV' | 'loadKW'>

/** Output of the PV array at a clock hour: a sine from 06:00 to 18:00, 80 % of the peak rating at noon. */
export const pvAt = (site: Site, hour: number) => site.pvKWp * 0.8 * Math.max(0, Math.sin((Math.PI * (hour - 6)) / 12))

/** The site on a normal day: on the grid, the battery full and floating; off-grid, on battery and sun. */
export function steadyScene(site: Site, snap: Snapshot, hour: number): SceneInput {
  const pvKW = pvAt(site, hour)
  const cooler = snap.cooling.mode === 'esanjor' ? 'esanjor' : snap.cooling.coolingKW > 0 ? 'klima' : 'yok'
  const model = BATTERIES[site.battery.chemistry]
  const loadKW = site.dcLoadKW + (cooler === 'esanjor' ? site.cooling.fanKW : 0)
  if (site.gridConnected) {
    return { gridOn: true, source: 'grid', gen: 'off', genLoadShare: 0, soc: 1, batteryKW: 0, cabinC: snap.cooling.cabinC, siteUp: true, shed: false, pvKW, cooler, busV: model.floatV, loadKW }
  }
  return {
    gridOn: false, source: 'battery', gen: 'off', genLoadShare: 0, soc: 0.65, batteryKW: pvKW - loadKW, cabinC: snap.cooling.cabinC,
    siteUp: true, shed: false, pvKW, cooler: cooler === 'klima' ? 'yok' : cooler, busV: model.cellV * model.cellsPerString + 2, loadKW,
  }
}
