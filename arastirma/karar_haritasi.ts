// The decision map: one picture of what each measure does to the chance an outage takes a site down.
// Reads the saved study results and writes an SVG, then a PNG at twice the size for sharing.
// Run with: npx --yes tsx arastirma/karar_haritasi.ts (set CHROMIUM_PATH to use a browser other than Playwright's own).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { STATIONS } from './ortak'

type Shed = { station: string; layout: string; policy: string; yearLossAnnounced: number }
type Study = { station: string; layout: string; chemistry: string; lossAnnounced: number }
const read = <T>(file: string): T[] => JSON.parse(readFileSync(new URL(`./sonuc/${file}`, import.meta.url), 'utf8')).results

const shed = read<Shed>('yuk_ayirma.json')
const study = read<Study>('calisma.json')
const fromShed = (layout: string, policy: string) => (station: string) =>
  shed.find((r) => r.station === station && r.layout === layout && r.policy === policy)?.yearLossAnnounced
const fromStudy = (layout: string, chemistry: string) => (station: string) =>
  study.find((r) => r.station === station && r.layout === layout && r.chemistry === chemistry)?.lossAnnounced

const KLIMA = 'Yalnız klima'
const HIBRIT = 'Klima + DC eşanjör'
const NOW = 'Yalnız LVD-1 (bugünkü)'
const EARLY = 'Kesinti başlar başlamaz'
// Exchanger-only cabins are left out: in hot months they are over 45 °C before any outage, which this measure hides.
const ROWS = [
  { label: 'Bugünkü düzen: klima + VRLA akü', cost: 'Karşılaştırma noktası', value: fromShed(KLIMA, NOW) },
  { label: 'Aküyü LFP yap', cost: 'Akü yatırımı', value: fromStudy(KLIMA, 'lfp') },
  { label: 'Kesinti başında yük ayır', cost: 'Kesintide temel hizmet', value: fromShed(KLIMA, EARLY) },
  { label: 'Aküden beslenen DC fan ekle', cost: 'Eşanjör + fan', value: fromShed(HIBRIT, NOW) },
  { label: 'DC fan + LFP akü', cost: 'Eşanjör + akü yatırımı', value: fromStudy(HIBRIT, 'lfp') },
  { label: 'DC fan + kesinti başında yük ayır', cost: 'Eşanjör, temel hizmet', value: fromShed(HIBRIT, EARLY) },
]

// Sequential blue ramp (light = low chance, dark = high), steps 100…650 of the reference palette.
const RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96']
const LOW = 0.2
const HIGH = 0.45
const step = (v: number) => Math.round(Math.min(1, Math.max(0, (v - LOW) / (HIGH - LOW))) * (RAMP.length - 1))
const INK = '#191919'
const INK2 = '#666666'
const FONT = 'system-ui, -apple-system, "Segoe UI", "DejaVu Sans", sans-serif'

