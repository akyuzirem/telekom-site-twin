<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { clock, duration, number } from '../format'
import { t } from '../i18n'
import Icon from '../Icon.vue'
import { BATTERIES, EQUIPMENT_AIR_C } from '../layers/1-equipment'
import { type Scenario, sampleAt, simulate } from '../layers/3-calc'
import { SiteScene, TimeChart } from '../layers/4-scene'
import { outsideAt, snap, store } from './store'

// Outage: play the site through a grid loss (or an off-grid site through days of generator cycling) and watch the
// ATS, the generator, the battery and the cabin react, minute by minute.
const s = computed(() => store.site)
const outageH = ref(4)
const genFails = ref(false)
// When the non-critical load is shed on battery; the research study (arastirma/yuk_ayirma.ts) compares the three.
const shedOn = ref<Scenario['shedOn']>('lvd')
const days = ref(2)
const startSoc = ref(0.3)
const stopSoc = ref(0.9)
const speed = ref(60)
const minute = ref(0)
const playing = ref(false)

const startHour = computed(() => (s.value.gridConnected ? (store.hour + 23.5) % 24 : store.hour))
const result = computed(() => s.value.gridConnected
  ? simulate(s.value, {
    hours: 0.5 + outageH.value + 2, startHour: startHour.value, outsideAt, outage: { startMin: 30, durationMin: outageH.value * 60 },
    generatorFails: genFails.value, startSoc: 1, shedOn: shedOn.value,
  })
  : simulate(s.value, {
    hours: days.value * 24, startHour: startHour.value, outsideAt, outage: null, generatorFails: genFails.value,
    startSoc: 0.85, genStartSoc: startSoc.value, genStopSoc: stopSoc.value, shedOn: shedOn.value,
  }))
const end = computed(() => result.value.samples.at(-1)?.min ?? 0)
const sample = computed(() => sampleAt(result.value, minute.value))
const minutes = computed(() => result.value.samples.map((x) => x.min))
const model = computed(() => BATTERIES[s.value.battery.chemistry])
const socMin = computed(() => 1 - model.value.usableDoD)

let timer: number | undefined
function stop() {
  playing.value = false
  if (timer !== undefined) window.clearInterval(timer)
  timer = undefined
}
function play() {
  if (minute.value >= end.value) minute.value = 0
  playing.value = true
  // Ten frames a second; `speed` simulated minutes pass in one real second.
  timer = window.setInterval(() => {
    minute.value = Math.min(end.value, minute.value + speed.value / 10)
    if (minute.value >= end.value) stop()
  }, 100)
}
const toggle = () => (playing.value ? stop() : play())
const reset = () => { stop(); minute.value = 0 }
watch(result, () => { if (minute.value > end.value) minute.value = 0 })
onBeforeUnmount(stop)

const shownEvents = computed(() => result.value.events)
const outageBand = computed(() => (s.value.gridConnected ? [{ from: 30, to: 30 + outageH.value * 60, label: t('kesinti') }] : []))
const summary = computed(() => {
  const r = result.value
  return {
    down: r.siteDownMin === null ? null : r.siteDownMin - (s.value.gridConnected ? 30 : 0),
    overheat: r.overheatMin === null ? null : r.overheatMin - (s.value.gridConnected ? 30 : 0),
    genRunH: r.genRunH, fuelL: r.fuelL, maxCabinC: r.maxCabinC, minSoc: r.minSoc, load: r.genMeanLoadShare, starts: r.genStarts,
  }
})
</script>

