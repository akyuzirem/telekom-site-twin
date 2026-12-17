import { expect, test } from '@playwright/test'
import { TEMPLATES } from '../src/layers/1-equipment'
import { snapshot } from '../src/layers/3-calc'
import { CONCEPTS, conceptById, ROLES } from '../src/layers/5-knowledge/concepts'
import { PART_NOTES } from '../src/layers/5-knowledge/parts'

test('every concept speaks to every role and has a unique id', () => {
  expect(new Set(CONCEPTS.map((c) => c.id)).size).toBe(CONCEPTS.length)
  for (const c of CONCEPTS) for (const role of ROLES) expect(c.views[role.id].length).toBeGreaterThan(20)
})

test('concepts named by parts and warnings exist', () => {
  for (const part of PART_NOTES) for (const id of part.concepts) expect(conceptById(id), id).toBeTruthy()
  for (const tpl of TEMPLATES) {
    for (const outside of [-10, 20, 40]) {
      for (const w of snapshot(tpl.site, outside).warnings) if (w.concept) expect(conceptById(w.concept), w.concept).toBeTruthy()
    }
  }
})

test('worked examples and live lines run on every template', () => {
  for (const tpl of TEMPLATES) {
    for (const c of CONCEPTS) if (c.example) expect(c.example(tpl.site)).not.toContain('NaN')
    for (const p of PART_NOTES) for (const line of p.live(tpl.site)) expect(line).not.toContain('NaN')
  }
})
