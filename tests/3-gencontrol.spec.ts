import { expect, test } from '@playwright/test'
import { cloneSite, templateById } from '../src/layers/1-equipment'
import { type Scenario, simulate } from '../src/layers/3-calc'

// A grid-connected site with PV in a long outage: the hybrid control lets the generator rest while the sun carries
// the load, and brings it back for the battery or for the cabin.

const site = (cooling: 'klima' | 'esanjor' = 'esanjor') => {
  const s = cloneSite(templateById('kirsal').site)
  s.pvKWp = 6
  s.battery = { ...s.battery, chemistry: 'lfp', soh: 1 }
  s.cooling = cooling === 'klima' ? s.cooling : { ...s.cooling, type: 'esanjor', klimaKW: 0, exchangerWPerK: 120, setpointC: 35 }
  return s
}
const sunny = Array.from({ length: 48 }, (_, h) => (h % 24 >= 8 && h % 24 < 17 ? 0.8 : 0))
const run = (extra: Partial<Scenario> = {}, s = site()) => simulate(s, {
  hours: 48, startHour: 0, outsideAt: () => 12, sunByHour: sunny, pvPerKWpByHour: sunny, outage: { startMin: 0, durationMin: 48 * 60 }, stepS: 60, ...extra,
})
const at = (r: ReturnType<typeof simulate>, min: number) => r.samples.find((x) => x.min === min)

test('without the control the generator runs through the sunny hours nearly unloaded', () => {
  const r = run()
  expect(at(r, 12 * 60)?.gen).toBe('running')
  expect(r.genLowLoadH).toBeGreaterThan(10)
})

test('with the control the generator rests at noon and the site stays up on the sun', () => {
  const r = run({ genControl: 'sun' })
  expect(at(r, 12 * 60)?.gen).toBe('off')
  expect(at(r, 12 * 60)?.source).toBe('battery')
  expect(r.siteDownMin).toBeNull()
  expect(r.fuelL).toBeLessThan(run().fuelL * 0.75)
  expect(r.genLowLoadH).toBeLessThan(run().genLowLoadH / 2)
})

test('the control waits for a full battery: at night the generator is not stopped', () => {
  const r = run({ genControl: 'sun' })
  expect(at(r, 4 * 60)?.gen).toBe('running')
})

test('after the sun the battery carries the site down to the start level, then the generator returns', () => {
  const r = run({ genControl: 'sun', genStartSoc: 0.5 })
  const back = r.events.find((e) => e.min > 17 * 60 && e.kind === 'ats')
  expect(back?.text).toContain('%50')
  expect(r.minSoc).toBeGreaterThan(0.45)
})

test('a warming cabin brings the generator back for its air conditioner before the equipment is at risk', () => {
  const r = run({ genControl: 'sun', outsideAt: () => 36 }, site('klima'))
  expect(r.genStarts).toBeGreaterThan(1)
  expect(r.maxCabinC).toBeLessThan(40)
})

test('a generator that comes back finds the grid returning as before', () => {
  const r = run({ genControl: 'sun', outage: { startMin: 0, durationMin: 12 * 60 } })
  expect(at(r, 13 * 60)?.source).toBe('grid')
  expect(r.events.filter((e) => e.kind === 'ats' && e.min > 12 * 60 + 10)).toHaveLength(0)
})

test('an off-grid site keeps its own cycling whatever the control says', () => {
  const s = cloneSite(templateById('sebekesiz').site)
  expect(run({ genControl: 'sun' }, s).fuelL).toBe(run({}, s).fuelL)
})
