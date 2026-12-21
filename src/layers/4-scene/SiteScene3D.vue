<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { number } from '../../format'
import { t } from '../../i18n'
import type { PartId, Site } from '../1-equipment'
import { FLOW_COLORS, pvUsedKW } from './flows'
import { type LabelSpot, Site3D, type ViewId } from './site3d'
import type { SceneInput } from './state'
import { clearness, sunDirection } from './sun'

// Layer 4 · The site in 3D, with a label on each part. Labels are buttons, so every part can also be reached and
// selected from the keyboard.
const props = defineProps<{
  site: Site; state: SceneInput; selected?: PartId | null
  /** When and where the sky is: day of the year, clock hour, light on the array (share of 1000 W/m²), place. */
  day: number; hour: number; sun: number; lat: number; lon: number
}>()
const emit = defineEmits<{ select: [part: PartId | null]; unavailable: [] }>()

const VIEWS: { id: ViewId; name: string }[] = [
  { id: 'genel', name: 'Bütün saha' }, { id: 'kabin', name: 'Kabinin içi' }, { id: 'ges', name: 'Paneller' }, { id: 'jenerator', name: 'Jeneratör' },
]
const views = computed(() => VIEWS.filter((v) => (v.id !== 'ges' || props.site.pvKWp > 0) && (v.id !== 'jenerator' || props.site.generator.installed)))
const view = ref<ViewId>('genel')
/** Parts too small to label from afar carry their label only in the view that shows them. */
const LABELS: Record<ViewId, PartId[]> = {
  genel: ['ges', 'aku', 'kabin', 'kule', 'jenerator', 'sebeke'], kabin: ['aku', 'redresor', 'ats', 'klima', 'kabin'], ges: ['ges'], jenerator: ['jenerator'],
}

type Label = { name: string; text: string; tone: string }
const labels = computed<Partial<Record<PartId, Label>>>(() => {
  const s = props.state
  const kw = (value: number) => number(Math.abs(value), 1)
  const used = pvUsedKW(s)
  const list: Partial<Record<PartId, Label>> = {
    aku: {
      name: t('Akü'), tone: s.soc < 0.2 ? 'bad' : s.soc < 0.35 ? 'warn' : '',
      text: `%${number(s.soc * 100, 0)}${s.batteryKW > 0.05 ? ` · ${t('{kw} kW doluyor', { kw: kw(s.batteryKW) })}` : s.batteryKW < -0.05 ? ` · ${t('{kw} kW veriyor', { kw: kw(s.batteryKW) })}` : ''}`,
    },
    kabin: { name: t('Kabin'), tone: s.cabinC > 40 ? 'bad' : s.cabinC > 32 || s.cabinC < 0 ? 'warn' : '', text: `${number(s.cabinC, 0)}°C` },
    kule: { name: t('Kule'), tone: !s.siteUp ? 'bad' : s.shed ? 'warn' : '', text: !s.siteUp ? t('servis dışı') : s.shed ? t('kısmi yük') : t('yayında') },
    redresor: { name: t('Redresör'), tone: '', text: s.source === 'grid' || s.source === 'gen' ? `${number(s.busV, 1)} V` : t('beklemede') },
    ats: { name: t('ATS'), tone: '', text: s.source === 'gen' ? t('jeneratörde') : s.source === 'grid' ? t('şebekede') : t('bekliyor') },
    klima: { name: t('Soğutma'), tone: '', text: { klima: t('klima'), dcklima: t('48 V klima'), esanjor: t('eşanjör fanları'), yok: t('kapalı') }[s.cooler] },
  }
  if (props.site.pvKWp > 0) {
    const lost = s.pvKW - used > 0.1
    list.ges = { name: t('Güneş'), tone: '', text: `${kw(used)} kW${lost ? ` · ${t('{kw} kW boşta', { kw: kw(s.pvKW - used) })}` : ''}` }
  }
  if (props.site.generator.installed) {
    list.jenerator = {
      name: t('Jeneratör'), tone: s.gen === 'failed' ? 'bad' : '',
      text: { off: t('kapalı'), starting: t('çalışıyor…'), running: t('%{p} yük', { p: number(s.genLoadShare * 100, 0) }), cooldown: t('soğuyor'), failed: t('arızalı') }[s.gen],
    }
  }
  if (props.site.gridConnected) list.sebeke = { name: t('Şebeke'), tone: s.gridOn ? '' : 'bad', text: s.gridOn ? t('var') : t('kesik') }
  return list
})
const shown = computed(() => LABELS[view.value].filter((id) => labels.value[id]))

