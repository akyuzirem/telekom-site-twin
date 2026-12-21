import { expect, test } from '@playwright/test'
import { cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { WEEKS, weekById } from '../src/layers/2-site'
import { simulate } from '../src/layers/3-calc'
import { flows, pvUsedKW } from '../src/layers/4-scene/flows'
import { arrayLayout, batteryModules, CABLE_ROUTES, siteLayout } from '../src/layers/4-scene/layout3d'
import type { SceneInput } from '../src/layers/4-scene/state'
import { clearness, sunDirection } from '../src/layers/4-scene/sun'

const site = (patch: Partial<Site> = {}): Site => ({ ...cloneSite(templateById('sebekesiz').site), ...patch })
const state = (patch: Partial<SceneInput> = {}): SceneInput => ({
  gridOn: false, source: 'battery', gen: 'off', genLoadShare: 0, soc: 0.6, batteryKW: -2, cabinC: 25, siteUp: true, shed: false,
  pvKW: 0, cooler: 'yok', busV: 48, loadKW: 2, ...patch,
})
const on = (s: Site, st: SceneInput) => Object.fromEntries(flows(s, st).filter((f) => f.on).map((f) => [f.id, f]))

test('at night the battery alone feeds the bus and the tower', () => {
  const f = on(site(), state())
  expect(Object.keys(f).sort()).toEqual(['cab-tower', 'dc-cab', 'discharge'])
  expect(f['cab-tower'].source).toBe('battery')
  expect(f.discharge.kW).toBeCloseTo(2)
})

test('at noon the sun feeds the load and charges the battery', () => {
  const f = on(site(), state({ pvKW: 5, batteryKW: 3 }))
  expect(f['pv-dc'].kW).toBeCloseTo(5)
  expect(f.charge).toMatchObject({ source: 'pv', kW: 3 })
  expect(f['cab-tower'].source).toBe('pv')
  expect(f.discharge).toBeUndefined()
})

test('with a full battery the sun gives only what the load takes', () => {
  const st = state({ pvKW: 5, batteryKW: 0, soc: 1 })
  expect(pvUsedKW(st)).toBeCloseTo(2)
  expect(on(site(), st)['pv-dc'].kW).toBeCloseTo(2)
})

test('a running generator feeds the rectifier what the sun leaves, and colours the bus', () => {
  const f = on(site(), state({ source: 'gen', gen: 'running', genLoadShare: 0.7, pvKW: 1, batteryKW: 4 }))
  expect(f['gen-ats'].source).toBe('gen')
  expect(f['rect-dc'].kW).toBeCloseTo(5) // 2 load + 4 charge − 1 sun
  expect(f['cab-tower'].source).toBe('gen')
  expect(f.charge.source).toBe('gen')
})

test('on the grid with more sun than load the rectifier rests and the bus runs on the sun', () => {
  const f = on(site({ gridConnected: true }), state({ gridOn: true, source: 'grid', pvKW: 3, batteryKW: 0, soc: 1 }))
  expect(f['rect-dc']).toBeUndefined()
  expect(f['cab-tower'].source).toBe('pv')
})

test('a site that is down feeds nothing, but the sun still charges its battery', () => {
  const f = on(site(), state({ siteUp: false, source: 'none', loadKW: 0, pvKW: 2, batteryKW: 1.5 }))
  expect(Object.keys(f).sort()).toEqual(['charge', 'pv-dc'])
})

test('the array has the modules its kWp needs, in portrait pairs', () => {
  expect(arrayLayout(0).modules).toBe(0)
  expect(arrayLayout(6).modules).toBe(11) // 11 × 550 W = 6.05 kWp
  expect(arrayLayout(12)).toMatchObject({ modules: 22, columns: 11 })
})

test('the battery racks hold one module per LFP string and four blocks per VRLA string', () => {
  expect(batteryModules('lfp', 6)).toHaveLength(6)
  expect(batteryModules('vrla', 2)).toHaveLength(8)
  const spots = batteryModules('vrla', 6).map((m) => `${m.x},${m.y},${m.z}`)
  expect(new Set(spots).size).toBe(24)
})

test('nothing on the largest site overlaps or leaves the fence', () => {
  const { parts, fence } = siteLayout(site({ pvKWp: 12, gridConnected: true }))
  const inside = Object.entries(parts).filter(([id]) => ['ges', 'kabin', 'jenerator', 'kule'].includes(id))
  expect(inside).toHaveLength(4)
  for (const [, a] of inside) {
    expect(a.x - a.w / 2).toBeGreaterThan(fence.x - fence.w / 2)
    expect(a.x + a.w / 2).toBeLessThan(fence.x + fence.w / 2)
    expect(a.z - a.d / 2).toBeGreaterThan(fence.z - fence.d / 2)
    expect(a.z + a.d / 2).toBeLessThan(fence.z + fence.d / 2)
  }
  for (const [i, [, a]] of inside.entries()) {
    for (const [, b] of inside.slice(i + 1)) {
      expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2).toBe(true)
    }
  }
})

test('every flow has a cable to run in', () => {
  for (const f of flows(site({ gridConnected: true }), state())) expect(CABLE_ROUTES[f.id].length).toBeGreaterThan(1)
})

test('the sun is in the south at solar noon, in the east in the morning, and down at night', () => {
  // Local clock is UTC+3; at 37° E solar noon falls at 12:32.
  const noon = sunDirection(172, 12.53, 37.6, 37)
  expect(Math.asin(noon.y) * (180 / Math.PI)).toBeCloseTo(90 - 37.6 + 23.45, 0)
  expect(noon.z).toBeGreaterThan(0)
  expect(sunDirection(80, 8, 37.6, 37).x).toBeGreaterThan(0.5)
  expect(sunDirection(172, 0, 37.6, 37).y).toBeLessThan(0)
})

test('a dull hour reads as cloud, a bright one as clear sky', () => {
  const noon = sunDirection(172, 12.5, 37.6, 37)
  expect(clearness(0.95, noon)).toBeGreaterThan(0.85)
  expect(clearness(0.15, noon)).toBeLessThan(0.3)
})

const STUDY_UP_SHARE = 0.549
test('the measured weeks are whole weeks and give the hybrid study its result', () => {
  for (const w of WEEKS) for (const list of [w.airC, w.sun, w.pvPerKWp]) expect(list).toHaveLength(168)
  // arastirma/sonuc/hibrit.json: Kahramanmaraş, earthquake week, LFP 2 strings, 6 kWp, no grid, no generator.
  const s = cloneSite(templateById('kirsal').site)
  s.pvKWp = 6
  s.battery = { ...s.battery, chemistry: 'lfp', soh: 0.9 }
  s.generator.installed = false
  const w = weekById('kahramanmaras-subat')
  const r = simulate(s, {
    hours: 168, startHour: w.startHour, outsideByHour: w.airC, sunByHour: w.sun, pvPerKWpByHour: w.pvPerKWp,
    outage: { startMin: 0, durationMin: 168 * 60 }, shedOn: 'outage', stepS: 300,
  })
  const up = 1 - r.samples.filter((x) => !x.siteUp).length / 12 / 168
  expect(up).toBeCloseTo(STUDY_UP_SHARE, 2)
})
