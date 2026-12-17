import { BATTERIES, type PartId, ratings, type Site } from '../1-equipment'
import { snapshot } from '../3-calc'

// Layer 5 · What each part of the site does, its typical values, what a technician looks at, and its live figures on
// the chosen site. The scene (layer 4) draws the parts; the app joins a tap on a part to its note.

export type PartNote = { id: PartId; name: string; does: string; typical: string; check: string; concepts: string[]; live: (site: Site) => string[] }

const n = (value: number, digits = 1) => value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const PART_NOTES: PartNote[] = [
  {
    id: 'sebeke', name: 'Şebeke', does: 'Sahanın ana enerji kaynağı. AC olarak gelir, sayaçtan geçer, ATS üzerinden sahaya dağılır.',
    typical: '230/400V AC. Kesinti sıklığı bölgeye göre çok değişir: şehirde yılda birkaç kez, kırsalda haftada birkaç kez.',
    check: 'Faz gerilimleri, sayaç, kesinti kayıtları ve süreleri.', concepts: ['enerji-zinciri', 'ats'],
    live: (site) => [site.gridConnected ? 'Bu saha şebekeye bağlı.' : 'Bu sahada şebeke yok: akü, jeneratör ve GES ile yaşıyor.'],
  },
  {
    id: 'ges', name: 'Güneş paneli (GES)', does: 'Gündüz DC enerji üretir, MPPT şarj kontrolcüsüyle -48V baraya bağlanır, önce yükü besler, artanı aküye verir.',
    typical: 'Saha başına birkaç kWp. Üretim sabah 06:00 ile akşam 18:00 arasında, öğlen en yüksek.',
    check: 'Panel kirliliği, gölgelenme, şarj kontrolcüsü alarmları.', concepts: ['hibrit-dongu'],
    live: (site) => [site.pvKWp > 0 ? `${n(site.pvKWp)} kWp panel; öğlen ~${n(site.pvKWp * 0.8)} kW üretir.` : 'Bu sahada GES yok.'],
  },
  {
    id: 'ats', name: 'ATS (otomatik transfer şalteri)', does: 'Yükü şebeke ile jeneratör arasında aktarır. Kesintide birkaç saniye bekleyip jeneratörü çalıştırır, şebeke dönünce kararlılığı izleyip yükü geri verir.',
    typical: 'Çalıştırma gecikmesi saniyeler, geri dönüş 3–5 dk, soğuma birkaç dk.',
    check: 'Zamanlayıcı ayarları, kontaktör durumu, son transfer kayıtları.', concepts: ['ats'],
    live: (site) => [site.generator.installed ? 'Bu sahada jeneratör var; ATS kesintide devreye girer.' : 'Bu sahada jeneratör yok; ATS işlevsiz, otonomi tek savunma.'],
  },
  {
    id: 'jenerator', name: 'Dizel jeneratör', does: 'Uzun kesintide sahayı besler, redresör üzerinden aküyü de şarj eder. Şebekesiz sahada akü döngüsüyle çalışır.',
    typical: '10–30 kVA, cosφ 0,8. İdeal yük %50–80; %30 altı uzun süre zararlı.',
    check: 'Yakıt seviyesi, marş aküsü, çalışma saati, son bakım, yağ ve soğutma suyu.', concepts: ['jenerator-yuk', 'hibrit-dongu', 'ats'],
    live: (site) => {
      if (!site.generator.installed) return ['Bu sahada jeneratör yok.']
      const s = snapshot(site, 30)
      return [`${site.generator.kva} kVA (~${n(site.generator.kva * 0.8)} kW).`, `Normal yükte %${n(s.generatorLoadShareSteady * 100, 0)}, şarj ederken %${n(s.generatorLoadShareCharging * 100, 0)} yük.`]
    },
  },
  {
    id: 'redresor', name: 'Redresör rafı', does: 'AC\'yi -48V DC\'ye çevirir, cihazları besler ve aküyü float şarjda tutar. Kontrolör ölçer, alarm üretir, LVD\'yi yönetir.',
    typical: 'Modüller 2–3 kW, verim %96–98, N+1 yedekli, sıcak değiştirilebilir.',
    check: 'Arızalı modül, float gerilimi, yük akımı, kontrolör alarmları ve LVD ayarları.', concepts: ['redresor', 'eksi-48v', 'lvd'],
    live: (site) => {
      const s = snapshot(site, 25)
      return [`${site.rectifier.modules} modül, N+1 ile ${n(s.rectifierKW)} kW kullanılabilir.`, `Yük payı %${n(s.rectifierLoadShare * 100, 0)}, verim %${n(s.rectifierEfficiency * 100)}.`]
    },
  },
  {
    id: 'aku', name: 'Akü grubu', does: 'Baraya paralel bağlı bekler. Şebeke varken float şarjda dolu kalır, kesintide yükü kesintisiz devralır.',
    typical: '48V × 100–400 Ah; 1–4 paralel dizi. VRLA ya da LFP.',
    check: 'Dizi gerilimleri, sıcaklık, yaş, son deşarj testi; LFP\'de BMS alarmları.', concepts: ['otonomi', 'seri-paralel', 'vrla-lfp', 'sicaklik-omur', 'dod-soc'],
    live: (site) => {
      const r = ratings(site)
      const s = snapshot(site, 25)
      return [`${BATTERIES[site.battery.chemistry].name}, ${site.battery.strings} × ${site.battery.ahPerString} Ah = ${n(r.nameplateKWh)} kWh.`, `Sağlık %${n(site.battery.soh * 100, 0)}; otonomi ~${n(s.autonomyH)} saat.`]
    },
  },
  {
    id: 'klima', name: 'Soğutma', does: 'Kabindeki ısıyı dışarı atar. Dışarısı soğuksa eşanjör fanları, sıcaksa klima kompresörü çalışır.',
    typical: 'Klima COP 2,5–3,5; eşanjör 60–200 W/K; fanlar birkaç yüz W.',
    check: 'Kabin sıcaklığı, filtre ve eşanjör temizliği, ayar noktası, klima alarmları.', concepts: ['free-cooling', 'isil-ohm', 'sicaklik-omur'],
    live: (site) => {
      const s = snapshot(site, 30)
      const mode = s.cooling.mode === 'esanjor' ? 'eşanjör' : s.cooling.mode === 'klima' ? 'klima' : 'yetersiz soğutma'
      return [`30°C dış havada: ${mode}, kabin ~${n(s.cooling.cabinC)}°C.`, `Soğutma elektriği ~${n(s.cooling.coolingKW * 1000, 0)} W.`]
    },
  },
  {
    id: 'kabin', name: 'Telekom kabini', does: 'BBU ve iletim cihazlarını barındırır. Cihazların ısısı kabinde kalır.',
    typical: 'Cihazlar 45–55°C\'ye kadar çalışır; kabindeki en hassas parça aküdür.',
    check: 'Kapı alarmı, kabin sıcaklığı, kablolama ve topraklama.', concepts: ['enerji-zinciri', 'isil-ohm'],
    live: (site) => [`Kabine düşen ısı: ~${n(site.dcLoadKW * site.cabinHeatShare * 1000, 0)} W cihaz + redresör kaybı + güneş.`],
  },
  {
    id: 'kule', name: 'Kule ve radyolar', does: 'RRU/AAU radyolar kulede antenlerin yanında durur, -48V DC ile beslenir ve sahanın en büyük yüküdür.',
    typical: 'Yükün çoğu radyolarda; 5G AAU\'lar kW mertebesinde çeker. Uzak radyolarda DC booster kablo kaybını azaltır.',
    check: 'Radyo alarmları, DC kablo gerilim düşümü, yıldırımdan korunma.', concepts: ['eksi-48v', 'enerji-zinciri'],
    live: (site) => [`Toplam DC yük ${n(site.dcLoadKW)} kW; yaklaşık %${n((1 - site.cabinHeatShare) * 100, 0)}'ı kuledeki radyolarda.`],
  },
]

export const partNote = (id: PartId) => PART_NOTES.find((p) => p.id === id)