<template>
  <section class="page-head">
    <h2>{{ s.gridConnected ? t('Şebeke kesilince ne olur?') : t('Şebekesiz sahada birkaç gün') }}</h2>
    <p v-if="s.gridConnected">{{ t('Kesinti {h} saat sürüyor. Oynat ve izle: akü devralıyor mu, ATS jeneratörü çalıştırıyor mu, kabin ısınıyor mu? Jeneratörü arızalı yapıp aynı kesintiyi tekrar dene.', { h: number(outageH, 1) }) }}</p>
    <p v-else>{{ t('Jeneratör akü azalınca çalışır, sahayı besler, aküyü hızla şarj eder ve durur. Eşikleri değiştir, yakıt ve çalışma saatine bak.') }}</p>
  </section>
  <div class="split left">
    <form class="panel controls" @submit.prevent>
      <fieldset>
        <legend>{{ t('Senaryo') }}</legend>
        <label v-if="s.gridConnected"><span>{{ t('Kesinti süresi') }}<output>{{ number(outageH, 1) }} sa</output></span><input v-model.number="outageH" type="range" min="0.5" max="12" step="0.5"></label>
        <template v-else>
          <label><span>{{ t('Süre') }}<output>{{ days }} {{ t('gün') }}</output></span><input v-model.number="days" type="range" min="1" max="3"></label>
          <label><span>{{ t('Jeneratörü çalıştır') }}<output>%{{ number(startSoc * 100, 0) }}</output></span><input v-model.number="startSoc" type="range" min="0.15" max="0.6" step="0.05"></label>
          <label><span>{{ t('Jeneratörü durdur') }}<output>%{{ number(stopSoc * 100, 0) }}</output></span><input v-model.number="stopSoc" type="range" min="0.65" max="1" step="0.05"></label>
        </template>
        <label>{{ t('Kritik olmayan yükü ayır') }}<select v-model="shedOn">
          <option value="lvd">{{ t('Akü azalınca (LVD-1)') }}</option>
          <option value="heat">{{ t('Kabin 40 °C olunca') }}</option>
          <option value="outage">{{ t('Kesinti başlar başlamaz') }}</option>
        </select></label>
        <label class="check"><input v-model="genFails" type="checkbox" :disabled="!s.generator.installed">{{ t('Jeneratör arızalı (çalışmayacak)') }}</label>
        <p class="note">{{ t('Başlangıç saati {h}:00, dış sıcaklık iklim ve aya göre değişir (Simülasyon sayfası).', { h: store.hour }) }}</p>
      </fieldset>
      <fieldset>
        <legend>{{ t('Oynatma') }}</legend>
        <div class="player">
          <button type="button" class="primary warm" @click="toggle"><Icon :name="playing ? 'pause' : 'play'"/>{{ playing ? t('Duraklat') : t('Oynat') }}</button>
          <button type="button" class="ghost" @click="reset"><Icon name="restart"/></button>
          <span class="clockface">{{ clock(minute + startHour * 60) }}</span>
        </div>
        <label><span>{{ t('Zaman') }}<output>{{ duration(minute / 60) }}</output></span><input v-model.number="minute" type="range" min="0" :max="end" step="5" @input="stop"></label>
        <label>{{ t('Hız') }}<select v-model.number="speed"><option :value="30">{{ t('1 sn = 30 dk') }}</option><option :value="60">{{ t('1 sn = 1 saat') }}</option><option :value="180">{{ t('1 sn = 3 saat') }}</option></select></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Sonuç') }}</legend>
        <dl class="summary">
          <dt>{{ t('Saha') }}</dt><dd :class="{ bad: summary.down !== null }">{{ summary.down === null ? t('hiç düşmedi') : t('{d} sonra düştü', { d: duration(summary.down / 60) }) }}</dd>
          <dt>{{ t('Cihaz sınırı (45 °C)') }}</dt><dd :class="{ bad: summary.overheat !== null }">{{ summary.overheat === null ? t('aşılmadı') : t('{d} sonra aşıldı', { d: duration(summary.overheat / 60) }) }}</dd>
          <dt>{{ t('Kâğıttaki otonomi') }}</dt><dd>{{ duration(snap.paperAutonomyH) }}</dd>
          <dt>{{ t('En düşük doluluk') }}</dt><dd>%{{ number(summary.minSoc * 100, 0) }}</dd>
          <dt>{{ t('En sıcak kabin') }}</dt><dd :class="{ bad: summary.maxCabinC > model.maxOperatingC }">{{ number(summary.maxCabinC, 1) }}°C</dd>
          <template v-if="s.generator.installed">
            <dt>{{ t('Jeneratör') }}</dt><dd :class="{ bad: genFails && summary.starts > 0 }">{{ genFails && summary.starts > 0 ? t('çalışmadı') : summary.starts === 0 ? t('hiç çalışmadı') : t('{n} kez, {h} çalıştı', { n: summary.starts, h: duration(summary.genRunH) }) }}</dd>
            <dt>{{ t('Ortalama yük') }}</dt><dd :class="{ warn: summary.genRunH > 0 && summary.load < 0.3 }">%{{ number(summary.load * 100, 0) }}</dd>
            <dt>{{ t('Yakıt') }}</dt><dd>{{ number(summary.fuelL, 1) }} L</dd>
          </template>
        </dl>
      </fieldset>
    </form>
    <div class="stack">
      <div class="panel"><SiteScene :site="s" :state="sample" :animate="playing"/></div>
      <div class="panel charts">
        <TimeChart :title="t('Akü doluluğu (SoC)')" :minutes="minutes" :values="result.samples.map((x) => x.soc * 100)" :min="0" :max="100" unit="%" color="var(--flow-battery)"
          :start-hour="startHour" :cursor="minute" :bands="outageBand"
          :refs="s.gridConnected ? [{ value: socMin * 100, label: t('LVD-2: saha düşer') }] : [{ value: startSoc * 100, label: t('çalıştır') }, { value: stopSoc * 100, label: t('durdur') }]"/>
        <TimeChart :title="t('Kabin sıcaklığı')" :minutes="minutes" :values="result.samples.map((x) => x.cabinC)" :min="0" :max="60" unit="°C" color="var(--danger)"
          :start-hour="startHour" :cursor="minute" :bands="outageBand" :refs="[{ value: model.maxOperatingC, label: t('akü sınırı {c}°C', { c: model.maxOperatingC }) },
            { value: EQUIPMENT_AIR_C.exceptionalHigh, label: t('cihaz sınırı {c}°C (ETSI sınıf 3.1)', { c: EQUIPMENT_AIR_C.exceptionalHigh }), end: true }]"/>
        <TimeChart v-if="s.generator.installed" :title="t('Jeneratör yükü')" :minutes="minutes" :values="result.samples.map((x) => x.genLoadShare * 100)" :min="0" :max="100" unit="%"
          color="var(--flow-gen)" :start-hour="startHour" :cursor="minute" :bands="outageBand" :refs="[{ value: 30, label: t('%30 altı: wet stacking') }]"/>
      </div>
      <div class="panel">
        <h3>{{ t('Olay kaydı') }}</h3>
        <ol class="events">
          <li v-for="(e, i) in shownEvents" :key="i" :class="[e.kind, { past: e.min <= minute }]">
            <button type="button" @click="minute = e.min; stop()"><time>{{ clock(e.min + startHour * 60) }}</time><span>{{ t(e.text) }}</span></button>
          </li>
        </ol>
      </div>
    </div>
  </div>
</template>

<style scoped>
.player { display: flex; align-items: center; gap: 8px; }
.clockface { margin-left: auto; padding: 4px 10px; border-radius: 6px; background: var(--hover); font-weight: 650; font-variant-numeric: tabular-nums; }
.summary { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; font-size: var(--text-sm); }
.summary dt { color: var(--dim); }
.summary dd { margin: 0; font-weight: 650; text-align: right; font-variant-numeric: tabular-nums; }
.summary .bad { color: var(--danger); }
.summary .warn { color: var(--amber); }
.charts { display: grid; gap: 6px; }
.events { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; max-height: 260px; overflow: auto; }
.events li { color: var(--faint); }
.events button { display: flex; gap: 10px; width: 100%; padding: 6px 8px; border: 0; border-radius: 6px; background: none; color: inherit; cursor: pointer; font-size: var(--text-sm); text-align: left; }
.events button:hover { background: var(--hover); }
.events li.past { color: var(--ink); }
.events li.past.site { color: var(--danger); }
.events time { min-width: 52px; font-weight: 650; font-variant-numeric: tabular-nums; }
</style>
