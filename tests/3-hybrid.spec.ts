import { expect, test } from '@playwright/test'
import { cloneSite, templateById } from '../src/layers/1-equipment'
import { simulate } from '../src/layers/3-calc'

// A site run through days of measured weather: hourly air temperature, light and PV output given from the start of
// the run, several grid outages, and the energy the site takes from the grid.

const offGrid = () => cloneSite(templateById('sebekesiz').site)
const rural = () => {
  const s = cloneSite(templateById('kirsal').site)
  s.generator = { ...s.generator, installed: false }
  return s
}

test('hourly air temperatures given from the start of the run replace the clock-hour curve', () => {
  const temps = Array.from({ length: 48 }, (_, h) => h - 10)
  const r = simulate(rural(), { hours: 48, startHour: 0, outage: null, outsideByHour: temps, stepS: 60 })
  // A sample in the 30th hour of the run reads the 30th value, not a value for the clock hour 6.
  const s = r.samples.find((x) => x.min === 30 * 60 + 30)
  expect(s?.outsideC).toBe(20)
})

test('hourly PV output per kWp replaces the built-in daylight curve', () => {
  const site = offGrid()
  site.pvKWp = 10
  const dark = simulate(site, { hours: 24, startHour: 0, pvPerKWpByHour: new Array(24).fill(0), stepS: 60 })
  expect(dark.pvKWh).toBe(0)
  const half = simulate(site, { hours: 24, startHour: 0, pvPerKWpByHour: new Array(24).fill(0.5), stepS: 60 })
  expect(half.samples[10].pvKW).toBeCloseTo(5, 6)
})

test('a list of outages takes the grid away in each window', () => {
  const r = simulate(rural(), {
    hours: 24, startHour: 0, outage: null, stepS: 60,
    outages: [{ startMin: 60, durationMin: 60 }, { startMin: 600, durationMin: 30 }],
  })
  const at = (min: number) => r.samples.find((x) => x.min === min)?.gridOn
  expect(at(30)).toBe(true)
  expect(at(90)).toBe(false)
  expect(at(300)).toBe(true)
  expect(at(615)).toBe(false)
  expect(at(700)).toBe(true)
})

test('the energy taken from the grid covers the load, the rectifier losses and the cooling', () => {
  const site = rural()
  const r = simulate(site, { hours: 24, startHour: 0, outage: null, outsideAt: () => 30, stepS: 60 })
  // At least the DC load for a day, and not more than load plus a full-time compressor.
  expect(r.gridKWh).toBeGreaterThan(site.dcLoadKW * 24)
  expect(r.gridKWh).toBeLessThan((site.dcLoadKW / 0.9 + site.cooling.klimaKW / site.cooling.cop) * 24)
})

test('PV on a grid-connected site takes its share off the grid', () => {
  const site = rural()
  const without = simulate(site, { hours: 24, startHour: 0, outage: null, outsideAt: () => 20, stepS: 60 })
  site.pvKWp = 2
  const sunny = Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 16 ? 0.8 : 0))
  const withPv = simulate(site, { hours: 24, startHour: 0, outage: null, outsideAt: () => 20, pvPerKWpByHour: sunny, stepS: 60 })
  // 2 kWp × 0.8 × 8 h = 12.8 kWh of DC the rectifier no longer has to make.
  expect(withPv.pvKWh).toBeCloseTo(12.8, 0)
  expect(without.gridKWh - withPv.gridKWh).toBeGreaterThan(12.8)
})

test('a full battery takes no more sun: the surplus is lost, not counted as used', () => {
  const site = offGrid()
  site.pvKWp = 10
  site.generator = { ...site.generator, installed: false }
  const r = simulate(site, { hours: 2, startHour: 12, startSoc: 1, pvPerKWpByHour: [1, 1], stepS: 60 })
  // 10 kW of sun against about 2 kW of load: only the load's share is used, the battery stays full.
  const loadKWh = r.samples.reduce((a, s) => a + s.loadKW, 0) / r.samples.length * 2
  expect(r.pvKWh).toBeCloseTo(loadKWh, 0)
  expect(r.samples.at(-1)?.soc).toBeCloseTo(1, 3)
})

test('after the low voltage disconnect the sun recharges the battery and the site comes back', () => {
  const site = offGrid()
  site.pvKWp = 6
  site.generator = { ...site.generator, installed: false }
  // A night with an almost empty battery, then a sunny day.
  const light = [...new Array(6).fill(0), ...new Array(10).fill(0.8)]
  const r = simulate(site, { hours: 16, startHour: 0, startSoc: 0.15, pvPerKWpByHour: light, stepS: 60 })
  expect(r.siteDownMin).not.toBeNull()
  expect(r.samples.at(-1)?.siteUp).toBe(true)
  // The first disconnect reconnects too once the battery has recovered.
  expect(r.samples.at(-1)?.shed).toBe(false)
  expect(r.events.some((e) => e.text.startsWith('Akü güneşle toparlandı'))).toBe(true)
})

test('in the cold the heat exchanger fans stop, so the equipment keeps the cabin warm', () => {
  const site = offGrid()
  const r = simulate(site, { hours: 48, startHour: 0, outsideAt: () => -15, pvPerKWpByHour: [0], stepS: 60 })
  const late = r.samples.filter((s) => s.min > 24 * 60 && s.siteUp)
  // With the fans always on, the cabin would sit only a few kelvin above −15 °C.
  expect(Math.min(...late.map((s) => s.cabinC))).toBeGreaterThan(5)
  expect(late.some((s) => s.cooler === 'yok')).toBe(true)
})
