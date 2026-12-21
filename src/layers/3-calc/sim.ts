import { EQUIPMENT_AIR_C, GENERATOR, RECTIFIER, ratings, rectifierEfficiency, type Site } from '../1-equipment'
import { fuelLph, generatorLoadShare, inputKW } from './basics'
import { cooling, envelopeWPerK } from './steady'

// Layer 3 · Time-stepped simulation of a site through an outage, or of an off-grid site through days of generator
// cycling. The model is a teaching model: one battery state of charge, one cabin temperature, an ATS with its timers
// and a generator that starts, runs, cools down and stops. Every figure it uses comes from the equipment layer.

export type Source = 'grid' | 'gen' | 'battery' | 'none'
export type GenState = 'off' | 'starting' | 'running' | 'cooldown' | 'failed'

export type Scenario = {
  /** Length of the run, hours. */
  hours: number
  /** Clock hour at which the run starts (0–24). */
  startHour: number
  /** Outside temperature for a clock hour (0–24). */
  outsideAt: (hour: number) => number
  /** Grid loss on a grid-connected site, minutes from the start; null = no outage. */
  outage: { startMin: number; durationMin: number } | null
  generatorFails: boolean
  /** Seconds the ATS waits before it starts the generator. */
  atsStartDelayS: number
  /** Minutes the grid must stay stable before the load goes back to it. */
  retransferMin: number
  /** Minutes the generator runs unloaded before it stops. */
  cooldownMin: number
  /** Off-grid cycling: start the generator at this state of charge, stop it at that one. */
  genStartSoc: number
  genStopSoc: number
  /** How the generator of a grid-connected site runs through an outage: 'outage' = from the loss of the grid until it
   * is back; 'sun' = it rests once the battery is at `genStopSoc`, the sun covers the load and the cabin is cool, and
   * returns when the battery falls to `genStartSoc` or the cabin warms up. */
  genControl: 'outage' | 'sun'
  /** Announced outages: the air conditioner cools the cabin to this setpoint in the minutes before each one. */
  precool?: { leadMin: number; setpointC: number }
  /** State of charge at the start of the run. */
  startSoc: number
  /** When the non-critical load is shed on battery: at the low voltage disconnect only ('lvd'), as soon as the site is
   * on battery ('outage'), or once the cabin passes the equipment's normal limit ('heat', the disconnect still
   * applies). Shed equipment no longer heats the cabin. */
  shedOn: 'lvd' | 'outage' | 'heat'
  /** Simulation step, seconds. */
  stepS: number
  /** Measured weather, one value per hour from the start of the run, for runs of days or a year. Air temperature, °C
   * (replaces `outsideAt`); light on the cabin and the array as a share of 1000 W/m² (replaces the built-in daylight
   * curve for the cabin's solar gain); DC output of the PV array per kWp, kW (replaces the built-in curve and its
   * derating). Past the end of a list its last value holds. */
  outsideByHour?: number[]
  sunByHour?: number[]
  pvPerKWpByHour?: number[]
  /** More grid outages, minutes from the start, on top of `outage`. */
  outages?: { startMin: number; durationMin: number }[]
}

export const DEFAULT_SCENARIO: Scenario = {
  hours: 12, startHour: 14, outsideAt: () => 30, outage: { startMin: 30, durationMin: 240 }, generatorFails: false,
  atsStartDelayS: 10, retransferMin: 5, cooldownMin: 5, genStartSoc: 0.3, genStopSoc: 0.9, genControl: 'outage', startSoc: 1, shedOn: 'lvd', stepS: 30,
}

