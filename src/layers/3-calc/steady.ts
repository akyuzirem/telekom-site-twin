import { GENERATOR, RECTIFIER, ratings, rectifierEfficiency, type Site } from '../1-equipment'
import { apparentKVA, autonomyH, calendarLifeY, coolerKW, cycleLifeY, deltaT, generatorLoadShare, inputKW } from './basics'

// Layer 3 · The site at one moment: given the outside temperature, where the power goes, how warm the cabin runs,
// how long the battery would last and what a generator would see. The outage simulation (sim.ts) moves the same
// arithmetic through time.

/** Envelope conductance of a closed cabin, W/K: heat that leaves through the walls with no fan running. */
export const ENVELOPE_W_PER_K = 20
/** The envelope conductance of a site's cabin: its own figure if it has one, else the representative one. */
export const envelopeWPerK = (site: Site) => site.cabin?.envelopeWPerK ?? ENVELOPE_W_PER_K

export type CoolingState = { mode: 'esanjor' | 'klima' | 'yetersiz'; cabinC: number; coolingKW: number }

/** How the cooling runs for a heat load and outside temperature, with AC power on hand or not. */
export function cooling(site: Site, heatW: number, outsideC: number, acAvailable = true): CoolingState {
  const c = site.cooling
  const envelope = envelopeWPerK(site)
  const exchanger = c.type !== 'klima' ? c.exchangerWPerK : 0
  const freeC = outsideC + deltaT(heatW, exchanger + envelope)
  const canKlima = c.type !== 'esanjor' && acAvailable && c.klimaKW > 0
  if (!canKlima || (c.type === 'hibrit' && freeC <= c.setpointC)) {
    return { mode: exchanger > 0 ? 'esanjor' : 'yetersiz', cabinC: freeC, coolingKW: exchanger > 0 ? c.fanKW : 0 }
  }
  // Cool enough without the compressor (a winter day with a cooler alone): the cabin floats below the setpoint.
  if (freeC <= c.setpointC) return { mode: 'klima', cabinC: freeC, coolingKW: 0 }
  const capW = c.klimaKW * 1000
  const neededW = Math.max(0, heatW - envelope * (c.setpointC - outsideC))
  if (neededW <= capW) return { mode: 'klima', cabinC: c.setpointC, coolingKW: coolerKW(neededW / 1000, c.cop) }
  // The cooler is too small: it runs flat out and the cabin settles above the setpoint.
  return { mode: 'yetersiz', cabinC: outsideC + deltaT(heatW - capW, envelope), coolingKW: coolerKW(capW / 1000, c.cop) }
}

export type Warning = { level: 'bilgi' | 'uyari' | 'kritik'; text: string; concept?: string }

export type Snapshot = {
  rectifierKW: number; rectifierLoadShare: number; rectifierEfficiency: number; rectifierAcKW: number; rectifierLossKW: number
  heatKW: number; cooling: CoolingState; siteAcKW: number
  nameplateKWh: number; usableKWh: number; paperAutonomyH: number; autonomyH: number
  maxChargeKW: number; generatorKW: number; generatorKVAneeded: number; generatorLoadShareCharging: number; generatorLoadShareSteady: number
  batteryLifeY: number; calendarLifeY: number; cycleLifeY: number
  warnings: Warning[]
}

