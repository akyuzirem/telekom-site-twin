import { expect, test } from '@playwright/test'
import { templateById } from '../src/layers/1-equipment'
import {
  apparentKVA, autonomyH, bank, calendarLifeFromTemps, calendarLifeY, cooling, coolerKW, deltaT, energyKWh, inputKW, outdoorUnitKW, requiredWPerK, snapshot,
} from '../src/layers/3-calc'

// The worked examples of the formula card, as taught in the lessons.
test('battery energy and autonomy: 2 × 150 Ah at 80 % health carries 1.8 kW for about 6.4 h', () => {
  const kWh = energyKWh(48, 300)
  expect(kWh).toBeCloseTo(14.4, 5)
  expect(autonomyH(kWh * 0.8, 1.8)).toBeCloseTo(6.4, 5)
})

test('series adds voltage, parallel adds capacity, energy depends on the count', () => {
  expect(bank(12, 100, 4, 1)).toEqual({ volts: 48, ah: 100, kWh: 4.8 })
  expect(bank(12, 100, 1, 4)).toEqual({ volts: 12, ah: 400, kWh: 4.8 })
  expect(bank(12, 100, 4, 2).kWh).toBeCloseTo(9.6, 5)
})

test('efficiency and apparent power divide', () => {
  expect(inputKW(3, 0.95)).toBeCloseTo(3.158, 3)
  expect(apparentKVA(inputKW(3, 0.95) + 1.5, 0.9)).toBeCloseTo(5.18, 2)
})

test('thermal Ohm law and cooling', () => {
  expect(20 + deltaT(1600, 80)).toBe(40)
  expect(requiredWPerK(1600, 30, 20)).toBe(160)
  expect(requiredWPerK(1600, 30, 35)).toBe(Number.POSITIVE_INFINITY)
  expect(coolerKW(1.6, 3.2)).toBe(0.5)
  expect(outdoorUnitKW(1.6, 3.2)).toBeCloseTo(2.1, 5)
})

test('VRLA life halves every 10 °C above 25 °C', () => {
  expect(calendarLifeY(10, 25, 10)).toBe(10)
  expect(calendarLifeY(10, 35, 10)).toBeCloseTo(5, 5)
  expect(calendarLifeY(10, 45, 10)).toBeCloseTo(2.5, 5)
  expect(calendarLifeY(10, 15, 10)).toBe(10)
})

test('a swinging temperature wears VRLA faster than its mean suggests', () => {
  // Half the time at 25 °C, half at 45 °C: the mean of 35 °C says 5 years, but the hot half ages four times as fast.
  const temps = [25, 45, 25, 45]
  expect(calendarLifeY(10, 35, 10)).toBeCloseTo(5, 5)
  expect(calendarLifeFromTemps(10, temps, 10)).toBeCloseTo(4, 5)
  expect(calendarLifeFromTemps(10, [25, 25, 25], 10)).toBe(10)
  expect(calendarLifeFromTemps(10, [15, 15], 10)).toBe(10)
})

test('an exchanger alone never cools below the outside temperature', () => {
  const site = templateById('sebekesiz').site
  for (const outside of [-5, 10, 25, 40]) expect(cooling(site, 1200, outside).cabinC).toBeGreaterThan(outside)
})

test('a hybrid cabin uses the exchanger in winter and the cooler in summer', () => {
  const site = templateById('sehir').site
  expect(cooling(site, 2500, 5).mode).toBe('esanjor')
  expect(cooling(site, 2500, 35).mode).toBe('klima')
  expect(cooling(site, 2500, 35).cabinC).toBe(site.cooling.setpointC)
})

test('the rural site warns when its cooler is lost and the cabin runs hot', () => {
  const site = { ...templateById('kirsal').site, cooling: { ...templateById('kirsal').site.cooling, type: 'esanjor' as const } }
  const snap = snapshot(site, 35)
  expect(snap.cooling.cabinC).toBeGreaterThan(40)
  expect(snap.warnings.some((w) => w.level === 'kritik')).toBe(true)
})

test('paper autonomy exceeds the real one by the state of health', () => {
  const snap = snapshot(templateById('kirsal').site, 25)
  expect(snap.autonomyH / snap.paperAutonomyH).toBeCloseTo(0.8, 5)
})
