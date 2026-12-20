import { expect, test } from '@playwright/test'
import { EQUIPMENT_AIR_C, templateById } from '../src/layers/1-equipment'
import { simulate, snapshot } from '../src/layers/3-calc'

test('a healthy generator keeps the rural site up through a four-hour outage', () => {
  const result = simulate(templateById('kirsal').site, { outsideAt: () => 30 })
  expect(result.siteDownMin).toBeNull()
  expect(result.genStarts).toBe(1)
  const texts = result.events.map((e) => e.text)
  const order = ['Şebeke kesildi', 'ATS jeneratörü çalıştırdı', 'Jeneratör yükü aldı', 'Şebeke geri geldi', 'Yük şebekeye aktarıldı', 'Jeneratör soğudu']
  const at = order.map((word) => texts.findIndex((text) => text.startsWith(word)))
  expect(at.every((i) => i >= 0)).toBe(true)
  expect([...at].sort((a, b) => a - b)).toEqual(at)
})

test('when the generator fails, the site goes down near the battery autonomy', () => {
  const site = templateById('kirsal').site
  const result = simulate(site, { outsideAt: () => 25, generatorFails: true, outage: { startMin: 30, durationMin: 600 } })
  expect(result.events.some((e) => e.text.startsWith('Jeneratör çalışmadı'))).toBe(true)
  expect(result.siteDownMin).not.toBeNull()
  const downH = ((result.siteDownMin ?? 0) - 30) / 60
  const paper = snapshot(site, 25).autonomyH
  expect(downH).toBeGreaterThan(paper * 0.75)
  expect(downH).toBeLessThan(paper * 1.4)
  expect(result.shedMin).not.toBeNull()
})

test('the off-grid site cycles its generator at high load a few hours a day', () => {
  const result = simulate(templateById('sebekesiz').site, { hours: 72, outage: null, startSoc: 0.9, outsideAt: () => 20 })
  expect(result.siteDownMin).toBeNull()
  expect(result.genStarts).toBeGreaterThanOrEqual(3)
  expect(result.genMeanLoadShare).toBeGreaterThan(0.5)
  expect(result.genRunH / 3).toBeLessThan(12)
  expect(result.minSoc).toBeGreaterThan(0.2)
})

test('the cabin heats once the cooler loses its power', () => {
  const site = templateById('kirsal').site
  const result = simulate(site, { outsideAt: () => 38, generatorFails: true, outage: { startMin: 30, durationMin: 600 } })
  const before = result.samples.find((s) => s.min >= 25)?.cabinC ?? 0
  const later = result.samples.find((s) => s.min >= 120)?.cabinC ?? 0
  expect(later).toBeGreaterThan(before + 2)
})

test('on a hot day without the cooler the cabin passes the ETSI limit before the battery runs out', () => {
  const site = templateById('kirsal').site
  const result = simulate(site, { outsideAt: () => 38, generatorFails: true, outage: { startMin: 30, durationMin: 600 } })
  expect(EQUIPMENT_AIR_C.exceptionalHigh).toBe(45)
  expect(result.overheatMin).not.toBeNull()
  expect(result.siteDownMin).not.toBeNull()
  expect(result.overheatMin ?? Infinity).toBeLessThan(result.siteDownMin ?? 0)
  expect(result.events.some((e) => e.kind === 'cooling' && e.text.includes('45 °C'))).toBe(true)
})

test('on a cool day the battery, not the heat, ends the outage', () => {
  const site = templateById('kirsal').site
  const result = simulate(site, { outsideAt: () => 5, generatorFails: true, outage: { startMin: 30, durationMin: 600 } })
  expect(result.siteDownMin).not.toBeNull()
  expect(result.overheatMin).toBeNull()
})