export type Sample = {
  min: number; gridOn: boolean; soc: number; source: Source; gen: GenState; genLoadShare: number; cabinC: number; outsideC: number
  siteUp: boolean; shed: boolean; loadKW: number; pvKW: number; busV: number; batteryKW: number
  /** Which cooler is running: the compressor, the 48 V compressor, the exchanger fans, or none. */
  cooler: 'klima' | 'dcklima' | 'esanjor' | 'yok'
}
export type SimEvent = { min: number; kind: 'grid' | 'ats' | 'gen' | 'battery' | 'site' | 'cooling'; text: string }
export type SimResult = {
  samples: Sample[]; events: SimEvent[]
  /** First minute the running site's cabin passes the equipment's exceptional limit (the run goes on: equipment
   * may throttle or trip there, which the model leaves to the reader). */
  overheatMin: number | null
  siteDownMin: number | null; shedMin: number | null; genRunH: number; genStarts: number; fuelL: number; genMeanLoadShare: number
  /** Hours the generator carried less than its smallest healthy load (wet stacking). */
  genLowLoadH: number
  minSoc: number; maxCabinC: number; equivalentCycles: number; pvKWh: number
  /** Energy taken from the grid: the rectifier's input and the compressor, kWh. */
  gridKWh: number
  /** Energy the DC bus gave to cooling (fans and 48 V compressor) while the site had no AC, kWh. */
  coolingDcKWh: number
}

/** Thermal mass of the cabin with its equipment and batteries, J/K (representative). */
const CABIN_HEAT_CAPACITY = 600_000
/** The first low voltage disconnect sheds the non-critical load this far (as a share of the usable range) above the
 * final disconnect. */
const SHED_SHARE = 0.15
/** After the final disconnect, a site without AC comes back once its battery (charged by the sun) is this far above
 * the first disconnect, as a share of the usable range: the disconnect's reconnect voltage (representative). */
const RECONNECT_SHARE = 0.1
/** The heat exchanger's thermostat stops its fans below this cabin temperature, so the equipment's own heat keeps the
 * cabin (and the battery) warm in winter, °C (representative). */
const EXCHANGER_STOP_C = 15
/** Resting voltage of a full string above its nominal voltage, V (representative). */
const REST_ABOVE_NOMINAL_V = 2.4
/** How hard the cooler's thermostat pulls the cabin back to its setpoint, W per kelvin of error (representative). */
const THERMOSTAT_W_PER_K = 400
/** With the 'sun' control: the cabin temperature that brings the resting generator back for the air conditioner, °C,
 * and how far above its setpoint the cabin may be when the generator goes to rest, K. The first sits 5 K under the
 * equipment's normal limit (representative). */
const GEN_RECALL_C = EQUIPMENT_AIR_C.normalHigh - 5
const GEN_REST_ABOVE_SETPOINT_K = 2
/** Hours of daylight output of a PV array: a sine from 06:00 to 18:00. */
const sun = (hour: number) => Math.max(0, Math.sin((Math.PI * (hour - 6)) / 12))
/** Share of the array's nameplate the built-in curve delivers at full sun (heat, wiring, dirt). */
const PV_DERATE = 0.8
const hourly = (list: number[], hourOfRun: number) => list[Math.min(list.length - 1, Math.floor(hourOfRun))]