/** The site at an outside temperature, with a number of deep battery cycles a year for the life estimate. */
export function snapshot(site: Site, outsideC: number, cyclesPerYear = 4): Snapshot {
  const r = ratings(site)
  const installedKW = site.rectifier.modules * RECTIFIER.moduleKW
  const loadShare = site.dcLoadKW / installedKW
  const eff = rectifierEfficiency(loadShare)
  const rectifierAcKW = inputKW(site.dcLoadKW, eff)
  const rectifierLossKW = rectifierAcKW - site.dcLoadKW
  const heatKW = site.dcLoadKW * site.cabinHeatShare + rectifierLossKW + site.solarGainW / 1000
  const cool = cooling(site, heatKW * 1000, outsideC)
  const siteAcKW = rectifierAcKW + cool.coolingKW

  const usableKWh = r.nameplateKWh * site.battery.soh * r.model.usableDoD
  const paperAutonomyH = autonomyH(r.nameplateKWh * r.model.usableDoD, site.dcLoadKW)
  const realAutonomyH = autonomyH(usableKWh, site.dcLoadKW)

  // After an outage the rectifier also refills the battery, as fast as the chemistry and the spare modules allow.
  const chargeLimitKW = (r.model.maxChargeC * r.ah * r.model.floatV) / 1000
  const maxChargeKW = Math.max(0, Math.min(chargeLimitKW, r.rectifierKW - site.dcLoadKW))
  const withChargeKW = inputKW(site.dcLoadKW + maxChargeKW, eff) + cool.coolingKW
  const generatorKVAneeded = apparentKVA(withChargeKW, 0.9)
  const generatorLoadShareCharging = site.generator.installed ? generatorLoadShare(withChargeKW, site.generator.kva) : 0
  const generatorLoadShareSteady = site.generator.installed ? generatorLoadShare(siteAcKW, site.generator.kva) : 0

  const cal = calendarLifeY(r.model.designLifeY, cool.cabinC, r.model.halvingC)
  const cyc = cycleLifeY(r.model.cycleLife, cyclesPerYear)
  const lifeY = Math.min(cal, cyc)

  const warnings: Warning[] = []
  if (cool.cabinC > r.model.maxOperatingC) {
    warnings.push({ level: 'kritik', text: `Kabin ${cool.cabinC.toFixed(0)}°C: ${r.model.name} için çalışma sınırının üstünde.`, concept: 'sicaklik-omur' })
  } else if (site.battery.chemistry === 'vrla' && cool.cabinC > 30) {
    warnings.push({ level: 'uyari', text: `Kabin ${cool.cabinC.toFixed(0)}°C: VRLA takvim ömrü ${cal.toFixed(1)} yıla iniyor.`, concept: 'sicaklik-omur' })
  }
  if (cool.mode === 'yetersiz') warnings.push({ level: 'uyari', text: 'Soğutma ısı yükünü karşılamıyor; kabin ayar noktasının üstünde.', concept: 'isil-ohm' })
  if (site.battery.chemistry === 'lfp' && outsideC < 0) warnings.push({ level: 'uyari', text: 'Dışarısı 0°C altında: LFP ısıtılmadan şarj edilemez.', concept: 'vrla-lfp' })
  if (r.rectifierKW < site.dcLoadKW) warnings.push({ level: 'kritik', text: 'Redresör (N+1) yükü taşımıyor: bir modül daha gerekli.', concept: 'redresor' })
  else if (maxChargeKW < 0.05 * r.nameplateKWh) warnings.push({ level: 'uyari', text: 'Redresörde şarj için yedek güç az: kesinti sonrası akü yavaş dolar.', concept: 'redresor' })
  if (site.generator.installed) {
    if (!site.gridConnected) {
      warnings.push({ level: 'bilgi', text: `Şebekesiz saha: jeneratör aküyü şarj ederken %${(generatorLoadShareCharging * 100).toFixed(0)} yükte çalışır, sonra durur.`, concept: 'hibrit-dongu' })
    } else if (generatorLoadShareSteady < GENERATOR.minLoadShare) {
      warnings.push({ level: 'uyari', text: `Jeneratör normal yükte %${(generatorLoadShareSteady * 100).toFixed(0)} yükte kalır: uzun süre çalışırsa wet stacking.`, concept: 'jenerator-yuk' })
    }
    if (generatorLoadShareCharging > 1) warnings.push({ level: 'kritik', text: 'Jeneratör şarj anındaki yükü taşımıyor: daha büyük set gerekli.', concept: 'jenerator-yuk' })
  }
  if (cyc < cal && cyc < 6) {
    warnings.push({ level: 'uyari', text: `Derin çevrim sayısı ömrü ${cyc.toFixed(1)} yıla indiriyor (${r.model.name}).`, concept: 'dod-soc' })
  }
  if (realAutonomyH < 1) warnings.push({ level: 'uyari', text: `Otonomi ${(realAutonomyH * 60).toFixed(0)} dakika: kesintide saha hızla düşer.`, concept: 'otonomi' })
  if (site.battery.soh < 0.75) warnings.push({ level: 'bilgi', text: `Akü sağlığı %${(site.battery.soh * 100).toFixed(0)}: kâğıttaki otonominin ancak bu kadarı var.`, concept: 'otonomi' })

  return {
    rectifierKW: r.rectifierKW, rectifierLoadShare: loadShare, rectifierEfficiency: eff, rectifierAcKW, rectifierLossKW,
    heatKW, cooling: cool, siteAcKW, nameplateKWh: r.nameplateKWh, usableKWh, paperAutonomyH, autonomyH: realAutonomyH,
    maxChargeKW, generatorKW: r.generatorKW, generatorKVAneeded, generatorLoadShareCharging, generatorLoadShareSteady,
    batteryLifeY: lifeY, calendarLifeY: cal, cycleLifeY: cyc, warnings,
  }
}
