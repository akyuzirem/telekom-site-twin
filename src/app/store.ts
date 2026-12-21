import { computed, reactive, ref, watch } from 'vue'
import { cloneSite, ratings, type Site, type TemplateId, templateById } from '../layers/1-equipment'
import { type ClimateId, climateById, type GridId, gridById, hourlyC, monthlyMeanC } from '../layers/2-site'
import { snapshot } from '../layers/3-calc'
import { load, save } from './storage'

// The app's shared state: the chosen site and the conditions around it. Every page reads from here, so a change made
// in the simulation shows up in the explore page and in the outage run.
export type Page = 'kesif' | 'simulasyon' | 'kesinti' | 'hibrit' | 'kavramlar'
type Saved = { templateId: TemplateId; site: Site; climateId: ClimateId; gridId: GridId; month: number; hour: number }

const DEFAULT_GRID: Record<TemplateId, GridId> = { sehir: 'saglam', kirsal: 'zayif', sebekesiz: 'zayif' }
const fresh = (id: TemplateId): Saved => ({ templateId: id, site: cloneSite(templateById(id).site), climateId: 'sicak', gridId: DEFAULT_GRID[id], month: 7, hour: 15 })

export const store = reactive<Saved>(load(fresh('kirsal')))
watch(store, (value) => save(value), { deep: true })

export const page = ref<Page>('kesif')
export const focusConcept = ref<string | null>(null)
export function openConcept(id: string) {
  focusConcept.value = id
  page.value = 'kavramlar'
}

export function applyTemplate(id: TemplateId) {
  const next = fresh(id)
  store.templateId = id
  store.site = next.site
  store.gridId = next.gridId
}

export const climate = computed(() => climateById(store.climateId))
export const grid = computed(() => gridById(store.gridId))
/** Outside temperature at a clock hour in the chosen month and climate. */
export const outsideAt = (hour: number) => hourlyC(monthlyMeanC(climate.value, store.month), climate.value.dailySwingC, hour)
export const outsideC = computed(() => outsideAt(store.hour))
/** Equivalent deep cycles a year (rough). With a working generator an outage costs the battery only the minutes until
 * the set takes the load; without one, the outage drains it by its length against the autonomy. An off-grid site
 * cycles its battery two to three times a day. */
export const cyclesPerYear = computed(() => {
  const site = store.site
  if (!site.gridConnected) return 900
  const r = ratings(site)
  const autonomyH = (r.nameplateKWh * r.model.usableDoD * site.battery.soh) / site.dcLoadKW
  const depth = site.generator.installed ? 0.05 : Math.min(1, grid.value.meanOutageH / autonomyH)
  return grid.value.outagesPerYear * depth
})
export const snap = computed(() => snapshot(store.site, outsideC.value, cyclesPerYear.value))
