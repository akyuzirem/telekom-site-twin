# telekom-site-twin

Öğrenme odaklı bir telekom saha enerji ikizi. Bir baz istasyonunun güç sistemini (şebeke, ATS, jeneratör, redresör, -48V DC bara, akü, soğutma, yükler) canlı bir 2D sahada gösterir; parametreleri değiştirince sonuçları anında hesaplar ve bir kesintiyi dakika dakika oynatır.

Tek başına çalışan bir web uygulaması olarak açılır; katmanları başka bir uygulama da kendi içine alabilir. [bess-twin](https://github.com/akyuzirem/bess-twin) ve ges-twin ile aynı mimariyi, araçları ve tasarım değişkenlerini kullanır.

İçerik geneldir: değerler ve saha şablonları eğitim amaçlı ve temsilidir. Herhangi bir operatörü, üreticiyi ya da gerçek bir sahayı anlatmaz. Model yaklaşıktır; gerçek bir çalışma ürün datasheet'leriyle yapılır.

## Modlar

| Mod | Ne yapar |
|---|---|
| **Keşif** | Saha normal bir günde çalışırken çizilir. Bir ekipmana dokununca ne işe yaradığı, tipik değerleri, sahada neye bakıldığı ve bu sahadaki canlı değerleri açılır; ilgili kavramlara bağlantı verir. |
| **Simülasyon** | Yük, akü (VRLA/LFP, Ah, dizi, sağlık), redresör modülleri, soğutma (klima, eşanjör, hibrit; kapasite, W/K, ayar noktası), jeneratör, güneş paneli ve koşullar (iklim, ay, saat, şebeke kalitesi) değiştirilir. Otonomi, kabin sıcaklığı, akü ömrü, soğutma elektriği, AC yük ve jeneratör yükü anında hesaplanır; uyarılar ilgili kavramı açar. |
| **Kesinti senaryosu** | Şebekeli sahada bir kesinti oynatılır: akü devralır, ATS bekler, jeneratör çalışır (ya da arızalı yapılırsa çalışmaz), LVD kademeleri, kabin ısınması ve şebeke dönüşü. Şebekesiz sahada günlerce jeneratör–akü döngüsü (%30 çalıştır, %90 durdur) ve güneş katkısı izlenir. SoC, kabin sıcaklığı ve jeneratör yükü grafikleri ile olay kaydı oynatmayla birlikte ilerler. |
| **Kavramlar** | 14 kavram: tanım, formül, seçili sahada hesaplanmış örnek ve saha teknisyeni, enerji mühendisi, NOC operatörü ve planlama gözünden notlar. Altında Türkçe–İngilizce sözlük. |
| Vaka ve quiz | Sonraki sürüm: bkz. [docs/kurgu.md](docs/kurgu.md). |

## Katmanlar

| # | Klasör | Ne yapar |
|---|--------|----------|
| 1 | `src/layers/1-equipment` | **Ekipman.** Akü modelleri (VRLA, LFP: hücre gerilimi, float/LVD, kullanılabilir DoD, verim, çevrim ve takvim ömrü, sıcaklıkla yarılanma, şarj hızı, 0°C şarj sınırı), redresör modülü ve verim eğrisi, jeneratör boyutları ve yakıt eğrisi, soğutma tipleri. Saha tanımı (`site.ts`) ve üç şablon: şehir makro, kırsal, şebekesiz hibrit. N+1 redresör ve akü etiket değerleri. |
| 2 | `src/layers/2-site` | **Saha koşulları.** Dört iklim bölgesi (aylık ve saatlik dış sıcaklık), üç şebeke kalitesi (yıllık kesinti sayısı ve ortalama süre). Değerler temsilidir. |
| 3 | `src/layers/3-calc` | **Hesap.** Formül kartı (`basics.ts`): enerji, seri/paralel, otonomi, verim, kVA, ısıl Ohm kanunu, gerekli W/K, COP, VRLA sıcaklık kuralı, çevrim ömrü, jeneratör yükü, yakıt. Anlık durum (`steady.ts`): soğutma modu ve kabin sıcaklığı, redresör kaybı, otonomi (kâğıttaki ve gerçek), şarj anındaki kVA, akü ömrü ve uyarılar. Zamanlı simülasyon (`sim.ts`): 30 saniyelik adımlarla SoC, ATS zamanlayıcıları, jeneratör durum makinesi (çalışıyor, soğuyor, arızalı), iki kademeli LVD, CC-CV şarj, güneş, kabin ısıl kütlesi, yakıt ve olay kaydı. |
| 4 | `src/layers/4-scene` | **2D saha.** İkonlu saha çizimi (`SiteScene.vue`): her kablo onu besleyen kaynağın renginde akar (şebeke, jeneratör, akü, güneş), ekipmanlar duruma göre değişir (ATS kolu, jeneratör lambası ve dumanı, klima fanı, akü doluluğu, kabin sıcaklığı), dokunulan ekipman seçilir. Zaman grafiği (`TimeChart.vue`). |
| 5 | `src/layers/5-knowledge` | **Bilgi.** Kavramlar (`concepts.ts`), ekipman notları (`parts.ts`), sözlük (`glossary.ts`) ve kavram sayfası (`ConceptsView.vue`). |

`src/app` yalnız bağımsız uygulamanın kabuğudur (sayfalar, paylaşılan durum, tarayıcıda kayıt). `src/i18n.ts`, `src/messages.ts`, `src/format.ts` ve `src/Icon.vue` bütün katmanların ortak yardımcılarıdır.

### Bağımlılık kuralı

Bir katman yalnız kendinden alttaki katmanlardan alır: 3 → 1; 4 → 1, 3; 5 → 1, 3. Hesap katmanı koşulları (dış sıcaklık) düz sayı ya da fonksiyon olarak alır, katman 2'ye bağlı değildir. Başka bir katmandan yalnız o katmanın `index.ts` dosyası üzerinden içe aktarılır. Kural `tests/layers.spec.ts` ile denetlenir.

## Çalıştırma

Node 20 ya da üstü gerekir.

```
npm install
npm run dev        # geliştirme sunucusu
npm run build      # tip kontrolü ve dist/ çıktısı
npm test           # mantık testleri (Playwright test koşucusu, tarayıcı açmaz)
npm run check      # lint + tip kontrolü + testler
```

Her gönderimde `.github/workflows/check.yml` lint, tip kontrolü, testler ve derlemeyi çalıştırır.

### iPad'de açmak (GitHub Pages)

`main` dalına her gönderimde `.github/workflows/pages.yml` uygulamayı GitHub Pages'e yayınlar. Bir kez ayarlamak gerekir: depo **Settings → Pages → Source: GitHub Actions**. Sonra uygulama `https://akyuzirem.github.io/telekom-site-twin/` adresinde açılır. Safari'de Paylaş → Ana Ekrana Ekle ile uygulama gibi kullanılabilir.

## Başka bir uygulamada kullanmak

Katmanlar Vue 3 dışında bir şeye bağlı değildir. bess-twin'deki gibi kopyalanarak (vendoring) kullanılır:

1. `src/layers`, `src/i18n.ts`, `src/messages.ts`, `src/format.ts` ve `src/Icon.vue` dosyalarını uygulamada tek bir klasöre kopyalayın (ör. `vendor/telekom-site-twin/`).
2. Gerekeni katmanın `index.ts` dosyasından alın:

   ```ts
   import { templateById } from './vendor/telekom-site-twin/layers/1-equipment'
   import { simulate, snapshot } from './vendor/telekom-site-twin/layers/3-calc'
   import { SiteScene, steadyScene } from './vendor/telekom-site-twin/layers/4-scene'
   ```

3. `SiteScene`'e `site` (saha tanımı) ve `state` (anlık durum: `steadyScene(...)` ya da simülasyonun bir örneği) verin; `select` olayı dokunulan ekipmanı bildirir.
4. Renkler CSS değişkenlerinden gelir (`--ink`, `--accent`, `--line`…, `--flow-*`, `--equip-*`); bunlar ana uygulamadan verilir.

## İleride

- Vaka ve quiz modu: arızalı saha vakaları (kök neden bulma), rehberli dersler, rastgele sayılarla formül alıştırması, ilerleme takibi.
- İngilizce çeviriler (`src/messages.ts`).
- Hibrit sahadaki GES ve akünün ges-twin ve bess-twin modellerine bağlanması.

Ayrıntılar ve gerekçeler: [docs/kurgu.md](docs/kurgu.md).
