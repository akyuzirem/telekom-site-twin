// Calibration of the data hall model against White Paper 179 (Schneider Electric, Lin, Zhang, VanGilder, 2013).
// The paper gives the hall of its Example 1 and several results, but not four of the model's inputs: the specific
// heat of the racks' solid parts, the heat path from them to the air, the chilled water in the pipes and the room's
// starting temperature. They are found by least squares: the values that make the model reproduce the published
// results as closely as possible, searched with the Nelder–Mead simplex method.
// Run: npx --yes tsx arastirma/vm_kalibrasyon.ts   (writes arastirma/sonuc/vm_kalibrasyon.json)
import { writeFileSync } from 'node:fs'
import { DATA_HALL_EXAMPLE, DATA_HALL_INLET_C, type DataHall } from '../src/layers/1-equipment'
import { type HallOutage, hallOutage, tankForLimit } from '../src/layers/3-calc'

const F_TO_C = (f: number) => ((f - 32) * 5) / 9
const STEP_S = 2
const base: HallOutage = { genStartS: 60, chillerRestartS: 720, fansOnUps: false, pumpsOnUps: false, durationS: 1800, stepS: STEP_S }
const allStrategies = { ...base, fansOnUps: true, pumpsOnUps: true }

const allQuick = { ...allStrategies, chillerRestartS: 300 }
type Case = { what: string; kw: number; tankM3: number; o: HallOutage; firstMinute?: boolean; value: number }
/** Peaks read off the paper's Figures 4 and 5 (°F on the paper's axis, to about ±1 °F). The model is fitted to these. */
const FIT_CASES: Case[] = [
  { what: 'Şekil 4: temel durum, jeneratörden önceki ilk tepe', kw: 4, tankM3: 0, o: base, firstMinute: true, value: F_TO_C(91.5) },
  { what: 'Şekil 4: temel durum, en yüksek', kw: 4, tankM3: 0, o: base, value: F_TO_C(106) },
  { what: 'Şekil 4: soğutucu 5 dk', kw: 4, tankM3: 0, o: { ...base, chillerRestartS: 300 }, value: F_TO_C(98) },
  { what: 'Şekil 4: 2,3 m³ depo', kw: 4, tankM3: 2.3, o: base, value: F_TO_C(93) },
  { what: 'Şekil 4/5: bütün önlemler, 4 kW/kabin', kw: 4, tankM3: 2.3, o: allQuick, value: F_TO_C(87.7) },
  { what: 'Şekil 5: bütün önlemler, 1 kW/kabin', kw: 1, tankM3: 2.3, o: allQuick, value: F_TO_C(82.3) },
  { what: 'Şekil 5: bütün önlemler, 8 kW/kabin', kw: 8, tankM3: 2.3, o: allQuick, value: F_TO_C(95.8) },
  { what: 'Şekil 5: bütün önlemler, 12 kW/kabin', kw: 12, tankM3: 2.3, o: allQuick, value: F_TO_C(103) },
]
/** Table 2 is kept out of the fit and used to check it: storage that holds the room at 32 °C, fans and pumps on UPS. */
const CHECK_TANKS = [[4, 4.9, 1.3], [8, 14.4, 4.9], [12, 26.5, 9.5]].flatMap(([kw, std, quick]) => [
  { what: `Tablo 2: ${kw} kW/kabin, standart soğutucu (12 dk), depo m³`, kw, chillerS: 720, value: std },
  { what: `Tablo 2: ${kw} kW/kabin, hızlı soğutucu (5 dk), depo m³`, kw, chillerS: 300, value: quick },
])

