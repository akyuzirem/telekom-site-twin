<script setup lang="ts">
import { computed } from 'vue'
import { number } from '../../format'
import { t } from '../../i18n'
import type { PartId, Site } from '../1-equipment'
import type { SceneInput } from './state'

// Layer 4 · The site drawn flat, part by part, with the energy moving along its cables. Each cable carries the colour
// of the source feeding it: grid, generator, battery or sun. A tap on a part selects it; the app shows its note.
const props = defineProps<{ site: Site; state: SceneInput; selected?: PartId | null; animate?: boolean }>()
const emit = defineEmits<{ select: [part: PartId] }>()

const COLORS = { grid: 'var(--flow-grid)', gen: 'var(--flow-gen)', battery: 'var(--flow-battery)', pv: 'var(--flow-pv)' }
const acSource = computed(() => (props.state.source === 'grid' || props.state.source === 'gen' ? props.state.source : null))
const acColor = computed(() => (acSource.value ? COLORS[acSource.value] : COLORS.battery))
const busColor = computed(() => (acSource.value ? COLORS[acSource.value] : props.state.pvKW > props.state.batteryKW * -1 && props.state.pvKW > 0.05 ? COLORS.pv : COLORS.battery))

type Cable = { id: string; d: string; on: boolean; color: string }
const cables = computed<Cable[]>(() => {
  const s = props.state
  const list: Cable[] = [
    { id: 'grid-ats', d: 'M100 200H180', on: s.gridOn && s.source === 'grid', color: COLORS.grid },
    { id: 'gen-ats', d: 'M146 384V232H180', on: s.gen === 'running', color: COLORS.gen },
    { id: 'ats-rect', d: 'M240 200H332', on: acSource.value !== null, color: acColor.value },
    { id: 'ats-klima', d: 'M290 200V384', on: acSource.value !== null && s.cooler === 'klima', color: acColor.value },
    { id: 'rect-dc', d: 'M408 200H455', on: acSource.value !== null, color: acColor.value },
    { id: 'dc-cab', d: 'M455 200H503', on: s.siteUp, color: busColor.value },
    { id: 'cab-tower', d: 'M587 200H666', on: s.siteUp, color: busColor.value },
    { id: 'charge', d: 'M455 200V354', on: s.batteryKW > 0.05, color: acSource.value ? acColor.value : COLORS.pv },
    { id: 'discharge', d: 'M455 354V200', on: s.batteryKW < -0.05, color: COLORS.battery },
  ]
  if (props.site.pvKWp > 0) list.push({ id: 'pv-dc', d: 'M640 354V330H485V200', on: s.pvKW > 0.05, color: COLORS.pv })
  return list
})

const hasGen = computed(() => props.site.generator.installed)
const genText = computed(() => {
  const s = props.state
  if (!hasGen.value) return t('Bu sahada yok')
  return { off: t('Kapalı'), starting: t('Çalışıyor…'), running: t('Çalışıyor · %{p} yük', { p: number(s.genLoadShare * 100, 0) }), cooldown: t('Soğuyor'), failed: t('Arızalı!') }[s.gen]
})
const atsText = computed(() => (!hasGen.value ? t('Jeneratör yok') : props.state.source === 'gen' ? t('Jeneratörde') : props.state.gridOn ? t('Şebekede') : t('Bekliyor')))
const batteryText = computed(() => {
  const k = props.state.batteryKW
  return `%${number(props.state.soc * 100, 0)} · ${k > 0.05 ? t('şarj') : k < -0.05 ? t('deşarj') : t('bekliyor')}`
})
const coolerText = computed(() => ({ klima: t('Klima çalışıyor'), esanjor: t('Eşanjör fanları'), yok: t('Kapalı') })[props.state.cooler])
const cabinTone = computed(() => (props.state.cabinC > 40 ? 'bad' : props.state.cabinC > 32 ? 'warn' : ''))
const towerText = computed(() => (!props.state.siteUp ? t('Servis dışı') : props.state.shed ? t('Kısmi yük (LVD-1)') : t('Yayında')))
const socHeight = computed(() => Math.max(0, Math.min(1, props.state.soc)) * 72)

