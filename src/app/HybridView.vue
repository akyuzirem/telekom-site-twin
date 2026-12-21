<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { duration, number } from '../format'
import { t } from '../i18n'
import Icon from '../Icon.vue'
import { BATTERIES, cloneSite, OUTAGE_COOLING, type PartId, type Site, type TemplateId, templateById } from '../layers/1-equipment'
import { WEEKS, weekById } from '../layers/2-site'
import { type Scenario, type SimResult, sampleAt, simulate } from '../layers/3-calc'
import { SiteScene, SiteScene3D, TimeChart } from '../layers/4-scene'
import { conceptById, partNote } from '../layers/5-knowledge'
import { openConcept } from './store'

// The hybrid site in 3D: sun, battery and generator carrying one telecom site through a week of measured weather. The
// page keeps its own site, so trying a story here leaves the reader's site on the other pages as it was.
type Story = { id: string; name: string; text: string; template: TemplateId; week: string; site: (s: Site) => void; outageH: number; shedOn: Scenario['shedOn'] }
const WEEK_H = 168
const STORIES: Story[] = [
  {
    id: 'yaz', name: 'Şebekesiz, yaz', template: 'sebekesiz', week: 'kahramanmaras-temmuz', outageH: 0, shedOn: 'lvd',
    text: 'Bu sahaya elektrik hattı gelmiyor. Gündüz panel yükü taşır ve aküyü doldurur, gece akü taşır. Akü azalınca jeneratör devreye girer.',
    site: (s) => { s.pvKWp = 6 },
  },
  {
    id: 'kis', name: 'Şebekesiz, kış', template: 'sebekesiz', week: 'erzurum-subat', outageH: 0, shedOn: 'lvd',
    text: 'Aynı saha, Erzurum\'da şubat. Günler kısa, hava soğuk. Jeneratörün ne kadar daha çok çalıştığını yaz haftasıyla karşılaştır.',
    site: (s) => { s.pvKWp = 6 },
  },
  {
    id: 'kesinti', name: 'Şebeke kesildi', template: 'kirsal', week: 'antalya-temmuz', outageH: 12, shedOn: 'lvd',
    text: 'Şebekeli kırsal sahada ikinci günün sabahı elektrik 12 saat kesilir. Önce akü devralır, sonra jeneratör. Öğlen jeneratörün yüküne bak: güneş yükü öyle azaltır ki dizel %30\'un altında, verimsiz çalışır. Sonra jeneratörü dinlendiren kontrolü açıp farkı gör.',
    site: (s) => { s.pvKWp = 6 },
  },
  {
    id: 'deprem', name: 'Deprem haftası', template: 'kirsal', week: 'kahramanmaras-subat', outageH: WEEK_H, shedOn: 'outage',
    text: 'Bir hafta boyunca şebeke yok, jeneratöre de yakıt gelmiyor. Saha akü ve güneşle kalır: gündüz yayına döner, gece düşer.',
    site: (s) => { s.pvKWp = 6; s.generator.installed = false; s.battery = { ...s.battery, chemistry: 'lfp', soh: 0.9 } },
  },
]
const build = (story: Story) => {
  const s = cloneSite(templateById(story.template).site)
  story.site(s)
  return s
}
const story = ref(STORIES[0])
const s = ref<Site>(build(story.value))
const weekId = ref(story.value.week)
const outageH = ref(story.value.outageH)
const stopSoc = ref(0.9)
/** The hybrid control: the generator rests through an outage while the sun carries the load. */
const rest = ref(false)
/** The outage was announced: the air conditioner cools the cabin down first. */
const precool = ref(false)
type Fresh = 'yok' | 'esanjor' | 'disHava'
const fans = computed<Fresh>({
  get: () => (s.value.cooling.type === 'klima' ? 'yok' : s.value.cooling.exchangerWPerK === OUTAGE_COOLING.disHava.exchangerWPerK ? 'disHava' : 'esanjor'),
  set: (v) => { s.value.cooling = { ...s.value.cooling, type: v === 'yok' ? 'klima' : 'hibrit', ...(v === 'yok' ? {} : OUTAGE_COOLING[v]) } },
})
const dcKlima = computed({ get: () => s.value.cooling.dcKlima !== undefined, set: (on) => { s.value.cooling.dcKlima = on ? { ...OUTAGE_COOLING.dcKlima } : undefined } })
const pcm = computed({ get: () => s.value.cooling.pcm !== undefined, set: (on) => { s.value.cooling.pcm = on ? { ...OUTAGE_COOLING.pcm } : undefined } })
/** Battery level that brings a resting generator back: half is kept in case it fails to start. */
const REST_RECALL_SOC = 0.5

