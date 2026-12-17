<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { t } from '../../i18n'
import type { Site } from '../1-equipment'
import { CONCEPTS, type Role, ROLES } from './concepts'
import { GLOSSARY } from './glossary'

// Layer 5 · The concepts, each worked on the chosen site and read through one role's eyes, with the glossary below.
const props = defineProps<{ site: Site; focus?: string | null }>()
defineEmits<{ focus: [id: string] }>()
const role = ref<Role>('muhendis')
const open = ref<string | null>(props.focus ?? null)

async function show(id: string | null | undefined) {
  if (!id) return
  open.value = id
  await nextTick()
  document.getElementById(`kavram-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
watch(() => props.focus, show, { immediate: true })
</script>

<template>
  <section class="page-head">
    <h2>{{ t('Kavramlar') }}</h2>
    <p>{{ t('Her kavramın tanımı, formülü, seçili sahada hesaplanmış örneği ve sahada onunla karşılaşan dört kişinin gözünden notu.') }}</p>
  </section>
  <div class="role-bar">
    <span class="dim">{{ t('Kimin gözünden?') }}</span>
    <fieldset class="segmented" :aria-label="t('Rol')">
      <button v-for="r in ROLES" :key="r.id" type="button" :aria-pressed="role === r.id" @click="role = r.id">{{ t(r.title) }}</button>
    </fieldset>
  </div>
  <div class="concepts">
    <details v-for="c in CONCEPTS" :id="`kavram-${c.id}`" :key="c.id" class="panel concept" :open="open === c.id" @toggle="(e) => { if ((e.target as HTMLDetailsElement).open) open = c.id }">
      <summary>{{ t(c.title) }}</summary>
      <p>{{ t(c.short) }}</p>
      <p v-if="c.formula" class="formula">{{ c.formula }}</p>
      <p v-if="c.example" class="example">{{ c.example(site) }}</p>
      <p class="view"><strong>{{ t(ROLES.find((r) => r.id === role)?.title ?? '') }}:</strong> {{ t(c.views[role]) }}</p>
    </details>
  </div>
  <section class="panel">
    <h3>{{ t('Sözlük') }}</h3>
    <table class="glossary">
      <thead><tr><th>{{ t('Türkçe') }}</th><th>{{ t('İngilizce') }}</th><th>{{ t('Kısa anlamı') }}</th></tr></thead>
      <tbody><tr v-for="term in GLOSSARY" :key="term.tr"><td>{{ term.tr }}</td><td>{{ term.en }}</td><td>{{ t(term.meaning) }}</td></tr></tbody>
    </table>
  </section>
</template>

<style scoped>
.role-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.concepts { display: grid; gap: 10px; }
.concept summary { cursor: pointer; font-size: 14.5px; font-weight: 650; }
.concept[open] { border-color: var(--learn); }
.concept p { margin: 10px 0 0; max-width: 90ch; }
.formula { display: inline-block; padding: 6px 10px; border-radius: 6px; background: var(--learn-tint); color: #6b3507; font-weight: 650; font-variant-numeric: tabular-nums; }
.example { color: var(--accent); }
.view { padding: 8px 10px; border-left: 3px solid var(--learn); background: var(--hover); border-radius: 0 6px 6px 0; }
.glossary { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
.glossary th { text-align: left; color: var(--dim); font-weight: 650; border-bottom: 1px solid var(--line-strong); padding: 6px 8px; }
.glossary td { border-bottom: 1px solid var(--line); padding: 6px 8px; vertical-align: top; }
</style>
