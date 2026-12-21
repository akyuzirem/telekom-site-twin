// Layer 4 · Scene: the public face of the layer.
import { defineAsyncComponent } from 'vue'

export { default as SiteScene } from './SiteScene.vue'
export { default as TimeChart } from './TimeChart.vue'
/** The 3D site comes with three.js; it loads only when a page shows it. */
export const SiteScene3D = defineAsyncComponent(() => import('./SiteScene3D.vue'))
export { type FlowSource, flows, pvUsedKW } from './flows'
export * from './state'