const HALO: Record<PartId, [number, number, number, number]> = {
  sebeke: [26, 86, 96, 222], ats: [172, 130, 76, 176], redresor: [324, 90, 92, 216], kabin: [491, 116, 108, 190], kule: [640, 36, 100, 270],
  jenerator: [32, 356, 136, 134], klima: [250, 376, 100, 114], aku: [387, 346, 136, 144], ges: [572, 346, 136, 144],
}
// One listener for the whole drawing: a click or Enter on a part (or anything inside it) selects that part.
function pick(event: Event) {
  const part = (event.target as Element | null)?.closest('[data-part]')?.getAttribute('data-part')
  if (part) emit('select', part as PartId)
}
</script>

<template>
  <!-- biome-ignore lint/a11y/noStaticElementInteractions: SVG parts cannot be buttons; each part takes focus and answers Enter -->
  <svg class="scene" :class="{ still: animate === false }" viewBox="0 0 760 500" :aria-label="t('Saha enerji akışı')" @click="pick" @keydown.enter="pick">
    <title>{{ t('Saha enerji akışı') }}</title>
    <defs>
      <marker id="scene-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="var(--equip-line)"/>
      </marker>
    </defs>

    <g class="legend">
      <g v-for="(item, i) in [['grid', t('Şebeke')], ['gen', t('Jeneratör')], ['battery', t('Akü')], ['pv', t('Güneş')]]" :key="item[0]" :transform="`translate(${20 + i * 104} 18)`">
        <line x1="0" y1="0" x2="22" y2="0" :stroke="COLORS[item[0] as keyof typeof COLORS]" stroke-width="3" stroke-dasharray="7 4"/>
        <text x="30" y="4">{{ item[1] }}</text>
      </g>
      <text class="bus-label" x="455" y="172" text-anchor="middle">-48V DC</text>
    </g>

    <g class="ground"><line x1="20" y1="250" x2="740" y2="250"/><line x1="20" y1="440" x2="740" y2="440"/></g>

    <rect v-if="selected" class="halo" :x="HALO[selected][0]" :y="HALO[selected][1]" :width="HALO[selected][2]" :height="HALO[selected][3]" rx="10"/>

    <g class="cables">
      <path v-for="c in cables.filter((c) => c.id !== 'discharge')" :key="`base-${c.id}`" :d="c.d" class="cable"/>
      <path v-for="c in cables.filter((c) => c.on)" :key="`flow-${c.id}`" :d="c.d" class="flow" :style="{ stroke: c.color }"/>
    </g>

    <!-- Grid pole and meter, or its absence on an off-grid site. -->
    <g class="part" :class="{ off: !site.gridConnected || !state.gridOn }" tabindex="0" :aria-label="t('Şebeke')" data-part="sebeke">
      <path d="M43 100Q32 107 20 105M51 121Q36 127 20 125" class="wire"/>
      <rect x="66" y="94" width="8" height="156" class="body"/>
      <rect x="38" y="108" width="64" height="6" rx="1" class="body"/>
      <rect x="46" y="128" width="48" height="5" rx="1" class="body"/>
      <rect x="40" y="99" width="5" height="9" rx="1" class="body"/><rect x="94" y="99" width="5" height="9" rx="1" class="body"/>
      <rect x="76" y="182" width="24" height="34" rx="3" class="body"/>
      <rect x="80" y="188" width="16" height="9" rx="1" class="detail"/>
      <path v-if="site.gridConnected && !state.gridOn" d="M58 150l24 24m0-24l-24 24" class="cross"/>
      <text x="70" y="274" class="name">{{ t('Şebeke') }}</text>
      <text x="70" y="292" class="sub" :class="{ bad: site.gridConnected && !state.gridOn }">{{ !site.gridConnected ? t('Bağlantı yok') : state.gridOn ? t('Var') : t('Kesik') }}</text>
    </g>

    <g class="part" tabindex="0" :aria-label="t('ATS')" data-part="ats">
      <rect x="180" y="138" width="60" height="112" rx="3" class="body"/>
      <rect x="180" y="138" width="60" height="12" rx="3" class="cap"/>
      <circle cx="198" cy="184" r="2.5" class="dot"/><circle cx="198" cy="214" r="2.5" class="dot"/><circle cx="222" cy="199" r="2.5" class="dot"/>
      <line x1="222" y1="199" x2="200" :y2="state.source === 'gen' ? 212 : 186" class="lever"/>
      <text x="210" y="274" class="name">{{ t('ATS') }}</text>
      <text x="210" y="292" class="sub">{{ atsText }}</text>
    </g>

    <g class="part" tabindex="0" :aria-label="t('Redresör rafı')" data-part="redresor">
      <rect x="332" y="98" width="76" height="152" rx="3" class="body"/>
      <rect x="342" y="106" width="56" height="18" rx="2" class="detail"/>
      <text x="370" y="119" class="screen">{{ number(state.busV, 1) }} V</text>
      <g v-for="i in Math.min(site.rectifier.modules, 5)" :key="i">
        <rect x="340" :y="112 + i * 20" width="60" height="14" rx="2" class="detail"/>
        <line x1="346" :y1="119 + i * 20" x2="378" :y2="119 + i * 20" class="thin"/>
        <circle cx="392" :cy="119 + i * 20" r="2.2" :class="acSource ? 'led-on' : 'led-off'"/>
      </g>
      <text x="370" y="274" class="name">{{ t('Redresör rafı') }}</text>
      <text x="370" y="292" class="sub">{{ t('{n} modül, N+1', { n: site.rectifier.modules }) }}</text>
    </g>

    <g class="part" :class="{ off: !state.siteUp }" tabindex="0" :aria-label="t('Telekom kabini')" data-part="kabin">
      <rect x="499" y="124" width="92" height="8" rx="2" class="body"/>
      <rect x="503" y="132" width="84" height="118" rx="2" class="body"/>
      <line x1="545" y1="136" x2="545" y2="246" class="thin"/>
      <g v-for="i in 4" :key="i"><line x1="512" :y1="139 + i * 7" x2="538" :y2="139 + i * 7" class="thin"/><line x1="552" :y1="139 + i * 7" x2="578" :y2="139 + i * 7" class="thin"/></g>
      <rect x="537" y="190" width="3" height="16" class="dot"/><rect x="550" y="190" width="3" height="16" class="dot"/>
      <g class="temp" :class="cabinTone"><rect x="512" y="214" width="66" height="22" rx="11"/><text x="545" y="229">{{ number(state.cabinC, 0) }}°C</text></g>
      <text x="545" y="274" class="name">{{ t('Telekom kabini') }}</text>
      <text x="545" y="292" class="sub">{{ t('BBU, iletim') }}</text>
    </g>

    <g class="part" :class="{ off: !state.siteUp }" tabindex="0" :aria-label="t('Kule')" data-part="kule">
      <path d="M660 250L684 62M720 250L696 62" class="leg"/>
      <path d="M660 250L716.9 210L665.1 170L711.8 130L670.2 90L698.6 62" class="thin"/>
      <rect x="670" y="64" width="6" height="34" rx="1.5" class="body"/><rect x="704" y="64" width="6" height="34" rx="1.5" class="body"/>
      <rect x="687" y="44" width="6" height="16" rx="1.5" class="body"/>
      <rect x="669" y="104" width="9" height="11" rx="1.5" class="body"/><rect x="702" y="104" width="9" height="11" rx="1.5" class="body"/>
      <g v-if="state.siteUp" class="waves"><path d="M716 70a10 10 0 0 1 0 22M722 64a18 18 0 0 1 0 34"/></g>
      <text x="690" y="274" class="name">{{ t('Kule') }}</text>
      <text x="690" y="292" class="sub" :class="{ bad: !state.siteUp, warn: state.shed }">{{ towerText }}</text>
    </g>

    <g class="part" :class="{ off: !hasGen }" tabindex="0" :aria-label="t('Jeneratör')" data-part="jenerator">
      <rect x="123" y="364" width="12" height="4" class="dot"/><rect x="126" y="368" width="6" height="16" class="body"/>
      <g v-if="state.gen === 'running'" class="smoke"><circle cx="129" cy="352" r="4"/><circle cx="134" cy="340" r="5"/></g>
      <rect x="40" y="384" width="120" height="56" rx="4" class="body"/>
      <line v-for="i in 7" :key="i" :x1="44 + i * 8" y1="396" :x2="44 + i * 8" y2="428" class="thin"/>
      <rect x="112" y="394" width="30" height="20" rx="2" class="detail"/>
      <circle cx="127" cy="424" r="4" :class="`lamp-${hasGen ? state.gen : 'off'}`"/>
      <text x="100" y="462" class="name">{{ t('Jeneratör') }}</text>
      <text x="100" y="480" class="sub" :class="{ bad: state.gen === 'failed' }">{{ genText }}</text>
    </g>

    <g class="part" tabindex="0" :aria-label="t('Soğutma')" data-part="klima">
      <rect x="258" y="384" width="84" height="56" rx="4" class="body"/>
      <circle cx="284" cy="412" r="19" class="detail"/>
      <g class="fan" :class="{ spin: state.cooler !== 'yok' }"><circle cx="284" cy="412" r="3" class="dot"/><path d="M284 412L284 396M284 412L298 420M284 412L270 420" class="blade"/></g>
      <line v-for="i in 5" :key="i" x1="314" :y1="391 + i * 7" x2="334" :y2="391 + i * 7" class="thin"/>
      <text x="300" y="462" class="name">{{ site.cooling.type === 'esanjor' ? t('Eşanjör') : site.cooling.type === 'hibrit' ? t('Eşanjör + klima') : t('Klima') }}</text>
      <text x="300" y="480" class="sub">{{ coolerText }}</text>
    </g>

    <g class="part" tabindex="0" :aria-label="t('Akü grubu')" data-part="aku">
      <rect x="395" y="354" width="120" height="86" rx="3" class="body"/>
      <rect x="397" :y="438 - socHeight" width="116" :height="socHeight" class="soc"/>
      <line x1="395" y1="397" x2="515" y2="397" class="thin"/>
      <g v-for="i in 4" :key="i">
        <rect :x="373 + i * 28" y="362" width="24" height="30" rx="2" class="cell"/><rect :x="373 + i * 28" y="405" width="24" height="30" rx="2" class="cell"/>
      </g>
      <text x="455" y="462" class="name">{{ site.battery.chemistry === 'lfp' ? t('Akü (LFP)') : t('Akü (VRLA)') }}</text>
      <text x="455" y="480" class="sub" :class="{ bad: state.soc < 0.3 }">{{ batteryText }}</text>
    </g>

    <g v-if="site.pvKWp > 0" class="part" tabindex="0" :aria-label="t('Güneş paneli')" data-part="ges">
      <path d="M592 430L612 366H692L672 430Z" class="body"/>
      <path d="M598 410H678M605 388H685M632 366L612 430M652 366L632 430M672 366L652 430" class="thin"/>
      <line x1="640" y1="430" x2="640" y2="440" class="leg"/>
      <g v-if="state.pvKW > 0.05" class="sun"><circle cx="700" cy="350" r="8"/></g>
      <text x="640" y="462" class="name">{{ t('Güneş paneli') }}</text>
      <text x="640" y="480" class="sub">{{ t('{kw} kW üretim', { kw: number(state.pvKW, 1) }) }}</text>
    </g>
  </svg>
