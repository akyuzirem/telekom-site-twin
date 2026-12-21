<script setup lang="ts">
import { computed } from 'vue'
import { clock, number } from '../../format'
import { t } from '../../i18n'

// Layer 4 · One quantity of a simulated run over time, with a cursor at the playback minute and labelled reference
// lines (a limit, a threshold) to read the line against.
const props = defineProps<{
  title: string
  minutes: number[]
  values: number[]
  min: number
  max: number
  unit: string
  digits?: number
  color: string
  startHour: number
  cursor?: number
  refs?: { value: number; label: string; end?: boolean }[]
  bands?: { from: number; to: number; label: string }[]
}>()

const W = 760
const H = 150
const left = 46
const right = 34
const y0 = 30
const bottom = 124
const span = computed(() => Math.max(1, props.minutes.at(-1) ?? 1))
const x = (m: number) => left + (m / span.value) * (W - left - right)
const y = (v: number) => bottom - ((Math.min(props.max, Math.max(props.min, v)) - props.min) / (props.max - props.min)) * (bottom - y0)
const path = computed(() => props.values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(props.minutes.at(i) ?? 0).toFixed(1)} ${y(v).toFixed(1)}`).join(''))
/** A run longer than this is marked by its midnights, min. */
const LONG_RUN_MIN = 4320
const DAY_MIN = 1440
const long = computed(() => span.value > LONG_RUN_MIN)
const tickText = (m: number) => {
  const at = m + props.startHour * 60
  return long.value ? t('{n}. gün', { n: Math.round(at / DAY_MIN) + 1 }) : clock(at)
}
const ticks = computed(() => {
  if (long.value) {
    const first = DAY_MIN - ((props.startHour * 60) % DAY_MIN)
    return Array.from({ length: Math.floor((span.value - first) / DAY_MIN) + 1 }, (_, i) => first + i * DAY_MIN)
  }
  const step = span.value > 1440 ? 720 : span.value > 600 ? 120 : 60
  const out: number[] = []
  for (let m = 0; m <= span.value; m += step) out.push(m)
  return out
})
const current = computed(() => {
  if (props.cursor === undefined) return null
  let at = 0
  props.minutes.forEach((m, i) => { if (m <= (props.cursor ?? 0)) at = i })
  return props.values.at(at) ?? null
})
</script>

<template>
  <svg class="chart" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="title">
    <title>{{ title }}</title>
    <text x="0" y="16" class="title">{{ title }}</text>
    <text v-if="current !== null" :x="W - right" y="16" class="now">{{ number(current, digits ?? 0) }} {{ unit }}</text>
    <rect v-for="b in bands ?? []" :key="b.label" :x="x(b.from)" :y="y0" :width="Math.max(1, x(b.to) - x(b.from))" :height="bottom - y0" class="band"/>
    <g class="grid">
      <line v-for="m in ticks" :key="m" :x1="x(m)" :x2="x(m)" :y1="y0" :y2="bottom"/>
      <line :x1="left" :x2="W - right" :y1="bottom" :y2="bottom" class="axis"/>
    </g>
    <text v-for="m in ticks" :key="`t${m}`" :x="x(m)" :y="bottom + 16" class="tick" :text-anchor="m === ticks.at(-1) && x(m) > W - 60 ? 'end' : 'middle'">{{ tickText(m) }}</text>
    <text :x="left - 6" :y="y(max) + 4" class="tick end">{{ number(max, 0) }}</text>
    <text :x="left - 6" :y="y(min) + 4" class="tick end">{{ number(min, 0) }}</text>
    <g v-for="r in refs ?? []" :key="r.label">
      <line :x1="left" :x2="W - right" :y1="y(r.value)" :y2="y(r.value)" class="ref"/>
      <text :x="r.end ? W - right - 6 : left + 6" :y="y(r.value) - 4" class="ref-label" :text-anchor="r.end ? 'end' : 'start'">{{ r.label }}</text>
    </g>
    <path :d="path" class="line" :style="{ stroke: color }"/>
    <line v-if="cursor !== undefined" :x1="x(cursor)" :x2="x(cursor)" :y1="y0 - 4" :y2="bottom" class="cursor"/>
  </svg>
</template>

<style scoped>
.chart { width: 100%; height: auto; display: block; }
.title { font-size: 12.5px; font-weight: 650; fill: var(--ink); }
.now { font-size: 12.5px; font-weight: 650; text-anchor: end; fill: var(--ink); font-variant-numeric: tabular-nums; }
.grid line { stroke: var(--line); }
.grid .axis { stroke: var(--line-strong); }
.tick { font-size: 10.5px; fill: var(--dim); font-variant-numeric: tabular-nums; }
.tick.end { text-anchor: end; }
.band { fill: var(--danger); opacity: .07; }
.ref { stroke: var(--dim); stroke-dasharray: 4 4; stroke-width: 1; }
.ref-label { font-size: 10.5px; fill: var(--dim); paint-order: stroke; stroke: var(--panel); stroke-width: 3px; }
.line { fill: none; stroke-width: 2.2; stroke-linejoin: round; }
.cursor { stroke: var(--ink); stroke-width: 1.2; }
</style>