/** Playback opens at noon of the first day, with the sun up. */
const OPEN_MIN = 8 * 60
/** The 12-hour outage starts at 06:00 on the second day. */
const OUTAGE_START_MIN = 26 * 60
const minute = ref(OPEN_MIN)
function tell(next: Story) {
  stop()
  story.value = next
  s.value = build(next)
  weekId.value = next.week
  outageH.value = next.outageH
  stopSoc.value = 0.9
  rest.value = false
  precool.value = false
  minute.value = OPEN_MIN
}

const week = computed(() => weekById(weekId.value))
const outage = computed(() => (!s.value.gridConnected || outageH.value === 0 ? null
  : { startMin: outageH.value === WEEK_H ? 0 : OUTAGE_START_MIN, durationMin: outageH.value * 60 }))
const controlled = computed(() => rest.value && s.value.gridConnected && s.value.generator.installed && outage.value !== null)
const run = (site: Site, control = controlled.value) => simulate(site, {
  hours: WEEK_H, startHour: week.value.startHour, outsideByHour: week.value.airC, sunByHour: week.value.sun, pvPerKWpByHour: week.value.pvPerKWp,
  outage: outage.value, genStopSoc: stopSoc.value, startSoc: s.value.gridConnected ? 1 : 0.85, shedOn: story.value.shedOn, stepS: 60,
  ...(precool.value && outageH.value === 12 ? { precool: OUTAGE_COOLING.precool } : {}),
  ...(control ? { genControl: 'sun' as const, genStartSoc: REST_RECALL_SOC } : {}),
})
const result = computed(() => run(JSON.parse(JSON.stringify(s.value))))
const without = computed(() => run({ ...JSON.parse(JSON.stringify(s.value)), pvKWp: 0 }))
const uncontrolled = computed(() => (controlled.value ? run(JSON.parse(JSON.stringify(s.value)), false) : null))
const SAMPLES_PER_H = 12
const upShare = (r: SimResult) => r.samples.filter((x) => x.siteUp).length / r.samples.length
const figures = computed(() => {
  const r = result.value
  const usedKWh = r.pvKWh
  const givenKWh = r.samples.reduce((a, x) => a + x.pvKW, 0) / SAMPLES_PER_H
  // What the rectifier put on the DC bus from the grid or the generator; the rest came from the sun.
  const rectKWh = r.samples.reduce((a, x) => a + (x.source === 'grid' || x.source === 'gen' ? Math.max(0, x.loadKW + Math.max(0, x.batteryKW) - x.pvKW) : 0), 0) / SAMPLES_PER_H
  return {
    up: upShare(r), upWithout: upShare(without.value), fuel: r.fuelL, fuelWithout: without.value.fuelL, genH: r.genRunH, starts: r.genStarts,
    usedKWh, sunShare: usedKWh > 0 ? usedKWh / (usedKWh + rectKWh) : 0, lostKWh: Math.max(0, givenKWh - usedKWh),
  }
})

const sample = computed(() => sampleAt(result.value, minute.value))
const end = computed(() => result.value.samples.at(-1)?.min ?? 0)
const hourOfRun = computed(() => minute.value / 60)
const clockHour = computed(() => (week.value.startHour + hourOfRun.value) % 24)
const day = computed(() => week.value.startDay + Math.floor((week.value.startHour + hourOfRun.value) / 24))
const dayOfRun = computed(() => day.value - week.value.startDay + 1)
const clockText = computed(() => `${String(Math.floor(clockHour.value)).padStart(2, '0')}:${String(Math.floor((clockHour.value % 1) * 60)).padStart(2, '0')}`)
/** Light on the array, blended between the hourly values so the sky does not jump on the hour. */
const sun = computed(() => {
  const list = week.value.sun
  const at = Math.min(list.length - 1, Math.max(0, hourOfRun.value - 0.5))
  const i = Math.floor(at)
  return list[i] + ((list[i + 1] ?? list[i]) - list[i]) * (at - i)
})
const lastEvent = computed(() => result.value.events.filter((e) => e.min <= minute.value).at(-1))