const box = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const tags = new Map<PartId, HTMLElement>()
const keep = (id: PartId) => (el: unknown) => { if (el instanceof HTMLElement) tags.set(id, el); else tags.delete(id) }
/** Labels follow the camera each frame; writing the style directly keeps Vue out of the frame loop. */
function place(spots: LabelSpot[]) {
  const width = box.value?.clientWidth ?? 0
  for (const s of spots) {
    const el = tags.get(s.id)
    if (!el) continue
    // A label near the edge slides inward rather than being cut.
    const half = el.offsetWidth / 2 + 4
    const x = Math.min(width - half, Math.max(half, s.x))
    el.style.visibility = s.visible ? 'visible' : 'hidden'
    el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${s.y.toFixed(1)}px)`
  }
}

const scene = shallowRef<Site3D>()
let sizes: ResizeObserver | undefined
let sight: IntersectionObserver | undefined
let inSight = true
const wake = () => (inSight && !document.hidden ? scene.value?.start() : scene.value?.stop())
const sky = (now = false) => {
  const d = sunDirection(props.day, props.hour, props.lat, props.lon)
  scene.value?.setSky(d, d.y > 0.02 ? clearness(props.sun, d) : 1, now)
}

onMounted(() => {
  if (!canvas.value || !box.value) return
  try {
    scene.value = new Site3D(canvas.value, window.matchMedia('(prefers-reduced-motion: reduce)').matches, place)
  } catch {
    emit('unavailable') // no WebGL here: the page falls back to the flat drawing
    return
  }
  scene.value.setSite(props.site)
  scene.value.setState(props.state)
  sky(true)
  sizes = new ResizeObserver(() => { if (box.value) scene.value?.resize(box.value.clientWidth, box.value.clientHeight) })
  sizes.observe(box.value)
  sight = new IntersectionObserver((entries) => { inSight = entries.at(-1)?.isIntersecting ?? true; wake() })
  sight.observe(box.value)
  document.addEventListener('visibilitychange', wake)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  sight?.disconnect()
  document.removeEventListener('visibilitychange', wake)
  scene.value?.dispose()
})

// Rebuild only when what stands on the site changes, not on every slider of the model.
const built = computed(() => {
  const s = props.site
  return JSON.stringify([s.pvKWp, s.battery.chemistry, s.battery.strings, s.rectifier.modules, s.generator.installed, s.cooling.type, s.gridConnected])
})
watch(built, () => {
  scene.value?.setSite(props.site)
  if (!views.value.some((v) => v.id === view.value)) go('genel')
})
watch(() => props.state, (state) => scene.value?.setState(state))
watch(() => [props.day, props.hour, props.sun, props.lat, props.lon], () => sky())
watch(() => props.selected, (part) => scene.value?.select(part ?? null))

function go(id: ViewId) {
  view.value = id
  scene.value?.look(id)
}
// A tap selects; a drag turns the camera.
const TAP_PX = 6
let down = { x: 0, y: 0 }
const press = (e: PointerEvent) => { down = { x: e.offsetX, y: e.offsetY } }
function lift(e: PointerEvent) {
  if (Math.hypot(e.offsetX - down.x, e.offsetY - down.y) > TAP_PX) return
  emit('select', scene.value?.pick(e.offsetX, e.offsetY) ?? null)
}
const LEGEND = [['grid', 'Şebeke'], ['gen', 'Jeneratör'], ['battery', 'Akü'], ['pv', 'Güneş']] as const
</script>

<template>
  <div>
  <div ref="box" class="stage">
    <canvas ref="canvas" role="img" :aria-label="t('Sahanın üç boyutlu görünümü. Sürükleyerek döndür, tekerlek ya da iki parmakla yaklaş.')" @pointerdown="press" @pointerup="lift"/>
    <button v-for="id in shown" :key="id" :ref="keep(id)" type="button" class="tag3d" :data-part="id" :data-tone="labels[id]?.tone" :aria-pressed="selected === id" @click="emit('select', id)">
      <span>{{ labels[id]?.name }}</span> {{ labels[id]?.text }}
    </button>
    <div class="views">
      <button v-for="v in views" :key="v.id" type="button" :aria-pressed="view === v.id" @click="go(v.id)">{{ t(v.name) }}</button>
    </div>
    <slot/>
  </div>
  <ul class="key">
    <li>{{ t('Kablonun rengi, onu besleyen kaynak:') }}</li>
    <li v-for="[id, name] in LEGEND" :key="id"><i :style="{ background: FLOW_COLORS[id] }"/>{{ t(name) }}</li>
  </ul>
  </div>
</template>

<style scoped>
.stage { position: relative; height: clamp(360px, 62vh, 620px); overflow: hidden; border-radius: var(--radius); background: #b9cfde; }
canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }
canvas:active { cursor: grabbing; }
.tag3d { position: absolute; left: 0; top: 0; visibility: hidden; padding: 4px 9px; border: 1px solid #ffffff26; border-radius: 6px; background: #10202fd9; color: #fff; font-size: var(--text-sm); font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer; }
.tag3d span { margin-right: 3px; color: #b4c6d6; font-weight: 500; }
.tag3d[data-tone=warn] { border-color: var(--amber); color: #ffd08a; }
.tag3d[data-tone=bad] { border-color: #ff7b6b; background: #7c1d15e6; }
.tag3d[data-tone=bad] span { color: #ffd2cb; }
.tag3d[aria-pressed=true] { outline: 2px solid #35d0c2; }
.views { position: absolute; left: 12px; top: 12px; display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 8px; background: #ffffffe8; }
.views button { min-height: 32px; padding: 0 11px; border: 0; border-radius: 6px; background: none; color: var(--dim); font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
.views button[aria-pressed=true] { background: var(--accent); color: #fff; }
.key { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 8px 2px 0; padding: 0; color: var(--dim); font-size: var(--text-xs); list-style: none; }
.key li { display: flex; align-items: center; gap: 5px; }
.key i { width: 14px; height: 4px; border-radius: 2px; }
@media (max-width: 700px) {
  .stage { height: 400px; }
  .tag3d[data-part=kabin] { display: none; }
}
</style>
