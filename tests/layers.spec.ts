import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

// Each layer may use only the layers below it, so a lower layer can be lifted out on its own.
const root = fileURLToPath(new URL('../src/layers', import.meta.url))
const order = (name: string) => Number(name.split('-')[0])
// Lower layers a layer still may not use: the knowledge layer (5) stands apart from the scene (4) and the site
// conditions (2); calculations (3) take conditions as plain numbers, not from layer 2.
const EXCLUDED: Record<number, number[]> = { 3: [2], 4: [2], 5: [2, 4] }
const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? files(path) : /\.(ts|vue)$/.test(name) ? [path] : []
})

test('layers import only from lower layers', () => {
  const wrong: string[] = []
  for (const layer of readdirSync(root)) {
    for (const file of files(join(root, layer))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/from '\.\.\/(\d-[a-z]+)/g)) {
        const target = match[1]
        const allowed = order(target) < order(layer) && !(EXCLUDED[order(layer)] ?? []).includes(order(target))
        if (!allowed) wrong.push(`${layer} → ${target} (${file})`)
      }
    }
  }
  expect(wrong).toEqual([])
})

test('other layers import a layer only through its index', () => {
  const wrong: string[] = []
  for (const layer of readdirSync(root)) {
    for (const file of files(join(root, layer))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/from '\.\.\/(\d-[a-z]+)\/([^']+)'/g)) wrong.push(`${match[1]}/${match[2]} (${file})`)
    }
  }
  expect(wrong).toEqual([])
})
