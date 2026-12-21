<script setup lang="ts">
import { computed } from 'vue'
import { number } from '../format'
import { t } from '../i18n'
import Icon from '../Icon.vue'
import { COOLING, type CoolingType, GENERATOR_SIZES } from '../layers/1-equipment'
import { CLIMATES, GRID_PROFILES } from '../layers/2-site'
import { SiteScene, steadyScene } from '../layers/4-scene'
import { conceptById } from '../layers/5-knowledge'
import { openConcept, outsideC, snap, store } from './store'

// Simulation: every lever of the site and its conditions, with the figures that follow at once.
const s = computed(() => store.site)
const scene = computed(() => steadyScene(s.value, snap.value, store.hour))
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const pct = (v: number) => number(v * 100, 0)
const tone = (bad: boolean, warn: boolean) => (bad ? 'bad' : warn ? 'warn' : undefined)
const setCooling = (type: CoolingType) => {
  store.site.cooling.type = type
  if (type !== 'esanjor' && store.site.cooling.klimaKW === 0) store.site.cooling.klimaKW = 2.5
}
</script>

<template>
  <section class="page-head">
    <h2>{{ t('Sahayı kurcala') }}</h2>
    <p>{{ t('Sürgüleri değiştir, sonuçları anında gör. Uyarıların yanındaki etikete dokununca ilgili kavram açılır.') }}</p>
  </section>
  <div class="split left">
    <form class="panel controls" @submit.prevent>
      <fieldset>
        <legend>{{ t('Koşullar') }}</legend>
        <label>{{ t('İklim') }}<select v-model="store.climateId"><option v-for="c in CLIMATES" :key="c.id" :value="c.id">{{ t(c.name) }}</option></select></label>
        <label><span>{{ t('Ay') }}<output>{{ t(MONTHS[store.month - 1] ?? '') }}</output></span><input v-model.number="store.month" type="range" min="1" max="12"></label>
        <label><span>{{ t('Saat') }}<output>{{ store.hour }}:00 · {{ number(outsideC, 0) }}°C</output></span><input v-model.number="store.hour" type="range" min="0" max="23"></label>
        <label v-if="s.gridConnected">{{ t('Şebeke') }}<select v-model="store.gridId"><option v-for="g in GRID_PROFILES" :key="g.id" :value="g.id">{{ t(g.name) }} · {{ t('yılda ~{n} kesinti', { n: g.outagesPerYear }) }}</option></select></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Yük') }}</legend>
        <label><span>{{ t('DC yük') }}<output>{{ number(s.dcLoadKW, 1) }} kW</output></span><input v-model.number="store.site.dcLoadKW" type="range" min="0.5" max="12" step="0.5"></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Akü') }}</legend>
        <fieldset class="segmented" :aria-label="t('Akü tipi')">
          <button type="button" :aria-pressed="s.battery.chemistry === 'vrla'" @click="store.site.battery.chemistry = 'vrla'">VRLA</button>
          <button type="button" :aria-pressed="s.battery.chemistry === 'lfp'" @click="store.site.battery.chemistry = 'lfp'">LFP</button>
        </fieldset>
        <label><span>{{ t('Dizi kapasitesi') }}<output>{{ s.battery.ahPerString }} Ah</output></span><input v-model.number="store.site.battery.ahPerString" type="range" min="50" max="400" step="50"></label>
        <label><span>{{ t('Paralel dizi') }}<output>{{ s.battery.strings }}</output></span><input v-model.number="store.site.battery.strings" type="range" min="1" max="6"></label>
        <label><span>{{ t('Sağlık (SoH)') }}<output>%{{ pct(s.battery.soh) }}</output></span><input v-model.number="store.site.battery.soh" type="range" min="0.1" max="1" step="0.05"></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Redresör') }}</legend>
        <label><span>{{ t('Modül (3 kW)') }}<output>{{ s.rectifier.modules }}</output></span><input v-model.number="store.site.rectifier.modules" type="range" min="2" max="6"></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Soğutma') }}</legend>
        <fieldset class="segmented" :aria-label="t('Soğutma tipi')">
          <button v-for="(c, id) in COOLING" :key="id" type="button" :aria-pressed="s.cooling.type === id" @click="setCooling(id)">{{ t(c.name) }}</button>
        </fieldset>
        <p class="note">{{ t(COOLING[s.cooling.type].note) }}</p>
        <label v-if="s.cooling.type !== 'esanjor'"><span>{{ t('Klima kapasitesi') }}<output>{{ number(s.cooling.klimaKW, 1) }} kW</output></span><input v-model.number="store.site.cooling.klimaKW" type="range" min="0.5" max="6" step="0.5"></label>
        <label v-if="s.cooling.type !== 'klima'"><span>{{ t('Eşanjör') }}<output>{{ s.cooling.exchangerWPerK }} W/K</output></span><input v-model.number="store.site.cooling.exchangerWPerK" type="range" min="40" max="250" step="10"></label>
        <label><span>{{ t('Ayar noktası') }}<output>{{ s.cooling.setpointC }}°C</output></span><input v-model.number="store.site.cooling.setpointC" type="range" min="20" max="40"></label>
      </fieldset>
      <fieldset>
        <legend>{{ t('Jeneratör ve güneş') }}</legend>
        <label class="check"><input v-model="store.site.generator.installed" type="checkbox">{{ t('Jeneratör var') }}</label>
        <label v-if="s.generator.installed">{{ t('Jeneratör gücü') }}<select v-model.number="store.site.generator.kva"><option v-for="k in GENERATOR_SIZES" :key="k" :value="k">{{ k }} kVA</option></select></label>
        <label><span>{{ t('Güneş paneli') }}<output>{{ number(s.pvKWp, 1) }} kWp</output></span><input v-model.number="store.site.pvKWp" type="range" min="0" max="12" step="0.5"></label>
      </fieldset>
    </form>
    <div class="stack">
      <div class="panel"><SiteScene :site="s" :state="scene"/></div>
      <dl class="metrics">
        <div :data-tone="tone(snap.autonomyH < 1, snap.autonomyH < 2)"><dt>{{ t('Otonomi') }}</dt><dd>{{ number(snap.autonomyH, 1) }} sa</dd><small>{{ t('kâğıtta {h} sa', { h: number(snap.paperAutonomyH, 1) }) }}</small></div>
        <div :data-tone="tone(snap.cooling.cabinC > 40, snap.cooling.cabinC > 30)"><dt>{{ t('Kabin') }}</dt><dd>{{ number(snap.cooling.cabinC, 1) }}°C</dd><small>{{ t('dışarısı {c}°C', { c: number(outsideC, 0) }) }}</small></div>
        <div :data-tone="tone(snap.batteryLifeY < 3, snap.batteryLifeY < 6)"><dt>{{ t('Akü ömrü') }}</dt><dd>{{ number(snap.batteryLifeY, 1) }} {{ t('yıl') }}</dd><small>{{ snap.calendarLifeY <= snap.cycleLifeY ? t('sıcaklık belirliyor') : t('çevrim belirliyor') }}</small></div>
        <div><dt>{{ t('Soğutma elektriği') }}</dt><dd>{{ number(snap.cooling.coolingKW * 1000, 0) }} W</dd><small>{{ t('ısı yükü {w} W', { w: number(snap.heatKW * 1000, 0) }) }}</small></div>
        <div><dt>{{ t('Sahanın AC yükü') }}</dt><dd>{{ number(snap.siteAcKW, 2) }} kW</dd><small>{{ t('redresör verimi %{p}', { p: number(snap.rectifierEfficiency * 100, 1) }) }}</small></div>
        <div :data-tone="s.generator.installed ? tone(snap.generatorLoadShareCharging > 1, s.gridConnected && snap.generatorLoadShareSteady < 0.3) : undefined">
          <dt>{{ t('Jeneratör yükü') }}</dt>
          <dd>{{ s.generator.installed ? `%${pct(snap.generatorLoadShareSteady)}` : '—' }}</dd>
          <small>{{ s.generator.installed ? t('şarj ederken %{p}', { p: pct(snap.generatorLoadShareCharging) }) : t('gerekli ~{k} kVA', { k: number(snap.generatorKVAneeded, 1) }) }}</small>
        </div>
      </dl>
      <div class="panel">
        <h3>{{ t('Uyarılar') }}</h3>
        <ul v-if="snap.warnings.length" class="warnings">
          <li v-for="w in snap.warnings" :key="w.text" :data-level="w.level">
            <Icon :name="w.level === 'bilgi' ? 'info' : 'alert'"/><span>{{ w.text }}</span>
            <button v-if="w.concept" type="button" class="tag" @click="openConcept(w.concept)">{{ t(conceptById(w.concept)?.title ?? '') }}</button>
          </li>
        </ul>
        <p v-else class="dim">{{ t('Bu koşullarda saha rahat. Sıcaklığı, yükü ya da akü sağlığını zorlayıp ne olduğuna bak.') }}</p>
      </div>
    </div>
  </div>
</template>
