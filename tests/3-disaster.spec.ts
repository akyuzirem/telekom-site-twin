import { expect, test } from '@playwright/test'
import { type FieldCrews, type FieldSite, fieldRun } from '../src/layers/3-calc'

const site = (over: Partial<FieldSite>): FieldSite => ({
  id: 0, x: 0, y: 0, subscribers: 1000, hub: null, batteryH: 4, rechargeH: 10,
  fixedGen: false, fuelL: 0, tankL: 0, genLph: 1.5, gridBackH: Number.POSITIVE_INFINITY, destroyed: false, ...over,
})
const noCrews: FieldCrews = { count: 0, speedKmh: 30, roadFactor: 1, hookupH: 1, refuelH: 0.5, depot: { x: 0, y: 0 }, mobileGens: 0, mobileTankL: 200 }

test('with no help a site lives on its battery, then goes dark', () => {
  const r = fieldRun([site({ batteryH: 4 })], noCrews, 'deadline', 24)
  // Down from hour 4 to 24: 20 hours of its 1000 subscribers.
  expect(r.lostSubscriberH).toBeCloseTo(20 * 1000, -2)
  expect(r.sites[0].downAtH).toBeCloseTo(4, 0)
})

test('a fixed generator carries the site until its fuel runs out', () => {
  // 30 litres at 1.5 L/h is 20 hours of generator, then the full battery adds its 4 hours.
  const r = fieldRun([site({ fixedGen: true, fuelL: 30, tankL: 100 })], noCrews, 'deadline', 48)
  expect(r.sites[0].downAtH).toBeCloseTo(24, 0)
})

test('the grid coming back ends the outage for that site', () => {
  const r = fieldRun([site({ batteryH: 4, gridBackH: 10 })], noCrews, 'deadline', 24)
  expect(r.lostSubscriberH).toBeCloseTo(6 * 1000, -2)
})

test('a site whose hub is down loses service even with power of its own', () => {
  const sites = [site({ id: 0, batteryH: 2, subscribers: 100 }), site({ id: 1, hub: 0, batteryH: 100, subscribers: 1000 })]
  const r = fieldRun(sites, noCrews, 'deadline', 10)
  // The hub goes dark at hour 2 and takes its child with it: 8 hours of 1100 subscribers.
  expect(r.lostSubscriberH).toBeCloseTo(8 * 1100, -2)
})

test('a crew that brings a mobile generator in time keeps the site up', () => {
  const crews = { ...noCrews, count: 1, mobileGens: 1, speedKmh: 30 }
  const r = fieldRun([site({ x: 30, batteryH: 6 })], crews, 'deadline', 48)
  // One hour on the road and one to connect, well inside the six hours of battery.
  expect(r.lostSubscriberH).toBe(0)
  expect(r.mobileGensUsed).toBe(1)
})

test('serving the site that runs out first beats serving the nearest one', () => {
  // Near site has a day of battery, the far one two hours; one crew, one generator.
  const sites = [site({ id: 0, x: 5, batteryH: 24 }), site({ id: 1, x: 30, batteryH: 3 })]
  const crews = { ...noCrews, count: 1, mobileGens: 1 }
  const nearest = fieldRun(sites, crews, 'nearest', 24)
  const deadline = fieldRun(sites, crews, 'deadline', 24)
  expect(deadline.lostSubscriberH).toBeLessThan(nearest.lostSubscriberH)
})

test('weighing subscribers sends the crew to the site that serves more people', () => {
  // Both run out at the same time and lie equally far; one carries ten times the subscribers through its children.
  const sites = [
    site({ id: 0, x: 20, batteryH: 3, subscribers: 100 }),
    site({ id: 1, x: -20, batteryH: 3, subscribers: 100 }),
    site({ id: 2, x: -21, hub: 1, batteryH: 100, subscribers: 1000 }),
  ]
  const crews = { ...noCrews, count: 1, mobileGens: 1 }
  const value = fieldRun(sites, crews, 'value', 24)
  expect(value.sites[1].downAtH).toBeNull()
  expect(value.sites[0].downAtH).not.toBeNull()
})

test('destroyed sites stay dark and are not visited', () => {
  const crews = { ...noCrews, count: 1, mobileGens: 1 }
  const r = fieldRun([site({ destroyed: true })], crews, 'deadline', 24)
  expect(r.mobileGensUsed).toBe(0)
  expect(r.sites[0].downAtH).toBe(0)
})

test('a refuel brings only the fuel the region has on hand', () => {
  // The generator holds 30 litres (20 hours) and the crew has no fuel to give: the site still goes dark at 24 hours.
  const s = site({ fixedGen: true, fuelL: 30, tankL: 100 })
  const dry = fieldRun([s], { ...noCrews, count: 1, fuelStockL: 0, fuelSupplyLph: 0 }, 'deadline', 48)
  expect(dry.sites[0].downAtH).toBeCloseTo(24, 0)
  expect(dry.fuelDeliveredL).toBe(0)
  const wet = fieldRun([s], { ...noCrews, count: 1 }, 'deadline', 48)
  expect(wet.sites[0].downAtH).toBeNull()
})
