import { BATTERIES, type Chemistry, type CoolingType, RECTIFIER } from './catalog'

// A telecom site's power system as the twin sees it: what is installed and how it is set. Conditions that change from
// hour to hour (outside temperature, the grid being there) are not part of the site; they come with a scenario.

export type Site = {
  /** DC load of the telecom equipment, kW. */
  dcLoadKW: number
  /** Share of the DC load whose heat stays in the cabin (BBU, transmission); the rest is radios on the tower. */
  cabinHeatShare: number
  /** Share of the load shed by the first low voltage disconnect (non-critical equipment). */
  sheddableShare: number
  battery: { chemistry: Chemistry; ahPerString: number; strings: number; soh: number }
  rectifier: { modules: number }
  generator: { installed: boolean; kva: number }
  cooling: { type: CoolingType; klimaKW: number; cop: number; exchangerWPerK: number; fanKW: number; setpointC: number
    /** A 48 V inverter air conditioner on the DC bus: it takes over when the site has no AC and modulates to hold the
     * cabin at its own, higher setpoint. */
    dcKlima?: { kW: number; cop: number; setpointC: number }
    /** Phase change material in the cabin: it melts at `meltC` as the cabin warms and freezes again once it is cooler.
     * `wPerK` is the heat path between it and the cabin air. */
    pcm?: { kg: number; meltC: number; latentKJPerKg: number; wPerK: number }
  }
  /** Heat the sun puts into the cabin at midday, W. */
  solarGainW: number
  /** Photovoltaic array on the site, kWp (0 = none). */
  pvKWp: number
  /** Connected to the grid; an off-grid site lives on battery, generator and sun. */
  gridConnected: boolean
  /** Thermal figures of the cabin when they differ from the twin's representative cabin (for studies of how much
   * the results depend on them): heat capacity, J/K, and envelope conductance, W/K. */
  cabin?: { heatCapacityJK?: number; envelopeWPerK?: number }
}

export type TemplateId = 'sehir' | 'kirsal' | 'sebekesiz'
export type SiteTemplate = { id: TemplateId; name: string; summary: string; site: Site }

export const TEMPLATES: SiteTemplate[] = [
  {
    id: 'sehir',
    name: 'Şehir makro sahası',
    summary: 'Sağlam şebeke, 4G + 5G, klimalı kabin, VRLA akü. Yükü yüksek ama kesinti az.',
    site: {
      dcLoadKW: 6, cabinHeatShare: 0.35, sheddableShare: 0.3,
      battery: { chemistry: 'vrla', ahPerString: 200, strings: 3, soh: 0.9 },
      rectifier: { modules: 4 },
      generator: { installed: false, kva: 15 },
      cooling: { type: 'hibrit', klimaKW: 3.5, cop: 3.2, exchangerWPerK: 120, fanKW: 0.15, setpointC: 27 },
      solarGainW: 250, pvKWp: 0, gridConnected: true,
    },
  },
  {
    id: 'kirsal',
    name: 'Kırsal saha',
    summary: 'Zayıf şebeke, sık ve uzun kesinti, jeneratörlü. Yaz sıcağında kabin ısınıyor.',
    site: {
      dcLoadKW: 3, cabinHeatShare: 0.45, sheddableShare: 0.3,
      battery: { chemistry: 'vrla', ahPerString: 200, strings: 2, soh: 0.8 },
      rectifier: { modules: 3 },
      generator: { installed: true, kva: 15 },
      cooling: { type: 'klima', klimaKW: 2.5, cop: 3, exchangerWPerK: 80, fanKW: 0.15, setpointC: 25 },
      solarGainW: 300, pvKWp: 0, gridConnected: true,
    },
  },
  {
    id: 'sebekesiz',
    name: 'Şebekesiz hibrit saha',
    summary: 'Şebeke yok. LFP akü, jeneratör döngüsü ve güneş paneliyle yaşıyor.',
    site: {
      dcLoadKW: 2, cabinHeatShare: 0.45, sheddableShare: 0.2,
      battery: { chemistry: 'lfp', ahPerString: 200, strings: 2, soh: 1 },
      rectifier: { modules: 3 },
      generator: { installed: true, kva: 10 },
      cooling: { type: 'esanjor', klimaKW: 0, cop: 3, exchangerWPerK: 120, fanKW: 0.15, setpointC: 35 },
      solarGainW: 300, pvKWp: 3, gridConnected: false,
    },
  },
]

export const templateById = (id: TemplateId) => TEMPLATES.find((tpl) => tpl.id === id) ?? TEMPLATES[0]
export const cloneSite = (site: Site): Site => JSON.parse(JSON.stringify(site))

/** Nameplate figures that follow from the site as installed. */
export function ratings(site: Site) {
  const model = BATTERIES[site.battery.chemistry]
  const nominalV = model.cellV * model.cellsPerString
  const ah = site.battery.ahPerString * site.battery.strings
  const nameplateKWh = (nominalV * ah) / 1000
  // N+1: one module is the spare, so the usable capacity is one module less than installed.
  const rectifierKW = Math.max(0, site.rectifier.modules - 1) * RECTIFIER.moduleKW
  const generatorKW = site.generator.installed ? site.generator.kva * 0.8 : 0
  return { model, nominalV, ah, nameplateKWh, rectifierKW, generatorKW }
}

/** The parts of a site the scene draws and the knowledge layer explains. */
export type PartId = 'sebeke' | 'ges' | 'ats' | 'jenerator' | 'redresor' | 'klima' | 'aku' | 'kabin' | 'kule'