const speed = ref(60)
const playing = ref(false)
let timer: number | undefined
function stop() {
  playing.value = false
  window.clearInterval(timer)
}
function play() {
  stop()
  if (minute.value >= end.value) minute.value = 0
  playing.value = true
  // By the clock on the wall, so a device that draws slowly still plays at the chosen speed.
  let last = performance.now()
  timer = window.setInterval(() => {
    const now = performance.now()
    minute.value = Math.min(end.value, minute.value + (speed.value * (now - last)) / 1000)
    last = now
    if (minute.value >= end.value) stop()
  }, 50)
}
watch(result, () => { if (minute.value > end.value) minute.value = 0 })
onBeforeUnmount(stop)

const selected = ref<PartId | null>(null)
const note = computed(() => (selected.value ? partNote(selected.value) : undefined))
const flat = ref(false)
const minutes = computed(() => result.value.samples.map((x) => x.min))
const outageBand = computed(() => (outage.value ? [{ from: outage.value.startMin, to: Math.min(end.value, outage.value.startMin + outage.value.durationMin), label: t('kesinti') }] : []))
const socMin = computed(() => 1 - BATTERIES[s.value.battery.chemistry].usableDoD)
const socRefs = computed(() => {
  const refs: { value: number; label: string; end?: boolean }[] = [{ value: socMin.value * 100, label: t('LVD-2: saha düşer') }]
  if (!s.value.gridConnected && s.value.generator.installed) refs.push({ value: 30, label: t('jeneratör çalışır'), end: true }, { value: stopSoc.value * 100, label: t('jeneratör durur'), end: true })
  return refs
})
const pvTop = computed(() => Math.max(1, Math.ceil(s.value.pvKWp)))
const pct = (v: number) => number(v * 100, 0)
</script>