export function simulate(site: Site, input: Partial<Scenario> = {}): SimResult {
  const sc: Scenario = { ...DEFAULT_SCENARIO, ...input }
  const r = ratings(site)
  const m = r.model
  const capacityKWh = r.nameplateKWh * site.battery.soh
  const socMin = 1 - m.usableDoD
  const shedSoc = socMin + SHED_SHARE * m.usableDoD
  const stepH = sc.stepS / 3600
  const steps = Math.round((sc.hours * 3600) / sc.stepS)
  const oneWay = Math.sqrt(m.rte)
  const chargeLimitKW = (m.maxChargeC * r.ah * m.floatV) / 1000
  const installedKW = site.rectifier.modules * RECTIFIER.moduleKW
  const c = site.cooling
  const exchanger = c.type !== 'klima' ? c.exchangerWPerK : 0
  const envelope = envelopeWPerK(site)
  const heatCapacity = site.cabin?.heatCapacityJK ?? CABIN_HEAT_CAPACITY

  let soc = Math.min(1, Math.max(socMin, sc.startSoc))
  // The cabin starts where its cooling holds it before anything happens.
  const outsideAt = (hour: number, hourOfRun: number) => (sc.outsideByHour?.length ? hourly(sc.outsideByHour, hourOfRun) : sc.outsideAt(hour))
  const sunAt = (hour: number, hourOfRun: number) => (sc.sunByHour?.length ? hourly(sc.sunByHour, hourOfRun) : sun(hour))
  const pvPerKWpAt = (hour: number, hourOfRun: number) =>
    sc.pvPerKWpByHour?.length ? hourly(sc.pvPerKWpByHour, hourOfRun) : PV_DERATE * sun(hour)
  const outages = [...(sc.outage ? [sc.outage] : []), ...(sc.outages ?? [])]
  const startOutsideC = outsideAt(sc.startHour, 0)
  const startHeatW = site.dcLoadKW * site.cabinHeatShare * 1000 * 1.06 + site.solarGainW * sunAt(sc.startHour, 0)
  let cabinC = cooling(site, startHeatW, startOutsideC, site.gridConnected).cabinC
  let source: Source = site.gridConnected ? 'grid' : 'battery'
  let gen: GenState = 'off'
  let genTimerS = 0
  let gridLostS = 0
  let gridBackS = 0
  let siteUp = true
  let shed = false
  let siteDownMin: number | null = null
  let overheatMin: number | null = null
  let shedMin: number | null = null
  let genRunH = 0
  let genStarts = 0
  let fuelL = 0
  let genLoadSum = 0
  let genLowLoadH = 0
  /** The generator was sent to rest by the 'sun' control and the outage goes on. */
  let resting = false
  let dischargeKWh = 0
  let pvKWh = 0
  let gridKWh = 0
  let coolingDcKWh = 0
  /** Electric power of the 48 V compressor, kW, from the last step's heat balance. */
  let dcKlimaKW = 0
  /** Melted share of the phase change material. */
  let melted = c.pcm && cabinC > c.pcm.meltC ? 1 : 0
  let minSoc = soc
  let maxCabinC = cabinC
  let klimaOn = false
  let fansOn = exchanger > 0
  const samples: Sample[] = []
  const events: SimEvent[] = []
  const note = (min: number, kind: SimEvent['kind'], text: string) => events.push({ min, kind, text })

  for (let i = 0; i <= steps; i++) {
    const min = (i * sc.stepS) / 60
    const hour = (sc.startHour + min / 60) % 24
    const hourOfRun = min / 60
    const outsideC = outsideAt(hour, hourOfRun)
    const inOutage = outages.some((o) => min >= o.startMin && min < o.startMin + o.durationMin)
    const gridOn = site.gridConnected && !inOutage

    // Grid and ATS timers.
    if (site.gridConnected) {
      if (!gridOn) {
        if (gridLostS === 0) note(min, 'grid', 'Şebeke kesildi. Akü yükü kesintisiz devraldı.')
        gridLostS += sc.stepS
        gridBackS = 0
      } else if (gridLostS > 0) {
        if (gridBackS === 0) note(min, 'grid', 'Şebeke geri geldi. ATS kararlılığı izliyor.')
        gridBackS += sc.stepS
      }
    }

    // Generator state machine.
    if (gridOn) resting = false
    const tooWarm = c.type !== 'esanjor' && cabinC >= GEN_RECALL_C
    const wantGen = site.generator.installed && (site.gridConnected
      ? !gridOn && gridLostS >= sc.atsStartDelayS && (!resting || soc <= sc.genStartSoc || tooWarm)
      : gen === 'running' || gen === 'starting' ? soc < sc.genStopSoc : soc <= sc.genStartSoc)
    if (gen === 'off' && wantGen) {
      gen = 'starting'; genTimerS = 0; genStarts++
      const why = !resting ? 'ATS jeneratörü çalıştırdı.' : soc <= sc.genStartSoc
        ? `Akü %${Math.round(soc * 100)}: jeneratör yeniden çalıştırıldı.` : `Kabin ${Math.round(cabinC)} °C: jeneratör klima için yeniden çalıştırıldı.`
      resting = false
      note(min, 'ats', site.gridConnected ? why : `Akü %${Math.round(soc * 100)}: jeneratör çalıştırıldı.`)
    } else if (gen === 'starting') {
      genTimerS += sc.stepS
      if (genTimerS >= GENERATOR.startS) {
        if (sc.generatorFails) { gen = 'failed'; note(min, 'gen', 'Jeneratör çalışmadı! Saha aküyle kaldı.') }
        else { gen = 'running'; note(min, 'gen', 'Jeneratör yükü aldı; redresör aküyü de şarj ediyor.') }
      }
    } else if (gen === 'running') {
      const back = site.gridConnected && gridOn && gridBackS >= sc.retransferMin * 60
      const full = !site.gridConnected && soc >= sc.genStopSoc
      const loadNowKW = site.dcLoadKW * (shed ? 1 - site.sheddableShare : 1) + (fansOn ? c.fanKW : 0) + dcKlimaKW
      const cool = c.type === 'esanjor' || cabinC <= c.setpointC + GEN_REST_ABOVE_SETPOINT_K
      const rest = sc.genControl === 'sun' && site.gridConnected && !gridOn && cool && soc >= sc.genStopSoc
        && site.pvKWp * pvPerKWpAt(hour, hourOfRun) >= loadNowKW
      if (rest) {
        resting = true; gen = 'cooldown'; genTimerS = 0
        note(min, 'ats', `Güneş yükü taşıyor, akü %${Math.round(soc * 100)}: jeneratör dinlenmeye alındı.`)
      } else if (back || full) {
        gen = 'cooldown'; genTimerS = 0
        note(min, 'ats', back ? 'Yük şebekeye aktarıldı. Jeneratör soğumaya geçti.' : `Akü %${Math.round(soc * 100)}: jeneratör durduruluyor, soğumaya geçti.`)
      }
    } else if (gen === 'cooldown') {
      genTimerS += sc.stepS
      if (genTimerS >= sc.cooldownMin * 60) { gen = 'off'; note(min, 'gen', 'Jeneratör soğudu ve durdu.') }
    }
    if (site.gridConnected && gridOn && gridBackS >= sc.retransferMin * 60) { gridLostS = 0; gridBackS = 0 }

    const genSupplies = gen === 'running'
    const acOn = (site.gridConnected && gridOn && (gridLostS === 0 || gen !== 'running')) || genSupplies
    source = !siteUp ? 'none' : genSupplies ? 'gen' : site.gridConnected && gridOn ? 'grid' : 'battery'

    // DC side: load, sun, battery.
    const fansKW = fansOn && siteUp ? c.fanKW : 0
    const loadKW = siteUp ? site.dcLoadKW * (shed ? 1 - site.sheddableShare : 1) + fansKW + dcKlimaKW : 0
    if (!acOn && siteUp) coolingDcKWh += (fansKW + dcKlimaKW) * stepH
    const pvKW = site.pvKWp * pvPerKWpAt(hour, hourOfRun)
    let batteryKW = 0
    let rectDcKW = 0
    if (acOn) {
      let room = (site.rectifier.modules - 1) * RECTIFIER.moduleKW - Math.max(0, loadKW - pvKW)
      if (genSupplies) {
        const klimaKWnow = klimaOn ? Math.min(c.klimaKW, 4) / c.cop : 0
        const genRoomKW = r.generatorKW - klimaKWnow
        room = Math.min(room, genRoomKW * rectifierEfficiency(0.5) - Math.max(0, loadKW - pvKW))
      }
      const taper = soc > 0.9 ? Math.max(0, (1 - soc) / 0.1) : 1
      const cold = m.minChargeC !== null && cabinC < m.minChargeC
      const chargeKW = cold ? 0 : Math.max(0, Math.min(chargeLimitKW * taper, room + pvKW))
      batteryKW = soc >= 0.999 ? 0 : chargeKW
      rectDcKW = Math.max(0, loadKW + batteryKW - pvKW)
    } else {
      batteryKW = pvKW - loadKW
      if (batteryKW > 0) {
        // Sun beyond the load charges the battery as far as it takes it; the rest is lost.
        const taper = soc > 0.9 ? Math.max(0, (1 - soc) / 0.1) : 1
        const cold = m.minChargeC !== null && cabinC < m.minChargeC
        batteryKW = soc >= 0.999 || cold ? 0 : Math.min(batteryKW, chargeLimitKW * taper)
      }
    }
    if (batteryKW >= 0) soc += (batteryKW * stepH * oneWay) / capacityKWh
    else { soc += (batteryKW * stepH) / oneWay / capacityKWh; dischargeKWh += -batteryKW * stepH }
    soc = Math.min(1, soc)
    pvKWh += Math.min(pvKW, loadKW + Math.max(0, batteryKW)) * stepH

    // Low voltage disconnect: shed the non-critical load first, then the whole site.
    if (!shed && siteUp && !acOn) {
      const why = soc <= shedSoc ? 'LVD-1: kritik olmayan yükler ayrıldı.'
        : sc.shedOn === 'outage' ? 'Saha aküde: kritik olmayan yükler hemen ayrıldı.'
        : sc.shedOn === 'heat' && cabinC > EQUIPMENT_AIR_C.normalHigh ? `Kabin ${EQUIPMENT_AIR_C.normalHigh} °C'yi geçti: ısıyı azaltmak için kritik olmayan yükler ayrıldı.`
        : null
      if (why) { shed = true; shedMin ??= min; note(min, 'battery', why) }
    }
    if (siteUp && soc <= socMin && !acOn) {
      siteUp = false; siteDownMin ??= min; soc = socMin
      note(min, 'site', 'LVD-2: akü sınıra indi, saha servis dışı kaldı.')
    }
    if (acOn && !siteUp) { siteUp = true; note(min, 'site', 'Güç geri geldi, saha yeniden açıldı.') }
    if (!acOn && !siteUp && soc >= shedSoc + RECONNECT_SHARE * m.usableDoD) {
      siteUp = true
      note(min, 'site', 'Akü güneşle toparlandı: LVD yükü geri bağladı, saha yeniden açıldı.')
    }
    const recovered = acOn ? soc > shedSoc + 0.05 : sc.shedOn === 'lvd' && siteUp && soc >= shedSoc + RECONNECT_SHARE * m.usableDoD
    if (shed && recovered) { shed = false; note(min, 'battery', 'Kritik olmayan yükler geri bağlandı.') }

    // Cabin heat balance.
    const effNow = rectifierEfficiency(rectDcKW / installedKW)
    const rectLossKW = acOn ? inputKW(rectDcKW, effNow) - rectDcKW : 0
    const solarW = site.solarGainW * sunAt(hour, hourOfRun)
    const heatW = (siteUp ? site.dcLoadKW * (shed ? 1 - site.sheddableShare : 1) * site.cabinHeatShare * 1000 : 0) + rectLossKW * 1000 + solarW
    const precool = sc.precool
    const precooling = gridOn && precool !== undefined && outages.some((o) => min < o.startMin && min >= o.startMin - precool.leadMin)
    const setpointC = precooling ? precool.setpointC : c.setpointC
    // The material takes heat while it has solid left and gives it back while it has liquid left.
    let pcmW = 0
    if (c.pcm) {
      const latentJ = c.pcm.kg * c.pcm.latentKJPerKg * 1000
      const wantedW = c.pcm.wPerK * (cabinC - c.pcm.meltC)
      pcmW = Math.min((latentJ * (1 - melted)) / sc.stepS, Math.max((-latentJ * melted) / sc.stepS, wantedW))
      melted += (pcmW * sc.stepS) / latentJ
    }
    const canKlima = c.type !== 'esanjor' && c.klimaKW > 0 && acOn
    const freeFitsC = outsideC + heatW / (exchanger + envelope)
    const wantKlima = canKlima && cabinC > setpointC - 0.5 && (c.type === 'klima' || freeFitsC > setpointC)
    if (wantKlima !== klimaOn && c.type !== 'esanjor') {
      if (!wantKlima && klimaOn && !acOn) note(min, 'cooling', 'Klima durdu: AC yok. Kabin ısınmaya başladı.')
      klimaOn = wantKlima
    }
    const dc = c.dcKlima
    const dcOn = dc !== undefined && !acOn && siteUp && cabinC > dc.setpointC - 0.5
    if (dcOn && dcKlimaKW === 0) note(min, 'cooling', `Kabin ${Math.round(cabinC)} °C: 48 V klima aküden çalışmaya başladı.`)
    // Beside a 48 V compressor the fans stop once the outside air is the warmer one.
    const fansHelp = !dc || cabinC > outsideC
    const exchangerOn = exchanger > 0 && siteUp && fansHelp && !(klimaOn && c.type === 'hibrit') && cabinC > EXCHANGER_STOP_C
    fansOn = exchangerOn
    const passiveW = envelope * (cabinC - outsideC) + pcmW
    const exchangerW = exchangerOn ? exchanger * Math.max(0, cabinC - outsideC) : 0
    let removedW = passiveW + exchangerW
    // A compressor meets the heat that is left and pulls the cabin to its setpoint, as far as its capacity goes.
    const compressorW = (kW: number, leftW: number, setC: number) => Math.min(kW * 1000, Math.max(0, leftW) + THERMOSTAT_W_PER_K * (cabinC - setC + 0.5))
    // The main unit's electricity follows the heat it moves, so a cold wall makes it cheaper.
    const klimaW = klimaOn ? Math.max(0, compressorW(c.klimaKW, heatW - passiveW, setpointC)) : 0
    removedW += klimaW
    const dcW = dc && dcOn ? compressorW(dc.kW, heatW - removedW, dc.setpointC) : 0
    dcKlimaKW = dc ? dcW / dc.cop / 1000 : 0
    removedW += dcW
    cabinC += ((heatW - removedW) * sc.stepS) / heatCapacity
    if (overheatMin === null && siteUp && cabinC > EQUIPMENT_AIR_C.exceptionalHigh) {
      overheatMin = min
      note(min, 'cooling', `Kabin ${EQUIPMENT_AIR_C.exceptionalHigh} °C'yi aştı: cihazların istisnai sınırı (ETSI sınıf 3.1).`)
    }

    // Grid energy: the rectifier's input and the compressor while the grid carries the site.
    if (acOn && !genSupplies) gridKWh += (inputKW(rectDcKW, effNow) + klimaW / c.cop / 1000) * stepH

    // Generator bookkeeping.
    let genLoadShare = 0
    if (genSupplies) {
      const outKW = inputKW(rectDcKW, effNow) + klimaW / c.cop / 1000
      genLoadShare = generatorLoadShare(outKW, site.generator.kva)
      genRunH += stepH; genLoadSum += genLoadShare * stepH; if (genLoadShare < GENERATOR.minLoadShare) genLowLoadH += stepH; fuelL += fuelLph(r.generatorKW, outKW) * stepH
    } else if (gen === 'cooldown') {
      genRunH += stepH; fuelL += fuelLph(r.generatorKW, 0) * stepH
    }

    minSoc = Math.min(minSoc, soc)
    maxCabinC = Math.max(maxCabinC, cabinC)
    const frac = Math.max(0, (soc - socMin) / (1 - socMin))
    const restV = m.cellV * m.cellsPerString + REST_ABOVE_NOMINAL_V
    const busV = acOn ? m.floatV : siteUp ? m.lvdV + (restV - m.lvdV) * Math.sqrt(frac) : 0
    if (i % Math.max(1, Math.round(300 / sc.stepS)) === 0) {
      const cooler = klimaOn ? 'klima' : dcOn ? 'dcklima' : exchangerOn ? 'esanjor' : 'yok'
      samples.push({ min, gridOn, soc, source, gen, genLoadShare, cabinC, outsideC, siteUp, shed, loadKW, pvKW, busV, batteryKW, cooler })
    }
  }

  return {
    samples, events, overheatMin, siteDownMin, shedMin, genRunH, genStarts, fuelL, genLowLoadH,
    genMeanLoadShare: genRunH > 0 ? genLoadSum / genRunH : 0,
    minSoc, maxCabinC, equivalentCycles: dischargeKWh / (capacityKWh * m.usableDoD), pvKWh, gridKWh, coolingDcKWh,
  }
}

/** The state of the run at a minute: the nearest sample at or before it, for playing a result back. */
export function sampleAt(result: SimResult, minute: number): Sample {
  let pick = result.samples[0]
  for (const s of result.samples) {
    if (s.min > minute) break
    pick = s
  }
  return pick
}
