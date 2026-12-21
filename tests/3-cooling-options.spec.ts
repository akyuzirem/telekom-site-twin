import { expect, test } from '@playwright/test'
import { cloneSite, type Site, templateById } from '../src/layers/1-equipment'
import { type Scenario, simulate } from '../src/layers/3-calc'

// Ways to keep a cabin cool when its air conditioner has lost the grid: a 48 V compressor on the battery, a phase
// change material that melts in the warming cabin, and cooling the cabin down before an announced outage.

const site = (extra: Partial<Site['cooling']> = {}, chemistry: 'vrla' | 'lfp' = 'lfp') => {
  const s = cloneSite(templateById('kirsal').site)
  s.generator = { ...s.generator, installed: false }
  s.battery = { ...s.battery, chemistry, soh: 1 }
  s.cooling = { ...s.cooling, ...extra }
  return s
}
const DC = { dcKlima: { kW: 1.85, cop: 3, setpointC: 35 } }
const PCM = { pcm: { kg: 50, meltC: 30, latentKJPerKg: 190, wPerK: 200 } }
const LEAD = 180
const run = (s: Site, extra: Partial<Scenario> = {}) =>
  simulate(s, { hours: 15, startHour: 9, outsideAt: () => 38, outage: { startMin: LEAD, durationMin: 720 }, stepS: 60, ...extra })

test('a 48 V compressor holds a hot cabin below the limit and the battery pays for it', () => {
  const plain = run(site()), dc = run(site(DC))
  expect(plain.overheatMin).not.toBeNull()
  expect(dc.overheatMin).toBeNull()
  expect(Math.max(...dc.samples.filter((x) => x.min < (dc.siteDownMin as number)).map((x) => x.cabinC))).toBeLessThan(36)
  expect(dc.siteDownMin as number).toBeLessThan(plain.siteDownMin as number)
  expect(dc.siteDownMin as number).toBeGreaterThan(plain.overheatMin as number)
  expect(dc.coolingDcKWh).toBeGreaterThan(1)
  expect(dc.samples.some((x) => x.cooler === 'dcklima')).toBe(true)
})

test('the 48 V compressor draws the heat it moves over its COP, and rests while the grid runs the main unit', () => {
  const dc = run(site(DC))
  expect(dc.samples.filter((x) => x.gridOn).some((x) => x.cooler === 'dcklima')).toBe(false)
  const steady = dc.samples.filter((x) => x.cooler === 'dcklima' && x.siteUp && !x.shed).at(-1)
  // 3 kW × 0.45 of equipment heat, some sun and a wall leak from the 38 °C outside, over a COP of 3.
  expect((steady?.loadKW ?? 0) - 3).toBeGreaterThan(0.4)
  expect((steady?.loadKW ?? 0) - 3).toBeLessThan(1.85 / 3 + 0.01)
})

test('a phase change material delays the limit by about its latent heat over the cabin heat', () => {
  const plain = run(site()), pcm = run(site(PCM))
  const gainH = ((pcm.overheatMin ?? pcm.siteDownMin ?? 0) - (plain.overheatMin ?? 0)) / 60
  const fullH = (50 * 190) / 3600 / 1.6
  expect(gainH).toBeGreaterThan(fullH * 0.6)
  expect(gainH).toBeLessThan(fullH * 1.3)
})

test('the material freezes again once the air conditioner is back, and helps in the next outage', () => {
  const twice = (s: Site) => simulate(s, {
    hours: 40, startHour: 9, outsideAt: () => 38, stepS: 60, outage: null, shedOn: 'lvd',
    outages: [{ startMin: 0, durationMin: 120 }, { startMin: 26 * 60, durationMin: 120 }],
  })
  const peak = (r: ReturnType<typeof simulate>, from: number, to: number) => Math.max(...r.samples.filter((x) => x.min >= from && x.min <= to).map((x) => x.cabinC))
  const pcm = twice(site(PCM)), plain = twice(site())
  expect(peak(pcm, 1560, 1690)).toBeLessThan(peak(plain, 1560, 1690) - 3)
  expect(Math.abs(peak(pcm, 0, 130) - peak(pcm, 1560, 1690))).toBeLessThan(2)
})

test('cooling down before an announced outage buys time and stops when the outage starts', () => {
  const plain = run(site()), pre = run(site(), { precool: { leadMin: LEAD, setpointC: 18 } })
  const before = pre.samples.find((x) => x.min === LEAD)
  expect(before?.cabinC).toBeLessThan(19)
  const gain = (pre.overheatMin as number) - (plain.overheatMin as number)
  expect(gain).toBeGreaterThan(20)
  expect(gain).toBeLessThan(75)
})

test('with a 48 V compressor the generator no longer has to come back for the cabin', () => {
  const sunny = Array.from({ length: 48 }, (_, h) => (h % 24 >= 8 && h % 24 < 17 ? 0.8 : 0))
  const week = (extra: Partial<Site['cooling']>) => {
    const s = site(extra)
    s.pvKWp = 6
    s.generator = { ...s.generator, installed: true }
    return simulate(s, {
      hours: 48, startHour: 0, outsideAt: () => 36, sunByHour: sunny, pvPerKWpByHour: sunny, outage: { startMin: 0, durationMin: 48 * 60 },
      stepS: 60, genControl: 'sun', genStartSoc: 0.5,
    })
  }
  const plain = week({}), dc = week(DC)
  expect(plain.events.some((e) => e.text.includes('klima için'))).toBe(true)
  expect(dc.events.some((e) => e.text.includes('klima için'))).toBe(false)
  expect(dc.fuelL).toBeLessThan(plain.fuelL)
})

test('the main air conditioner is billed for the heat it moves: a cold day costs less than a hot one', () => {
  const day = (outsideC: number) => simulate(site(), { hours: 24, startHour: 0, outsideAt: () => outsideC, outage: null, stepS: 60 })
  // Between two steady days only the wall changes: 20 W/K × 10 K × 24 h over a COP of 3 = 1.6 kWh.
  expect(day(35).gridKWh - day(25).gridKWh).toBeCloseTo(1.6, 1)
})
