<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import Icon from '../Icon.vue'
import { TEMPLATES, type TemplateId } from '../layers/1-equipment'
import ConceptsView from '../layers/5-knowledge/ConceptsView.vue'
import ExploreView from './ExploreView.vue'
import HybridView from './HybridView.vue'
import OutageView from './OutageView.vue'
import SimulateView from './SimulateView.vue'
import { applyTemplate, focusConcept, openConcept, type Page, page, store } from './store'

const PAGES: { id: Page; title: string; icon: 'tower' | 'sliders' | 'outage' | 'scene' | 'knowledge' }[] = [
  { id: 'kesif', title: 'Keşif', icon: 'tower' },
  { id: 'simulasyon', title: 'Simülasyon', icon: 'sliders' },
  { id: 'kesinti', title: 'Kesinti senaryosu', icon: 'outage' },
  { id: 'hibrit', title: '3B hibrit saha', icon: 'scene' },
  { id: 'kavramlar', title: 'Kavramlar', icon: 'knowledge' },
]
const current = computed(() => PAGES.find((p) => p.id === page.value) ?? PAGES[0])
const pickTemplate = (event: Event) => applyTemplate((event.target as HTMLSelectElement).value as TemplateId)
</script>

<template>
  <div class="app">
    <aside class="side">
      <div class="brand">
        <span class="brand-mark"><Icon name="tower" :size="20"/></span>
        <div><strong>{{ t('Saha ikizi') }}</strong><small>{{ t('Telekom enerji, öğrenerek') }}</small></div>
      </div>
      <div>
        <h2>{{ t('Modlar') }}</h2>
        <nav>
          <button v-for="p in PAGES" type="button" :key="p.id" :aria-current="page === p.id ? 'page' : undefined" @click="page = p.id">
            <Icon :name="p.icon"/>{{ t(p.title) }}
          </button>
          <button type="button" disabled><Icon name="check"/>{{ t('Vaka ve quiz (yakında)') }}</button>
        </nav>
      </div>
      <p class="side-foot">{{ t('Eğitim amaçlı, yaklaşık bir model. Değerler temsilidir; gerçek bir çalışma ürün datasheet\'lerinden yapılır.') }}</p>
    </aside>
    <div class="shell">
      <header class="top">
        <h1>{{ t(current.title) }}</h1>
        <span class="spacer"/>
        <template v-if="page !== 'hibrit'"><label>{{ t('Saha') }}
          <select :value="store.templateId" @change="pickTemplate">
            <option v-for="tpl in TEMPLATES" :key="tpl.id" :value="tpl.id">{{ t(tpl.name) }}</option>
          </select>
        </label>
        <button type="button" class="ghost" @click="applyTemplate(store.templateId)">{{ t('Varsayılana dön') }}</button></template>
      </header>
      <main>
        <ExploreView v-if="page === 'kesif'"/>
        <SimulateView v-else-if="page === 'simulasyon'"/>
        <OutageView v-else-if="page === 'kesinti'"/>
        <HybridView v-else-if="page === 'hibrit'"/>
        <ConceptsView v-else :site="store.site" :focus="focusConcept" @focus="openConcept"/>
      </main>
    </div>
  </div>
</template>