type Params = [number, number, number, number]
const NAMES = ['solidKJPerKgK', 'solidKWPerKPerRack', 'pipeM3', 'chillerRampS'] as const
const LOW: Params = [0.05, 0.02, 0.05, 0]
const HIGH: Params = [1.5, 10, 20, 600]
const hallOf = (p: Params, kw: number, tankM3 = 0): DataHall => ({
  ...DATA_HALL_EXAMPLE, kwPerRack: kw, tankM3, solidKJPerKgK: p[0], solidKWPerKPerRack: p[1], pipeM3: p[2],
})
function peakOf(p: Params, c: Case) {
  const r = hallOutage(hallOf(p, c.kw, c.tankM3), { ...c.o, chillerRampS: p[3] })
  return c.firstMinute ? Math.max(...r.samples.filter((x) => x.s <= 90).map((x) => x.airC)) : r.peakC
}
const loss = (p: Params) => FIT_CASES.reduce((sum, c) => sum + (peakOf(p, c) - c.value) ** 2, 0)

// Search in unbounded coordinates mapped into the bounds, so the simplex never leaves them.
const toP = (x: number[]) => x.map((v, i) => LOW[i] + (HIGH[i] - LOW[i]) / (1 + Math.exp(-v))) as Params
const fromP = (p: number[]) => p.map((v, i) => -Math.log((HIGH[i] - LOW[i]) / (v - LOW[i]) - 1))

function nelderMead(f: (x: number[]) => number, x0: number[], iterations: number) {
  let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + 0.8 : v)))].map((x) => ({ x, f: f(x) }))
  for (let k = 0; k < iterations; k++) {
    simplex.sort((a, b) => a.f - b.f)
    const n = x0.length
    const centroid = x0.map((_, j) => simplex.slice(0, n).reduce((s, p) => s + p.x[j], 0) / n)
    const worst = simplex[n]
    const along = (t: number) => centroid.map((c, j) => c + t * (worst.x[j] - c))
    const r = { x: along(-1), f: 0 }
    r.f = f(r.x)
    if (r.f < simplex[0].f) {
      const e = { x: along(-2), f: 0 }
      e.f = f(e.x)
      simplex[n] = e.f < r.f ? e : r
    } else if (r.f < simplex[n - 1].f) {
      simplex[n] = r
    } else {
      const c = { x: along(0.5), f: 0 }
      c.f = f(c.x)
      if (c.f < worst.f) simplex[n] = c
      else simplex = simplex.map((p, i) => (i === 0 ? p : { x: p.x.map((v, j) => simplex[0].x[j] + 0.5 * (v - simplex[0].x[j])), f: 0 }))
        .map((p, i) => (i === 0 ? p : { ...p, f: f(p.x) }))
    }
  }
  simplex.sort((a, b) => a.f - b.f)
  return simplex[0]
}

// Several starts, so a local minimum is less likely to pass for the answer.
const starts: Params[] = [[0.5, 0.5, 1.5, 120], [0.2, 0.2, 0.5, 30], [0.9, 2, 4, 300], [0.3, 5, 1, 200]]
const fits = starts.map((st) => nelderMead((x) => loss(toP(x)), fromP(st), 300))
fits.sort((a, b) => a.f - b.f)
const best = toP(fits[0].x)
const fitRows = FIT_CASES.map((c) => ({ hedef: c.what, yayimlanan: +c.value.toFixed(1), model: +peakOf(best, c).toFixed(1) }))
const checkRows = CHECK_TANKS.map((t) => ({
  hedef: t.what, yayimlanan: t.value,
  model: +tankForLimit(hallOf(best, t.kw), { ...allStrategies, chillerRestartS: t.chillerS, chillerRampS: best[3] }, DATA_HALL_INLET_C.allowableHigh).toFixed(1),
}))
console.table(fitRows)
console.table(checkRows)
const rmse = Math.sqrt(fits[0].f / FIT_CASES.length)
console.log('starts →', fits.map((f) => ({ loss: +f.f.toFixed(3), params: toP(f.x).map((v) => +v.toFixed(3)) })))
const out = {
  params: Object.fromEntries(NAMES.map((n, i) => [n, +best[i].toFixed(3)])),
  rmseK: +rmse.toFixed(2),
  startsLoss: fits.map((f) => +f.f.toFixed(3)),
  fit: fitRows,
  check: checkRows,
}
writeFileSync(new URL('./sonuc/vm_kalibrasyon.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
console.log(out.params, 'RMSE K', out.rmseK)
