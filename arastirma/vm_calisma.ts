// Study (phase 2, data hall): how long does a chilled-water data hall stay within the ASHRAE A1 allowable inlet limit
// after the power fails, as the rack density grows, and what does each measure buy? The model is the calibrated
// well-mixed hall (src/layers/3-calc/datahall.ts, fitted in vm_kalibrasyon.ts to White Paper 179).
// Run: npx --yes tsx arastirma/vm_calisma.ts   (writes arastirma/sonuc/vm_calisma.json)
import { readFileSync, writeFileSync } from 'node:fs'
import { DATA_HALL_EXAMPLE, DATA_HALL_INLET_C, type DataHall } from '../src/layers/1-equipment'
import { type HallOutage, hallOutage, tankForLimit } from '../src/layers/3-calc'

const fit = JSON.parse(readFileSync(new URL('./sonuc/vm_kalibrasyon.json', import.meta.url), 'utf8')).params
/** Rack densities, kW per rack. The fit reaches 12 kW; above that the results are an extrapolation, and racks of
 * 30 kW and more are usually liquid cooled, which this air-side model does not describe. */
const DENSITIES = [4, 8, 12, 20, 30]
/** Generator start: the paper's 60 s and a fast 10 s start (the NFPA 110 "Type 10" class). */
const GEN_STARTS_S = [60, 10]
const STANDARD_CHILLER_S = 720
const QUICK_CHILLER_S = 300

// Electric power of the cooling's movers, to size the battery that keeps them running (representative values):
// fan power = airflow × pressure / efficiency, pump power = water flow × head / efficiency.
/** Coil airflow per kW of IT, m³/s: the paper's 45 m³/s for 400 kW. */
const AIRFLOW_M3S_PER_KW = 45 / 400
const FAN_PA = 500
const FAN_EFFICIENCY = 0.6
const PUMP_PA = 250_000
const PUMP_EFFICIENCY = 0.7
/** Compressor chiller efficiency, kW of cooling per kW of electricity (representative). */
const CHILLER_COP = 5
/** UPS autonomy the battery is sized for, minutes (a common design value; representative). */
const UPS_MIN = 5

const hall = (kw: number, tankM3 = 0): DataHall => ({ ...DATA_HALL_EXAMPLE, ...fit, kwPerRack: kw, tankM3 })
const MEASURES = [
  { id: 'temel', name: 'Temel: fan ve pompalar jeneratörde, standart soğutucu', ups: false, chillerS: STANDARD_CHILLER_S, tankM3: 0 },
  { id: 'ups', name: 'Fan ve pompalar UPS\'te', ups: true, chillerS: STANDARD_CHILLER_S, tankM3: 0 },
  { id: 'hizli', name: 'Hızlı soğutucu (5 dk)', ups: false, chillerS: QUICK_CHILLER_S, tankM3: 0 },
  { id: 'depo', name: '2,3 m³ soğuk su deposu', ups: false, chillerS: STANDARD_CHILLER_S, tankM3: 2.3 },
  { id: 'ups_hizli', name: 'UPS + hızlı soğutucu', ups: true, chillerS: QUICK_CHILLER_S, tankM3: 0 },
  { id: 'hepsi', name: 'UPS + hızlı soğutucu + 2,3 m³ depo', ups: true, chillerS: QUICK_CHILLER_S, tankM3: 2.3 },
]

const results: Record<string, unknown>[] = []
for (const genS of GEN_STARTS_S) {
  for (const kw of DENSITIES) {
    for (const m of MEASURES) {
      const o: HallOutage = {
        genStartS: genS, chillerRestartS: m.chillerS, chillerRampS: fit.chillerRampS, fansOnUps: m.ups, pumpsOnUps: m.ups,
        durationS: 1800, stepS: 1,
      }
      const r = hallOutage(hall(kw, m.tankM3), o)
      const over = r.samples.filter((x) => x.airC > DATA_HALL_INLET_C.allowableHigh).length
      const firstMin = Math.max(...r.samples.filter((x) => x.s <= 60).map((x) => x.airC))
      results.push({
        genStartS: genS, kwPerRack: kw, measure: m.id, name: m.name,
        secondsTo32: r.overLimitS, minutesOver32: +(over / 60).toFixed(1), peakC: +r.peakC.toFixed(1), firstMinuteC: +firstMin.toFixed(1),
      })
    }
  }
}

// The battery side: what keeping the movers (or the whole chiller) on the UPS adds, per kW of IT.
const fanKWPerKW = (AIRFLOW_M3S_PER_KW * FAN_PA) / FAN_EFFICIENCY / 1000
const pumpKWPerKW = ((1 / (4186 * DATA_HALL_EXAMPLE.chwDeltaK)) * PUMP_PA) / PUMP_EFFICIENCY / 1000
const chillerKWPerKW = 1 / CHILLER_COP
const battery = {
  upsMinutes: UPS_MIN,
  fanKWPerItKW: +fanKWPerKW.toFixed(3),
  pumpKWPerItKW: +pumpKWPerKW.toFixed(3),
  moversShareOfItBattery: +(fanKWPerKW + pumpKWPerKW).toFixed(3),
  chillerShareOfItBattery: +(fanKWPerKW + pumpKWPerKW + chillerKWPerKW).toFixed(3),
}

// The tank that would hold 32 °C with the movers on UPS, by chiller type. The calibration check (Table 2) showed the
// model needs 15–42 % less storage than the paper, so these are lower bounds.
const tanks = DENSITIES.map((kw) => {
  const o = (chillerS: number): HallOutage => ({
    genStartS: 60, chillerRestartS: chillerS, chillerRampS: fit.chillerRampS, fansOnUps: true, pumpsOnUps: true, durationS: 1800, stepS: 1,
  })
  return {
    kwPerRack: kw,
    standardM3AtLeast: +tankForLimit(hall(kw), o(STANDARD_CHILLER_S), DATA_HALL_INLET_C.allowableHigh).toFixed(1),
    quickM3AtLeast: +tankForLimit(hall(kw), o(QUICK_CHILLER_S), DATA_HALL_INLET_C.allowableHigh).toFixed(1),
  }
})
console.table(tanks)

writeFileSync(new URL('./sonuc/vm_calisma.json', import.meta.url), `${JSON.stringify({ fit, battery, tanks, results }, null, 2)}\n`)
console.log(battery)
for (const genS of GEN_STARTS_S) {
  console.log(`\nJeneratör ${genS} s: 32 °C'ye kadar saniye (aşılmazsa -), en yüksek °C`)
  console.table(Object.fromEntries(MEASURES.map((m) => [m.id, Object.fromEntries(DENSITIES.map((kw) => {
    const r = results.find((x) => x.genStartS === genS && x.kwPerRack === kw && x.measure === m.id) as Record<string, number | null>
    return [`${kw}kW`, `${r.secondsTo32 ?? '-'} / ${r.peakC}`]
  }))])))
}
