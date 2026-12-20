import { expect, test } from '@playwright/test'
import { DATA_HALL_EXAMPLE, DATA_HALL_INLET_C } from '../src/layers/1-equipment'
import { airHeatCapacityKJPerK, hallOutage, tankForLimit } from '../src/layers/3-calc'

const hall = DATA_HALL_EXAMPLE
const baseline = { genStartS: 60, chillerRestartS: 720, fansOnUps: false, pumpsOnUps: false, durationS: 1800, stepS: 1 }

test('with no outage the hall stays where its cooling holds it', () => {
  const r = hallOutage(hall, { ...baseline, genStartS: 0, chillerRestartS: 0, fansOnUps: true, pumpsOnUps: true })
  expect(r.peakC).toBeCloseTo(hall.roomC, 1)
  expect(r.overLimitS).toBeNull()
})

test('right after the cooling stops, all IT heat goes into the air', () => {
  // Before the solid parts warm, the servers pass their whole load to the room air: dT/dt = P / C_air.
  const r = hallOutage(hall, { ...baseline, genStartS: 99_999, chillerRestartS: 99_999, durationS: 10 })
  const pKW = hall.racks * hall.kwPerRack
  const rate = (r.samples[1].airC - r.samples[0].airC) / (r.samples[1].s - r.samples[0].s)
  expect(rate).toBeCloseTo(pKW / airHeatCapacityKJPerK(hall.airM3), 2)
})

test('heat is conserved: what the IT gives off is stored or carried away by the chiller', () => {
  const r = hallOutage(hall, baseline)
  const pKW = hall.racks * hall.kwPerRack
  expect(r.storedKJ + r.chillerKJ).toBeCloseTo(pKW * baseline.durationS, -2)
})

test('fans and pumps on UPS remove the first spike; a tank lowers the second', () => {
  const first = (r: ReturnType<typeof hallOutage>) => Math.max(...r.samples.filter((x) => x.s <= 60).map((x) => x.airC))
  const onGen = hallOutage(hall, baseline)
  const onUps = hallOutage(hall, { ...baseline, fansOnUps: true, pumpsOnUps: true })
  expect(first(onGen)).toBeGreaterThan(first(onUps) + 3)
  const tank = hallOutage({ ...hall, tankM3: 5 }, { ...baseline, fansOnUps: true, pumpsOnUps: true })
  expect(tank.peakC).toBeLessThan(onUps.peakC)
})

test('the tank found for a limit just keeps the hall at that limit', () => {
  const o = { ...baseline, fansOnUps: true, pumpsOnUps: true }
  const m3 = tankForLimit(hall, o, DATA_HALL_INLET_C.allowableHigh)
  expect(m3).toBeGreaterThan(0)
  expect(hallOutage({ ...hall, tankM3: m3 }, o).peakC).toBeLessThanOrEqual(DATA_HALL_INLET_C.allowableHigh + 0.05)
  expect(hallOutage({ ...hall, tankM3: m3 * 0.8 }, o).peakC).toBeGreaterThan(DATA_HALL_INLET_C.allowableHigh)
})
