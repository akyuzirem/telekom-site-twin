# Kodlama ajanları için kurallar

Bu dosya Codex, Claude ve benzeri ajanların bu depoda nasıl çalışacağını anlatır. Projenin ne yaptığı için önce [README.md](README.md), neden böyle kurulduğu ve sırada ne olduğu için [docs/kurgu.md](docs/kurgu.md) dosyasını okuyun.

## Proje

Öğrenme odaklı, genel bir telekom saha enerji ikizi: Vue 3.5 + TypeScript, Vite 6. Saha SVG ile 2D çizilir; hibrit sahanın ayrıca three.js ile 3B sahnesi vardır. Testler Playwright test koşucusuyla yazılmış mantık testleridir, tarayıcı açmaz. Mimari ve araçlar bess-twin ile aynıdır; bir değişiklik iki projede de geçerli olmalıysa önce oradaki karşılığına bakın.

## Kontrol komutları

Bir değişikliği bitmiş saymadan önce çalıştırın:

```
npm install
npx vue-tsc --noEmit     # tip kontrolü
npx playwright test      # testler
npx biome ci .           # lint
npx vite build           # derleme
```

Depo sahibinin bilgisayarında Windows Smart App Control `biome.exe` dosyasını engelleyebilir; lint her gönderimde GitHub Actions'ta çalışır. Güvenlik ayarlarını kapatmayı önermeyin.

## Katman kuralı

| Katman | Alabileceği katmanlar |
|---|---|
| 1-equipment | yok |
| 2-site | yok |
| 3-calc | 1 |
| 4-scene | 1, 3 |
| 5-knowledge | 1, 3 |

- Başka bir katmandan yalnız o katmanın `index.ts` dosyası üzerinden içe aktarın. `.vue` bileşenleri katman `index.ts` dosyasından dışa aktarılabilir; testler ise `.vue` içeren bir index'i değil, `.ts` dosyasını doğrudan içe aktarır.
- `tests/layers.spec.ts` kuralı denetler.
- `src/app` yalnız bağımsız uygulamanın kabuğudur. Katmanlar `src/app` dosyasından içe aktarmaz.

## Model

- Ekipman ve saha parametreleri katman 1'dedir. Hesap katmanındaki model sabitleri (kabin ısıl kütlesi, zarf iletkenliği, LVD-1 eşiği gibi) dosyanın başında adlandırılmış ve yorumlu durur; kod içine çıplak sayı yazmayın.
- Formül kartındaki her formül `3-calc/basics.ts` içinde tek bir fonksiyondur. Ders, test ve simülasyon aynı fonksiyonu kullanır.
- Temsili (kaynağı olmayan) değerleri yorumda "temsili" diye işaretleyin. Model eğitim amaçlıdır; arayüz bunu söyler.

## Dil ve metin

- Arayüz metinleri Türkçe yazılır ve `t('...')` ile sarılır. Sürüm 0.1 yalnız Türkçedir; İngilizce `src/messages.ts` içindeki `EN` nesnesine eklenecektir. Anahtar, koddaki Türkçe metnin birebir aynısıdır.
- Kod yorumları ve test adları İngilizcedir.
- Türkçe yazım: "birkaç", "herhangi", "hiçbir" bitişik yazılır.

## İçerik

- İçerik geneldir. Gerçek bir operatörün, üreticinin adını, logosunu ya da renk düzenini kullanmayın; gerçek bir sahayı anlatmayın.
- Ad, e-posta, bilgisayar yolu, anahtar ya da şifre gibi kişisel ya da gizli bilgileri depoya koymayın.

## 2D sahne (`src/layers/4-scene`)

- Kabloların rengi onu besleyen kaynaktır: şebeke, jeneratör, akü, güneş (`--flow-*`). Yeni bir kaynak eklenirse aynı kuralı izleyin.
- Ekipman tıklaması tek bir dinleyicidedir (`data-part`); yeni ekipman `data-part` ve `tabindex="0"` taşır ve `PartId` türüne eklenir.
- Görsel değişiklikleri tarayıcıda açıp gözle kontrol edin (iPad yatay, 1180 × 820). Testler sahnenin görüntüsünü denetlemez.

## 3B sahne (`src/layers/4-scene`)

- Hangi kablonun aktığı, rengi ve kW'ı yalnız `flows.ts` içindedir. 2D ve 3B sahne bunu kullanır; sahnelerin içine ayrı akış mantığı yazmayın.
- Konumlar, ölçüler ve kablo yolları metre cinsinden `layout3d.ts` içindedir ve testlidir (x doğu, y yukarı, z güney). `models3d.ts` ve `site3d.ts` sayıları oradan alır.
- three.js'i yalnız `SiteScene3D.vue`, `site3d.ts`, `models3d.ts` ve `surfaces3d.ts` içe aktarır; katman index'i 3B bileşeni gecikmeli yükler. Testler bu dört dosyayı içe aktarmaz.
- three.js sürümü ges-twin ve bess-twin ile aynı tutulur.
- `src/layers/2-site/weeks-data.ts` elle değiştirilmez; `npx --yes tsx arastirma/haftalar.ts` yazar.

## Testler

- Her yeni hesap işlevine `tests/<katman no>-<konu>.spec.ts` dosyasında test ekleyin. Formül kartındaki örnekler testlerde birebir yer alır.
- Testler hızlı kalmalı; hepsi birlikte birkaç saniyede biter.

## Git

- `main` dalına doğrudan göndermeyin. Kendi dalınızda çalışın ve pull request açın; birleştirmeyi depo sahibi yapar.
- Commit mesajları Türkçe, kısa bir başlık ve gerekirse madde madde açıklamadır.
- Dosyaları tek tek ekleyin; `git add -A` ya da `git add .` kullanmayın.
- `.env`, anahtar ya da kişisel bilgi içeren dosyaları commit'lemeyin.
