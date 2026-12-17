<script setup lang="ts">
import { computed, ref } from 'vue'
import { number } from '../format'
import { t } from '../i18n'
import Icon from '../Icon.vue'
import { type PartId, templateById } from '../layers/1-equipment'
import { SiteScene, steadyScene } from '../layers/4-scene'
import { conceptById, partNote } from '../layers/5-knowledge'
import { openConcept, outsideC, snap, store } from './store'

// Explore: the site as it runs on a normal day. A tap on a part opens what it does, its typical values, what a
// technician checks and its figures on this site.
const selected = ref<PartId | null>('aku')
const scene = computed(() => steadyScene(store.site, snap.value, store.hour))
const note = computed(() => (selected.value ? partNote(selected.value) : undefined))
const template = computed(() => templateById(store.templateId))
</script>

<template>
  <section class="page-head">
    <h2>{{ t(template.name) }}</h2>
    <p>{{ t(template.summary) }} {{ t('Bir ekipmana dokun: ne işe yaradığını, tipik değerlerini, sahada neye bakıldığını ve bu sahadaki değerlerini gör.') }}</p>
  </section>
  <div class="split">
    <div class="stack">
      <div class="panel"><SiteScene :site="store.site" :state="scene" :selected="selected" @select="selected = $event"/></div>
      <p class="note">{{ t('Dışarısı {c}°C, saat {h}:00 · koşulları Simülasyon sayfasından değiştirebilirsin.', { c: number(outsideC, 0), h: store.hour }) }}</p>
    </div>
    <aside v-if="note" class="panel part-card">
      <h3>{{ t(note.name) }}</h3>
      <p>{{ t(note.does) }}</p>
      <dl>
        <dt>{{ t('Tipik değerler') }}</dt><dd>{{ t(note.typical) }}</dd>
        <dt>{{ t('Sahada neye bakılır') }}</dt><dd>{{ t(note.check) }}</dd>
        <dt>{{ t('Bu sahada') }}</dt><dd><ul><li v-for="line in note.live(store.site)" :key="line">{{ line }}</li></ul></dd>
      </dl>
      <div class="tags">
        <button v-for="id in note.concepts" type="button" :key="id" class="tag" @click="openConcept(id)"><Icon name="knowledge" :size="13"/>{{ t(conceptById(id)?.title ?? id) }}</button>
      </div>
    </aside>
    <aside v-else class="panel"><p class="dim">{{ t('Bir ekipmana dokun.') }}</p></aside>
  </div>
</template>

<style scoped>
.part-card p { margin: 0 0 10px; }
.part-card dl { margin: 0 0 12px; }
.part-card dt { margin-top: 10px; color: var(--learn); font-size: var(--text-xs); font-weight: 650; text-transform: uppercase; letter-spacing: .06em; }
.part-card dd { margin: 3px 0 0; }
.part-card ul { margin: 0; padding-left: 18px; }
</style>