</template>

<style scoped>
.scene { width: 100%; height: auto; display: block; user-select: none; -webkit-tap-highlight-color: transparent; }
.legend text { font-size: 11.5px; fill: var(--dim); }
.bus-label { font-size: 11.5px; font-weight: 650; fill: var(--ink) !important; }
.ground line { stroke: var(--line-strong); stroke-width: 1.5; }
.halo { fill: var(--tint); stroke: var(--accent); stroke-width: 1.5; }
.cable { fill: none; stroke: var(--equip-line); stroke-width: 3; stroke-linejoin: round; opacity: .55; }
.flow { fill: none; stroke-width: 3.2; stroke-dasharray: 8 8; stroke-linejoin: round; animation: flow .9s linear infinite; }
.still .flow, .still .spin, .still .smoke { animation: none; }
@keyframes flow { to { stroke-dashoffset: -16; } }
.part { cursor: pointer; outline: none; transition: opacity .25s; }
.part:focus-visible .body { stroke: var(--accent); }
.part.off { opacity: .42; }
.body { fill: var(--equip-fill); stroke: var(--equip-line); stroke-width: 1.25; }
.cap { fill: var(--equip-line); opacity: .3; }
.detail { fill: none; stroke: var(--equip-line); stroke-width: 1; }
.thin { fill: none; stroke: var(--equip-line); stroke-width: 1; }
.wire { fill: none; stroke: var(--equip-line); stroke-width: 1; }
.leg { fill: none; stroke: var(--equip-line); stroke-width: 2; }
.dot { fill: var(--equip-line); }
.lever { stroke: var(--equip-line); stroke-width: 1.6; transition: all .3s; }
.blade { fill: none; stroke: var(--equip-line); stroke-width: 1.3; }
.cell { fill: var(--equip-fill); stroke: var(--equip-line); stroke-width: 1; opacity: .85; }
.soc { fill: var(--flow-battery); opacity: .22; transition: y .3s, height .3s; }
.cross { stroke: var(--danger); stroke-width: 3; stroke-linecap: round; }
.screen { font-size: 10.5px; font-weight: 650; text-anchor: middle; fill: var(--ink); font-variant-numeric: tabular-nums; }
.name { font-size: 13px; font-weight: 650; text-anchor: middle; fill: var(--ink); }
.sub { font-size: 11.5px; text-anchor: middle; fill: var(--dim); font-variant-numeric: tabular-nums; }
.sub.bad { fill: var(--danger); font-weight: 650; }
.sub.warn { fill: var(--amber); font-weight: 650; }
.led-on { fill: var(--success); }
.led-off { fill: var(--line-strong); }
.lamp-running { fill: var(--success); }
.lamp-starting, .lamp-cooldown { fill: var(--amber); }
.lamp-failed { fill: var(--danger); }
.lamp-off { fill: var(--line-strong); }
.temp rect { fill: var(--panel); stroke: var(--line-strong); }
.temp text { font-size: 12px; font-weight: 650; text-anchor: middle; fill: var(--ink); font-variant-numeric: tabular-nums; }
.temp.warn rect { stroke: var(--amber); fill: #fff6e8; }
.temp.bad rect { stroke: var(--danger); fill: #fdecec; }
.fan.spin { transform-origin: 284px 412px; animation: spin 1.2s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.smoke circle { fill: var(--line-strong); opacity: .6; animation: puff 1.6s ease-out infinite; }
@keyframes puff { from { transform: translateY(6px); opacity: .7; } to { transform: translateY(-6px); opacity: 0; } }
.waves path { fill: none; stroke: var(--flow-grid); stroke-width: 1.4; opacity: .6; }
.sun circle { fill: var(--flow-pv); opacity: .8; }
@media (prefers-reduced-motion: reduce) { .flow, .spin, .smoke circle { animation: none; } }
</style>
