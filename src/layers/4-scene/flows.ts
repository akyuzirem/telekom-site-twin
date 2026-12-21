import type { Site } from '../1-equipment'
import { RECTIFIER } from '../1-equipment'
import type { SceneInput } from './state'

// Layer 4 · Which cables carry power, how much, and from which source. The flat scene and the 3D site both draw from
// this one list, so they can never tell different stories.

export type FlowSource = 'grid' | 'gen' | 'battery' | 'pv'
export type CableId = 'grid-ats' | 'gen-ats' | 'ats-rect' | 'ats-klima' | 'rect-dc' | 'dc-cab' | 'cab-tower' | 'charge' | 'discharge' | 'pv-dc'
export type Flow = { id: CableId; on: boolean; source: FlowSource; kW: number }

export const FLOW_COLORS: Record<FlowSource, string> = {
  grid: 'var(--flow-grid)', gen: 'var(--flow-gen)', battery: 'var(--flow-battery)', pv: 'var(--flow-pv)',
}
/** Below this a cable is drawn idle, kW. */
const IDLE_KW = 0.05

/** Sun the site takes, kW: the load and the charging together may be less than the array could give. */
export const pvUsedKW = (state: SceneInput) => Math.min(state.pvKW, state.loadKW + Math.max(0, state.batteryKW))

/** The largest contributor to the DC bus names its colour. */
function busSource(state: SceneInput, ac: FlowSource | null, rectKW: number): FlowSource {
  const pv = pvUsedKW(state)
  if (ac && rectKW >= pv) return ac
  return pv > IDLE_KW && pv > -state.batteryKW ? 'pv' : ac ?? 'battery'
}

export function flows(site: Site, state: SceneInput): Flow[] {
  const ac = state.source === 'grid' || state.source === 'gen' ? state.source : null
  const pvKW = pvUsedKW(state)
  const rectKW = ac ? Math.max(0, state.loadKW + Math.max(0, state.batteryKW) - pvKW) : 0
  const acKW = rectKW / RECTIFIER.peakEfficiency
  const klima = ac !== null && state.cooler === 'klima'
  const klimaKW = klima ? site.cooling.klimaKW / site.cooling.cop : 0
  const bus = busSource(state, ac, rectKW)
  const list: Flow[] = [
    { id: 'grid-ats', on: state.gridOn && ac === 'grid' && acKW + klimaKW > IDLE_KW, source: 'grid', kW: acKW + klimaKW },
    { id: 'gen-ats', on: state.gen === 'running', source: 'gen', kW: acKW + klimaKW },
    { id: 'ats-rect', on: rectKW > IDLE_KW, source: ac ?? 'grid', kW: acKW },
    { id: 'ats-klima', on: klima, source: ac ?? 'grid', kW: klimaKW },
    { id: 'rect-dc', on: rectKW > IDLE_KW, source: ac ?? 'grid', kW: rectKW },
    { id: 'dc-cab', on: state.siteUp, source: bus, kW: state.loadKW },
    { id: 'cab-tower', on: state.siteUp, source: bus, kW: state.loadKW * (1 - site.cabinHeatShare) },
    { id: 'charge', on: state.batteryKW > IDLE_KW, source: bus === 'battery' ? 'pv' : bus, kW: Math.max(0, state.batteryKW) },
    { id: 'discharge', on: state.batteryKW < -IDLE_KW, source: 'battery', kW: Math.max(0, -state.batteryKW) },
  ]
  if (site.pvKWp > 0) list.push({ id: 'pv-dc', on: pvKW > IDLE_KW, source: 'pv', kW: pvKW })
  return list
}