const W = 1200
const LEFT = 40
const LABEL_W = 310
const CELL_W = 150
const CELL_H = 62
const GAP = 2
const COST_X = LEFT + LABEL_W + STATIONS.length * (CELL_W + GAP) + 20
const TOP = 190
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const text = (x: number, y: number, s: string, size: number, fill = INK, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`

const parts: string[] = []
parts.push(text(LEFT, 58, 'Sıcak telekom kabininde kesinti dayanımını akü değil, soğutma belirliyor', 30, INK, 'font-weight="700"'))
parts.push(text(LEFT, 96, 'Ortalama süreli bildirimli bir elektrik kesintisinin (3,6 saat) sahayı servis dışı bırakma olasılığı', 19, INK2))
parts.push(text(LEFT, 122, '2024 boyunca her 3 saatte başlayan bir kesinti, gerçek saatlik hava sıcaklığıyla; kırsal saha, 3 kW DC yük, 2×200 Ah akü, jeneratör yok', 16, INK2))

STATIONS.forEach((st, i) => {
  parts.push(text(LEFT + LABEL_W + i * (CELL_W + GAP) + CELL_W / 2, TOP - 16, st.name, 18, INK, 'text-anchor="middle" font-weight="600"'))
})
parts.push(text(COST_X, TOP - 16, 'Bedeli', 18, INK2, 'font-weight="600"'))

ROWS.forEach((row, r) => {
  const y = TOP + r * (CELL_H + GAP)
  const mid = y + CELL_H / 2 + 6
  parts.push(text(LEFT, mid, row.label, 18, INK, r === 0 ? 'font-weight="600"' : ''))
  STATIONS.forEach((st, i) => {
    const v = row.value(st.name)
    if (v === undefined) throw new Error(`no value: ${row.label} ${st.name}`)
    const s = step(v)
    const x = LEFT + LABEL_W + i * (CELL_W + GAP)
    parts.push(`<rect x="${x}" y="${y}" width="${CELL_W}" height="${CELL_H}" rx="4" fill="${RAMP[s]}"/>`)
    parts.push(text(x + CELL_W / 2, mid + 2, `%${Math.round(v * 100)}`, 22, s >= 7 ? '#ffffff' : INK, 'text-anchor="middle" font-weight="600"'))
  })
  parts.push(text(COST_X, mid, row.cost, 16, INK2))
})

// Scale key under the grid.
const keyY = TOP + ROWS.length * (CELL_H + GAP) + 34
const keyX = LEFT + LABEL_W
const keyW = 24
RAMP.forEach((c, i) => {
  parts.push(`<rect x="${keyX + i * keyW}" y="${keyY}" width="${keyW - 2}" height="14" rx="2" fill="${c}"/>`)
})
parts.push(text(keyX, keyY + 36, `%${LOW * 100}`, 14, INK2))
parts.push(text(keyX + RAMP.length * keyW - 2, keyY + 36, `%${HIGH * 100} ve üstü`, 14, INK2, 'text-anchor="end"'))
parts.push(text(keyX + RAMP.length * keyW + 16, keyY + 12, 'Koyu renk: kesinti sahayı daha sık düşürüyor', 14, INK2))

const notes = [
  'Klimalı kabinde kesintide klima durur, kabin ısınır; cihazlar 45 °C\'yi (ETSI EN 300 019-1-3, sınıf 3.1 istisnai sınırı) akü bitmeden aşar.',
  'Bu yüzden aküyü büyütmek yetmez; aküden çalışan soğutma ve kritik olmayan yükü ayırmak riski sıcak bölgelerde yaklaşık yarıya indirir.',
]
notes.forEach((n, i) => parts.push(text(LEFT, keyY + 80 + i * 24, n, 15, INK)))
const srcY = keyY + 80 + notes.length * 24 + 26
parts.push(text(LEFT, srcY, 'Kaynak: telekom-site-twin simülasyonu (temsilî saha, gerçek bir tesis değil). Sıcaklık: NOAA ISD 2024. Kesinti süresi: TEDAŞ 2024 Sektör Raporu,', 13, INK2))
parts.push(text(LEFT, srcY + 18, 'bildirimli kesinti ortalaması 721 dk / 3,37; süreler bu ortalama etrafında üstel dağılımlı varsayıldı. Akü sağlığı %90.', 13, INK2))

const H = srcY + 44
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FONT}'>
<rect width="${W}" height="${H}" fill="#ffffff"/>
${parts.join('\n')}
</svg>
`
const svgFile = fileURLToPath(new URL('./grafik/karar_haritasi.svg', import.meta.url))
writeFileSync(svgFile, svg)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: W, height: H } })
await page.goto(`file://${svgFile}`)
await page.locator('svg').screenshot({ path: svgFile.replace(/\.svg$/, '.png') })
await browser.close()
console.log(ROWS.map((r) => `${r.label}: ${STATIONS.map((s) => Math.round((r.value(s.name) ?? 0) * 100)).join(' / ')}`).join('\n'))