<template>
  <section class="page-head">
    <h2>{{ t('Güneş, akü ve jeneratör bir sahayı nasıl taşır?') }}</h2>
    <div class="segmented stories">
      <button v-for="x in STORIES" :key="x.id" type="button" :aria-pressed="story.id === x.id" @click="tell(x)">{{ t(x.name) }}</button>
    </div>
    <p>{{ t(story.text) }}</p>
  </section>

  <div class="panel theatre">
    <SiteScene3D v-if="!flat" :site="s" :state="sample" :selected="selected" :day="day" :hour="clockHour" :sun="sun" :lat="week.lat" :lon="week.lon"
      @select="selected = $event" @unavailable="flat = true">
      <aside v-if="note" class="card">
        <button type="button" class="close" :aria-label="t('Kapat')" @click="selected = null"><Icon name="close"/></button>
        <h3>{{ t(note.name) }}</h3>
        <p>{{ t(note.does) }}</p>
        <ul><li v-for="line in note.live(s)" :key="line">{{ line }}</li></ul>
        <div class="tags"><button v-for="id in note.concepts.slice(0, 3)" :key="id" type="button" class="tag" @click="openConcept(id)">{{ t(conceptById(id)?.title ?? id) }}</button></div>
      </aside>
    </SiteScene3D>
    <template v-else>
      <p class="note">{{ t('Bu tarayıcı 3B sahneyi açamadı; saha 2D gösteriliyor.') }}</p>
      <SiteScene :site="s" :state="sample"/>
    </template>
    <div class="bar">
      <button type="button" class="primary warm" @click="playing ? stop() : play()"><Icon :name="playing ? 'pause' : 'play'"/>{{ playing ? t('Duraklat') : t('Oynat') }}</button>
      <span class="when"><b>{{ clockText }}</b> {{ t('{n}. gün', { n: dayOfRun }) }}</span>
      <input v-model.number="minute" type="range" min="0" :max="end" step="5" :aria-label="t('Zaman')" @input="stop">
      <select v-model.number="speed" :aria-label="t('Hız')"><option :value="30">{{ t('1 sn = 30 dk') }}</option><option :value="60">{{ t('1 sn = 1 saat') }}</option><option :value="180">{{ t('1 sn = 3 saat') }}</option></select>
    </div>
    <p class="event" aria-live="off">{{ lastEvent ? t(lastEvent.text) : t('Henüz bir olay yok.') }}</p>
  </div>

  <dl class="metrics">
    <div :data-tone="figures.up < 0.9 ? 'bad' : figures.up < 0.999 ? 'warn' : undefined"><dt>{{ t('Yayında kalma') }}</dt><dd>%{{ pct(figures.up) }}</dd><small>{{ t('panelsiz %{p}', { p: pct(figures.upWithout) }) }}</small></div>
    <div v-if="s.generator.installed"><dt>{{ t('Haftalık yakıt') }}</dt><dd>{{ number(figures.fuel, 0) }} L</dd><small>{{ uncontrolled ? t('kontrolsüz {l} L', { l: number(uncontrolled.fuelL, 0) }) : t('panelsiz {l} L', { l: number(figures.fuelWithout, 0) }) }}</small></div>
    <div v-if="s.generator.installed"><dt>{{ t('Jeneratör') }}</dt><dd>{{ duration(figures.genH) }}</dd><small>{{ t('{n} kez çalıştı', { n: figures.starts }) }}</small></div>
    <div v-if="s.generator.installed && s.gridConnected"><dt>{{ t('%30 altı yükte') }}</dt><dd>{{ duration(result.genLowLoadH) }}</dd><small>{{ uncontrolled ? t('kontrolsüz {h}', { h: duration(uncontrolled.genLowLoadH) }) : t('dizel için verimsiz') }}</small></div>
    <div v-if="s.pvKWp > 0"><dt>{{ t('Güneşin payı') }}</dt><dd>%{{ pct(figures.sunShare) }}</dd><small>{{ t('{k} kWh kullanıldı', { k: number(figures.usedKWh, 0) }) }}</small></div>
    <div v-if="s.pvKWp > 0"><dt>{{ t('Boşa giden güneş') }}</dt><dd>{{ number(figures.lostKWh, 0) }} kWh</dd><small>{{ t('akü dolu ya da şarj sınırında') }}</small></div>
  </dl>

  <div class="split left">
    <form class="panel controls" @submit.prevent>
      <fieldset>
        <legend>{{ t('Sahayı değiştir') }}</legend>
        <label><span>{{ t('Güneş paneli') }}<output>{{ number(s.pvKWp, 1) }} kWp</output></span><input v-model.number="s.pvKWp" type="range" min="0" max="12" step="1"></label>
        <label><span>{{ t('Akü dizisi') }}<output>{{ s.battery.strings }} × {{ s.battery.ahPerString }} Ah</output></span><input v-model.number="s.battery.strings" type="range" min="1" max="6"></label>
        <fieldset class="segmented" :aria-label="t('Akü tipi')">
          <button type="button" :aria-pressed="s.battery.chemistry === 'vrla'" @click="s.battery.chemistry = 'vrla'">VRLA</button>
          <button type="button" :aria-pressed="s.battery.chemistry === 'lfp'" @click="s.battery.chemistry = 'lfp'">LFP</button>
        </fieldset>
        <label class="check"><input v-model="s.generator.installed" type="checkbox">{{ t('Jeneratör var') }}</label>
        <label v-if="!s.gridConnected && s.generator.installed"><span>{{ t('Jeneratörü durdur') }}<output>%{{ pct(stopSoc) }}</output></span><input v-model.number="stopSoc" type="range" min="0.5" max="0.9" step="0.1"></label>
        <p v-if="!s.gridConnected && s.generator.installed" class="note">{{ t('Jeneratör aküyü ne kadar az doldurursa, ertesi günün güneşine o kadar yer kalır.') }}</p>
      </fieldset>
      <fieldset>
        <legend>{{ t('Koşullar') }}</legend>
        <label>{{ t('Yer ve hafta') }}<select v-model="weekId"><option v-for="w in WEEKS" :key="w.id" :value="w.id">{{ w.city }} · {{ t(w.name) }}</option></select></label>
        <label v-if="s.gridConnected">{{ t('Şebeke') }}<select v-model.number="outageH"><option :value="0">{{ t('Kesinti yok') }}</option><option :value="12">{{ t('12 saat kesinti') }}</option><option :value="WEEK_H">{{ t('Bütün hafta yok') }}</option></select></label>
        <template v-if="s.gridConnected && s.generator.installed">
          <label class="check"><input v-model="rest" type="checkbox" :disabled="s.pvKWp === 0 || !outage">{{ t('Güneş taşırken jeneratörü dinlendir') }}</label>
          <p class="note">{{ t('Akü %90 dolu, güneş yükü karşılıyor ve kabin serinse jeneratör durur. Akü %50\'ye inince ya da kabin 35 °C olunca geri çağrılır.') }}</p>
        </template>
        <template v-if="s.cooling.type !== 'esanjor'">
          <label>{{ t('Klimaya ek DC fan') }}<select v-model="fans"><option value="yok">{{ t('Yok') }}</option><option value="esanjor">{{ t('Isı eşanjörü') }}</option><option value="disHava">{{ t('Doğrudan dış hava (filtreli)') }}</option></select></label>
          <label class="check"><input v-model="dcKlima" type="checkbox">{{ t('48 V DC klima') }}</label>
          <label class="check"><input v-model="pcm" type="checkbox">{{ t('Isı depolayan malzeme (50 kg, 30 °C)') }}</label>
          <label class="check"><input v-model="precool" type="checkbox" :disabled="outageH !== 12">{{ t('Bildirimli kesinti: önce kabini 18 °C\'ye soğut') }}</label>
        </template>
      </fieldset>
      <p class="note">{{ t('Işınım ve sıcaklık: PVGIS (© Avrupa Birliği), 2023, saatlik. Saha temsilidir; kar ve gölge hesapta yok.') }}</p>
    </form>
    <div class="panel charts">
      <TimeChart :title="t('Akü doluluğu (SoC)')" :minutes="minutes" :values="result.samples.map((x) => x.soc * 100)" :min="0" :max="100" unit="%" color="var(--flow-battery)"
        :start-hour="week.startHour" :cursor="minute" :bands="outageBand" :refs="socRefs"/>
      <TimeChart v-if="s.pvKWp > 0" :title="t('Panelin verebildiği güç')" :minutes="minutes" :values="result.samples.map((x) => x.pvKW)" :min="0" :max="pvTop" :digits="1" unit="kW" color="var(--flow-pv)"
        :start-hour="week.startHour" :cursor="minute" :bands="outageBand"/>
      <TimeChart v-if="s.generator.installed" :title="t('Jeneratör yükü')" :minutes="minutes" :values="result.samples.map((x) => x.genLoadShare * 100)" :min="0" :max="100" unit="%" color="var(--flow-gen)"
        :start-hour="week.startHour" :cursor="minute" :bands="outageBand" :refs="[{ value: 30, label: t('%30 altı: wet stacking') }]"/>
      <TimeChart v-if="s.gridConnected || !s.generator.installed" :title="t('Kabin sıcaklığı')" :minutes="minutes" :values="result.samples.map((x) => x.cabinC)" :min="-20" :max="50" unit="°C" color="var(--danger)"
        :start-hour="week.startHour" :cursor="minute" :bands="outageBand"/>
    </div>
  </div>
</template>

<style scoped>
.stories { margin: 8px 0; }
.theatre { padding: 10px; }
.bar { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
.bar input { flex: 1; min-width: 80px; margin: 0; }
.bar select { width: auto; margin: 0; }
.when { min-width: 104px; color: var(--dim); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
.when b { color: var(--ink); font-size: 16px; }
.event { margin: 6px 2px 0; color: var(--dim); font-size: var(--text-sm); }
.charts { display: grid; gap: 6px; }
.card { position: absolute; right: 12px; top: 12px; width: 270px; max-height: calc(100% - 24px); padding: 12px 14px; overflow: auto; border-radius: 8px; background: #fffffff2; box-shadow: var(--shadow); font-size: var(--text-sm); }
.card h3 { margin: 0 28px 6px 0; font-size: 14px; }
.card p { margin: 0 0 8px; }
.card ul { margin: 0 0 10px; padding-left: 16px; }
.close { position: absolute; right: 6px; top: 6px; display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 6px; background: none; cursor: pointer; }
.close:hover { background: var(--hover); }
@media (max-width: 700px) {
  .card { left: 12px; top: auto; bottom: 12px; width: auto; max-height: 45%; }
  .bar { flex-wrap: wrap; }
}
</style>
