# Araştırma: Kesintide soğutmayı kim besler?

**Telekom sahalarında akü otonomisi ile ısıl dayanım arasındaki denge**

> Durum: çerçeve, ilk hesap ve ikizle yapılan ilk karşılaştırma (Aralık 2026). Neyin neden yapıldığı [gunluk.md](gunluk.md) dosyasında adım adım anlatılır.

## Soru

Şebeke kesildiğinde saha aküsü hem telekom yükünü hem de soğutmayı taşımak zorundadır.

- Soğutmayı aküden beslemek otonomiyi kısaltır.
- Soğutmayı kapatmak kabini ısıtır. Cihazlar sıcaklık sınırında kapanır, akü sıcakta yıpranır.

Bu çalışma iki soruya cevap arar. Hangi iklimde, hangi kesinti süresinde, hangi soğutma ve akü düzeni sahayı en uzun ayakta tutar? Akü boyutu yalnız telekom yüküne göre değil, ısıl dayanımla birlikte hesaplanırsa sonuç nasıl değişir?

## Neden gerçek bir sorun

| Bulgu | Kaynak türü |
|---|---|
| 6 Şubat 2023 depremlerinde mobil iletişim kesintisinin ana nedeni enerji kesintisiydi. Akülerin 2–8 saatte boşaldığı, jeneratörlere birkaç saatte bir yakıt taşımak gerektiği bildirildi. | Basın, BTK açıklamaları |
| Veri merkezlerinde ciddi kesintilerin en büyük nedeni güç sorunları: 2024 için %54, 2025 için %45. | Uptime Institute yıllık kesinti analizleri (basın özetleri) |
| Kesintide klima durur, cihazlar aküden çalışmaya devam eder ve kabin ısınır. Klasik bir kabinde ısıl kapanmaya kadar geçen süre için "yaklaşık 20 dakika ile 1 saat" deniyor. | ABD patent belgeleri (ölçüm değil, iddia) |
| VRLA akü ömrü 25 °C'nin üstünde her ~8 °C'de yarıya iner (kural). | Üretici SSS, IEEE 450/1187 atıfları (birincil metin doğrulanacak) |
| Operatörler bu soruna yatırım yapıyor: baz istasyonlarında serbest soğutma (free cooling), güneş ve hibrit sistemler. | Operatör sürdürülebilirlik sayfaları, GSMA vaka çalışmaları |
| Veri merkezinde chiller'ın yeniden başlaması 4–15 dakika sürebiliyor. Yüksek yoğunluklu salonlarda sıcaklık dakikada birkaç derece artabiliyor. | Üretici teknik notları (karşılaştırılabilir değil) |

## Veri

| Veri | Kaynak | Durum |
|---|---|---|
| Saatlik dış sıcaklık, Türkiye istasyonları | NOAA ISD-lite (AWS açık veri, `noaa-isd-pds`) | ✅ Erişildi: 2024, Antalya, Diyarbakır, Ankara, Erzurum |
| Türkiye geneli kesinti süresi ve sıklığı (OKSÜRE/SAIDI, OKSIK/SAIFI), 2024 | TEDAŞ 2024 Dağıtım Sektörü Raporu, Şekil 13–16 | ✅ Bildirimsiz 1099 dk/yıl, 17,8 kesinti/yıl; bildirimli 721 dk/yıl, 3,37 kesinti/yıl |
| Dağıtım bölgesi bazında kesinti | [ELDER Elektrik Dağıtım Sektör Raporu 2024](https://elder.org.tr/storage/reports/elder-2024-yili-sektor-raporu.pdf), s. 13–14 | ✅ Okundu, `ortak.ts` içinde `REGION_OUTAGES` |
| Cihaz çalışma sıcaklığı sınıfları | ETSI EN 300 019-1-3 V2.4.1, Tablo 1 | ✅ Sınıf 3.1 normal +5…+40 °C; soğutma arızasından sonraki "istisnai" durumda (3.1E) −5…+45 °C |
| Kabin ısıl parametreleri | Petraglia vd., *Energy* 89 (2015) 75–83 | ✅ Duvar 30 m² × 0,7 W/m²K ≈ 21 W/K; ısıl kütle ≈ 600 kg hava eşdeğeri. İkizdeki 20 W/K ve 600 kJ/K ile uyumlu. |
| Kabin ve akü modeli | telekom-site-twin (bu depo), bess-twin (LFP hücre ve yaşlanma) | ✅ |

## Yöntem (plan)

1. **Isıl model:** Kabin tek ısıl kütledir (bu depodaki model). Hesap gerçek saatlik dış sıcaklıkla yapılır, güneş kazancı saate göre değişir.
2. **Senaryolar:** Soğutma düzenleri şunlardır: hiçbiri, DC eşanjör, klima ve DC eşanjör aküden, klima jeneratörle. Akü kimyası VRLA ya da LFP olabilir. Yük ayırma (LVD) kademeleri de hesaba girer.
3. **Monte Carlo:** Kesintinin başladığı an yılın bütün saatlerinden, süresi bölgesel kesinti istatistiklerinden örneklenir.
4. **Çıktılar:**
   - Kesinti süresi × dış sıcaklık karar haritası: hangi düzen kazanıyor?
   - Isıl dayanımı da hesaba katan akü boyutu.
   - Sıcaklığın akü ömrüne maliyeti.
5. **Veri merkezine taşıma:** Aynı denge UPS, chiller'ın yeniden başlaması ve kabin yoğunluğuyla kurulur.

## İlk hesap (ön sonuç)

[`ilk_hesap.py`](ilk_hesap.py) dosyası jeneratörsüz bir kesintide kabinin 45 °C'ye ne zaman ulaştığını hesaplar. Kesinti 2024'ün her 3 saatinde bir başlatılır. Dış sıcaklık gerçektir, saha "kırsal" şablonudur.

| Şehir | Soğutma | 45 °C'ye kadar (temmuz medyanı) | Temmuzda 4 saat içinde sınırı aşan kesinti payı |
|---|---|---|---|
| Antalya | yok | 2,3 sa | %100 |
| Antalya | DC eşanjör | 4,1 sa | %47 |
| Diyarbakır | yok | 2,2 sa | %100 |
| Diyarbakır | DC eşanjör | 3,5 sa | %55 |
| Ankara | DC eşanjör | 11,4 sa | %19 |
| Erzurum | DC eşanjör | 12 sa üstü | %0 |

**Okuma:**
- Fanı akünün beslediği bir eşanjör, kapalı kabine göre dayanımı saatlerce uzatır.
- Sıcak bölgelerde temmuzda bu bile yetmez: kesintilerin yaklaşık yarısında kabin, 4 saatlik bir akü bitmeden ısıl sınıra ulaşır.
- Yani sıcak bölgelerde sahayı akü değil sıcaklık düşürüyor olabilir.

**Sınırlılıklar:**
- Kabin ısıl kütlesi ve zarf iletkenliği yayımlanmış ve ölçümle doğrulanmış bir modelle uyumlu, ama tek bir sahaya aittir. Cihaz ısısı temsilîdir.
- 45 °C, ETSI'nin soğutma arızası sonrası için verdiği istisnai üst sınırdır. Gerçek cihazın kapanma sıcaklığı üreticiye göre değişir.
- Otonomi sabit 4 saat alındı; eşanjör fanının aküden çektiği enerji henüz hesaba katılmadı.
- Ölçümle doğrulanmadı.

## Isı mı, akü mü? (ikizin kendi simülasyonuyla)

[`calisma.ts`](calisma.ts) betiği bu deponun zamanlı simülasyonunu (`simulate`) gerçek 2024 saatlik sıcaklıklarla çalıştırır.

- **Saha:** kırsal şablon; 3 kW DC yük, 2 × 200 Ah dizi, sağlık %90, jeneratör yok.
- **Kesinti:** 2024 boyunca her 3 saatte bir başlatılır ve 12 saat izlenir.
- **Kaydedilenler:** kabinin ETSI 45 °C sınırını geçtiği an (`overheatMin`) ve akünün LVD-2'ye indiği an (`siteDownMin`).
- **Kesinti olasılıkları:** TEDAŞ 2024 ortalamaları kullanıldı. Bildirimsiz kesinti ortalama 62 dk, bildirimli kesinti ortalama 214 dk. Sürelerin üstel dağıldığı varsayıldı.
- **Çıktı:** [`sonuc/calisma.json`](sonuc/calisma.json). Sayılar, ayrılan yükün kabini ısıtmayı bıraktığı düzeltmeden sonraki değerlerdir (bkz. günlük, adım 7).

| Soğutma | Akü | Temmuzda sahayı ilk düşüren ısı (Antalya / Diyarbakır / Ankara / Erzurum) | Temmuz medyanı, saat (Antalya) | Ortalama bildirimli kesinti servis kaybettirir (Antalya) |
|---|---|---|---|---|
| Yalnız klima | VRLA | %100 / %100 / %100 / %96 | 2,5 | %43 |
| Yalnız klima | LFP | %100 / %100 / %100 / %100 | 2,5 | %44 |
| Klima + DC eşanjör | VRLA | %29 / %40 / %4 / %0 | 4,2 | %32 |
| Klima + DC eşanjör | LFP | %39 / %48 / %11 / %0 | 5,1 | %26 |
| Yalnız DC eşanjör | VRLA | Temmuz saatlerinin %57'sinde kabin kesintiden önce zaten 45 °C'nin üstünde (Diyarbakır %61, Ankara %25) | – | – |

**Bulgular:**

1. **Yalnız klimalı kabinde aküyü büyütmek neredeyse hiçbir şey değiştirmiyor.** VRLA ile LFP temmuzda aynı medyan süreyi veriyor, çünkü sahayı ısı düşürüyor: temmuzda Antalya, Diyarbakır ve Ankara'da kesintilerin hepsinde, Erzurum'da %96'sında. Yıl boyunca bakıldığında Erzurum'da bile kesintilerin %51–69'unda böyle. Kapalı ve iyi yalıtılmış bir kabin, kendi cihaz ısısıyla 2–4 saatte sınıra ulaşıyor.
2. **Aküden beslenen 150 W'lık bir DC eşanjör fanı tabloyu değiştiriyor.** Serin şehirlerde sahayı yeniden akü sınırlıyor. Sıcak şehirlerde temmuzda kesintilerin üçte biri ile yarısında yine ısı önce geliyor.
3. **LFP'nin fazladan enerjisi ancak ısı bağlayıcı değilse işe yarıyor.** Sıcak şehirlerde, temmuzda LFP ile ısının önce geldiği kesintilerin payı artıyor. Yani akü büyüdükçe darboğaz soğutmaya kayıyor.
4. **Yalnız eşanjörlü kabin sıcak iklimde bir tasarım sorunu.** Kabin kesinti olmadan da sınırın üstünde kalıyor.
5. **Jeneratörsüz bir sahaya ortalama bir bildirimli kesinti gelirse,** soğutma düzenine göre %24–44 olasılıkla servis kesiliyor. Bildirimsiz kesintide bu olasılık %1–6. Bildirimli kesinti önceden bilindiği için gerçekte jeneratör götürülebilir; bu sayılar "hiçbir şey yapılmazsa" durumunu gösteriyor.

**Sınırlılıklar:**
- Tek saha şablonu ve tek ısıl kütleli kabin modeli kullanıldı.
- 45 °C'de cihazın kapandığı varsayılmadı; sınırın aşıldığı an "servis riski" olarak sayıldı.
- Kesinti sürelerinin dağılımı varsayım; TEDAŞ raporunda yalnız ortalamalar var.
- Akü sıcaklıkla yıpranması bu bölümde yok; aşağıdaki "Akü ömrü ve soğutma enerjisi" bölümüne bakın.

## Yük ayırma: aküye dokunmadan dayanımı uzatmak

[`yuk_ayirma.ts`](yuk_ayirma.ts) betiği aynı yılın kesintilerini VRLA aküyle ve üç yük ayırma politikasıyla tekrarlar. Kırsal şablonda kritik olmayan yük, DC yükün %30'udur (temsilî). Ayrılan cihaz artık kabini ısıtmaz. Çıktı: [`sonuc/yuk_ayirma.json`](sonuc/yuk_ayirma.json).

| Soğutma | Politika | Temmuzda sahanın tümden kaybına kadar (medyan, saat; Antalya / Erzurum) | Temmuzda tam hizmet süresi (medyan, saat) | Temmuzda ortalama bildirimli kesinti servis kaybettirir (Antalya) |
|---|---|---|---|---|
| Yalnız klima | Yalnız LVD-1 (bugünkü) | 2,5 / 3,1 | 2,5 | %50 |
| Yalnız klima | Kabin 40 °C olunca | 2,9 / 3,8 | 1,9 | %46 |
| Yalnız klima | Kesinti başlar başlamaz | 3,6 / 5,2 | 0 | %37 |
| Klima + DC eşanjör | Yalnız LVD-1 (bugünkü) | 4,2 / 4,2 | 3,4 | %36 |
| Klima + DC eşanjör | Kabin 40 °C olunca | 4,4 / 4,2 | 2,4 | %31 |
| Klima + DC eşanjör | Kesinti başlar başlamaz | 5,5 / 5,5 | 0 | %24 |

**Bulgular:**

1. **Kritik olmayan yükü kesintinin başında ayırmak, saha ayakta kalma süresini 1–2 saat uzatıyor.** Hem kabine giren ısı hem de aküden çekilen güç azalıyor. Bunun bedeli, kesinti boyunca yalnızca temel hizmetin verilmesi (örneğin kapasite katmanları kapalı).
2. **Sıcaklığa göre ayırmak bir orta yol.** Tam hizmet 2–3 saat sürüyor, sonra saha temel hizmete iniyor. Kazanç daha küçük: 0–0,7 saat.
3. **En iyi düzen hiç akü yatırımı gerektirmiyor.** Aküden beslenen bir DC fan ile kesinti başında yük ayırma birlikte, temmuzda Antalya'da bildirimli bir kesintinin servis kaybettirme olasılığını %50'den %24'e indiriyor. Yalnız klimalı kabinde aküyü LFP'ye çevirmek ise bu olasılığı neredeyse hiç değiştirmiyor (Antalya, yıl boyunca: VRLA %43, LFP %44).

## Akü ömrü ve soğutma enerjisi: kabin ne kadar sıcak çalışabilir?

Önceki bölümler kesinti anına baktı. Ama kabin sıcaklığı yıl boyunca da bir karar: ayar noktası yükselirse klima daha az çalışır, enerji azalır, buna karşılık akü daha sıcak durur ve daha çabuk yıpranır. Ayrıca kesinti daha sıcak bir kabinle başlar.

[`aku_omru.ts`](aku_omru.ts) betiği 2024'ün her saatini ikizin kararlı durum soğutma hesabıyla (`cooling`) yürütür. Her saat için kabin sıcaklığını ve soğutmanın çektiği enerjiyi bulur. Akü kabin havasının sıcaklığında kabul edilir. Çıktı: [`sonuc/aku_omru.json`](sonuc/aku_omru.json).

Akü ömrü üç yolla hesaplandı:
- **VRLA:** 25 °C üstünde her 10 °C'de ömür yarıya iner (tasarım ömrü 10 yıl, temsilî). Yıpranma saat saat toplanır (`calendarLifeFromTemps`).
- **LFP, telekom ikizinin kuralı:** aynı yöntem, yarılanma aralığı 20 °C, tasarım ömrü 15 yıl.
- **LFP, BESS ikizinin modeli:** bess-twin'deki yarı ampirik takvim yaşlanması. Kayıp √t ile büyür, Arrhenius 50 kJ/mol. Float şarjda akü hep dolu durduğu için yıpranma 1,6 kat sayılır. Ömür sonu %80 kapasite.

**Klima + DC eşanjörlü kabin, ayar noktasına göre (Antalya / Erzurum):**

| Ayar noktası | Soğutma enerjisi (kWh/yıl) | VRLA ömrü (yıl) | LFP ömrü, ikiz kuralı (yıl) | LFP %80'e, BESS modeli (yıl) | Temmuzda ısının önce geldiği kesinti payı, VRLA (Antalya) | Bildirimli kesintinin servis kaybettirme olasılığı, VRLA (Antalya) |
|---|---|---|---|---|---|---|
| 20 °C | 4622 / 3026 | 10 / 10 | 15 / 15 | 96 / 128 | %20 | %31 |
| 25 °C | 4178 / 2531 | 10 / 10 | 15 / 15 | 49 / 78 | %29 | %32 |
| 30 °C | 3536 / 2114 | 7,4 / 8,8 | 12,9 / 14,1 | 27 / 52 | %38 | %32 |
| 35 °C | 2840 / 1771 | 5,8 / 7,9 | 11,5 / 13,5 | 17 / 37 | %41 | %33 |
| Yalnız eşanjör | 1318 / 1318 | 3,8 / 7,1 | 9,6 / 13,0 | 7 / 26 | – | – |

Diyarbakır ve Ankara bu iki şehrin arasında kalıyor (bütün sayılar JSON dosyasında).

**Bulgular:**

1. **Ayar noktasını 25'ten 30 °C'ye çıkarmak soğutma enerjisini dört şehirde de %15–17 azaltıyor** (saha başına yılda 420–640 kWh).
2. **Bunun bedeli VRLA'da 1,2–2,6 yıl akü ömrü.** 10 yıllık akü 7,4–8,8 yılda değişir. 35 °C'de ömür 5,8–7,9 yıla iniyor.
3. **LFP aynı kararı çok daha ucuza taşıyor.** İkizin kuralıyla 30 °C'de 0,9–2,1 yıl kaybediyor. BESS ikizinin modeli ise 30 °C'de bile %80'e inmenin 27–52 yıl sürdüğünü söylüyor, yani takvim yaşlanması 15 yıllık tasarım ömrünün içinde sınır olmuyor. İki model farklı sayı veriyor, ama yönleri aynı: sıcak kabine LFP, VRLA'dan çok daha dayanıklı.
4. **Yüksek ayar noktası kesinti riskini artırmıyor gibi görünüyor, ama riskin türünü değiştiriyor.** Bildirimli kesintinin servis kaybettirme olasılığı %31–35 arasında neredeyse sabit, çünkü uzun kesintide sınır yine akü. Fakat temmuzda kaybın ısıdan gelme payı Antalya'da %29'dan %41'e çıkıyor (35 °C).
5. **Ortalama sıcaklıkla ömür hesaplamak yanıltıcı.** Yalnız eşanjörlü kabinde Erzurum'un yıllık ortalaması 22,5 °C ve bu "yıpranma yok, 10 yıl" diyor. Saat saat hesap ise yaz saatlerinin aküyü 7,1 yılda bitirdiğini gösteriyor. Diyarbakır'da ortalama 5,8 yıl derken saatlik hesap 4,0 yıl veriyor. Yıpranma sıcaklıkla doğrusal değil, üstel artıyor; bu yüzden sıcak saatler ortalamadan daha ağır basıyor. İkize bu nedenle saatlik hesap eklendi.

**Sınırlar:**
- Eşanjör fanı modelde sürekli tam devirde (150 W). Gerçekte hız kontrollü olduğundan yalnız eşanjörlü ve hibrit kabinlerin enerjisi olduğundan yüksek çıkıyor. Ayar noktaları arasındaki karşılaştırma bundan etkilenmiyor.
- Akünün kendi ısıl kütlesi yok sayıldı; saatlik dalgalanmayı biraz büyütüyor. Ana fark ise günlük ve mevsimlik dalgalanmadan geliyor.
- Enerji ve akü fiyatı kullanılmadı. Karar için kWh ve yıl yan yana veriliyor; fiyatı operatör kendi tarifesiyle koyabilir.
- LFP parametreleri kimya için genel değerler; üretici garanti eğrisi bunların yerini almalı.

## Karar haritası

![Karar haritası: bildirimli bir kesintinin sahayı servis dışı bırakma olasılığı, önlem ve şehre göre](grafik/karar_haritasi.png)

[`karar_haritasi.ts`](karar_haritasi.ts) önceki iki çalışmanın kayıtlı sonuçlarını ([`calisma.json`](sonuc/calisma.json), [`yuk_ayirma.json`](sonuc/yuk_ayirma.json)) okur ve tek bir tabloya çizer. Yeni bir simülasyon yapmaz. Değerler yıl boyunca ortalama süreli bildirimli bir kesintinin sahayı servis dışı bırakma olasılığıdır. Yalnız eşanjörlü kabin tabloda yok: sıcak aylarda kabin kesintiden önce 45 °C'nin üstünde olduğu için bu ölçüyle adil karşılaştırılamaz.

Tablo üç şeyi bir arada gösteriyor:
- Aküyü LFP'ye çevirmek, yalnız klimalı kabinde hiçbir şehirde riski düşürmüyor (%44 → %44, %35 → %34).
- Aküye dokunmayan iki önlem tek başına da işe yarıyor: kesinti başında yük ayırma riski 13–15 puan, aküden beslenen DC fan 4–12 puan düşürüyor (fanın etkisi en çok sıcak şehirlerde).
- İkisi birlikte her şehirde riski %21–22'ye indiriyor. Sıcak bölgelerde bu, bugünkü düzenin yaklaşık yarısı.

## Bölge verisiyle: bir saha yılda kaç kez servis kaybeder?

Şimdiye kadar bütün şehirler Türkiye ortalamasıyla hesaplandı. ELDER'in 2024 raporu kesinti süresini ve sıklığını dağıtım bölgesine göre veriyor (s. 13–14, müşteri başına kesinti süresi ve sıklığı tabloları). [`bolge.ts`](bolge.ts) her şehri kendi bölgesinin değerleriyle yeniden hesaplar. Simülasyon aynı: aynı yılın aynı kesintileri, karar haritasının aynı altı önlemi. Değişen yalnız kesinti süresinin ortalaması ve yılda kaç kesinti olduğu. Çıktı: [`sonuc/bolge.json`](sonuc/bolge.json).

**Bölgelerin kesintileri (2024, müşteri başına):**

| Şehrin dağıtım bölgesi | Bildirimli: yılda / ortalama | Bildirimsiz: yılda / ortalama |
|---|---|---|
| Antalya | 4,5 kez / 218 dk | 15,1 kez / 81 dk |
| Diyarbakır | 12,8 kez / 174 dk | 54,4 kez / 66 dk |
| Ankara | 1,4 kez / 301 dk | 15,5 kez / 61 dk |
| Erzurum | 5,4 kez / 211 dk | 15,7 kez / 92 dk |
| Türkiye (TEDAŞ) | 3,37 kez / 214 dk | 17,8 kez / 62 dk |

Sıklık elimizde olduğu için yeni bir ölçü hesaplanabiliyor: **bir sahanın yılda beklenen servis kaybı sayısı** = Σ (yılda kesinti sayısı × bir kesintinin servis kaybettirme olasılığı), bildirimli ve bildirimsiz için ayrı ayrı.

**Yılda beklenen servis kaybı (kez):**

| Önlem | Antalya | Diyarbakır | Ankara | Erzurum |
|---|---|---|---|---|
| Bugünkü düzen: klima + VRLA akü | 3,8 | 7,8 | 1,4 | 3,4 |
| Aküyü LFP yap | 3,8 | 7,8 | 1,4 | 3,2 |
| Kesinti başında yük ayır | 2,0 | 3,8 | 0,7 | 1,7 |
| Aküden beslenen DC fan ekle | 2,2 | 5,0 | 0,9 | 2,7 |
| DC fan + LFP akü | 1,6 | 3,8 | 0,6 | 1,9 |
| DC fan + kesinti başında yük ayır | 1,3 | 2,6 | 0,5 | 1,5 |

**Bulgular:**

1. **Sahanın nerede olduğu, iklimden daha çok fark ediyor.** Diyarbakır'daki bir saha bugünkü düzenle yılda 7,8 kez servis kaybediyor, Antalya'dakinin iki katı. Neden sıcaklık değil, kesinti sayısı: Diyarbakır'ın bölgesinde yılda 54 bildirimsiz ve 13 bildirimli kesinti var.
2. **Ana sonuç bölge verisiyle de geçerli.** Yalnız aküyü LFP'ye çevirmek hiçbir şehirde kaybı azaltmıyor. DC fan ve kesinti başında yük ayırma birlikte kaybı %54–67 azaltıyor.
3. **Önlemlerin sırası bölgeye göre değişiyor.** Tek önlem seçilecekse yük ayırma her şehirde fandan daha etkili. En büyük fark kesintinin sık ve kısa olduğu Diyarbakır'da (3,8'e karşı 5,0).
4. **Önlemlerden sonra kalan riskin çoğu bildirimli kesintilerden geliyor** (%72–87). Bildirimsiz kesintiler kısa olduğu için (61–92 dk) fan ve yük ayırma onları neredeyse tamamen karşılıyor. Bildirimli kesintiler ise uzun, ama adı üstünde önceden biliniyor. Kalan risk için öneri bu yüzden bir akü ya da soğutma yatırımı değil, operasyonel: bildirimli kesinti takvimine göre sahaya önceden mobil jeneratör götürmek.

**Sınırlar:**
- Değerler bölgenin bütün müşterilerinin ortalaması. Kırsal bir sahayı besleyen hat bu ortalamadan daha sık kesilebilir.
- Süreler yine ortalama etrafında üstel dağılımlı varsayıldı; ELDER de yalnız toplamları veriyor.
- Sıklıklar raporda tek ondalıkla veriliyor. Ankara'da bildirimli kesinti az olduğu için (1,4) ortalama sürede birkaç yüzdelik yuvarlama hatası var.

## Aşama 2: Veri merkezi — soğutma kesintide ne kadar dayanır?

Telekom kabininde bulduğumuz şey şuydu: sahayı akü değil, duran soğutma düşürüyor. Aynı soru veri merkezinde daha keskin. Sunucular UPS'ten beslenir ve kesintiyi hiç görmez, ama soğutma (klima santrali fanları, soğuk su pompaları, soğutucu/chiller) genelde UPS'te değildir. Jeneratör devreye girse bile soğutucunun yeniden kalkması dakikalar sürer. Bu sürede salonun sıcaklığı ASHRAE'nin A1 sınıfı izin verilen sınırı olan 32 °C'yi aşabilir.

### Model

İkize yeni bir hesap eklendi: [`src/layers/3-calc/datahall.ts`](../src/layers/3-calc/datahall.ts). Salon üç ısı deposuyla temsil ediliyor; her birinin tek bir sıcaklığı var:

- **Salon havası** (oda + yükseltilmiş döşeme altı): ısı sığası hacimden hesaplanıyor.
- **BT ekipmanının katı kısımları** (şasi, kart, raf): sunucuların ürettiği ısı önce buraya giriyor, sonra havaya geçiyor. Hava ısındıkça sunucu ısısını havaya daha zor verir ve fazlası kendi kütlesinde birikir.
- **Soğuk su** (borular ve varsa depo): soğutma serpantinleri ısıyı havadan suya taşır. Soğutucu yeniden kalkınca bu ısıyı sudan alır.

Denklemler telekom kabinindekiyle aynı türden, yalnız üç düğümlü:

> C_katı · dT_katı/dt = P_BT − G · (T_katı − T_hava)
> C_hava · dT_hava/dt = G · (T_katı − T_hava) − Q_serpantin
> C_su · dT_su/dt = Q_serpantin − Q_soğutucu

Fan ve pompalar ya UPS'te (hiç durmaz) ya da jeneratörde (jeneratör gelene kadar durur). Soğutucu ancak jeneratör geldikten ve yeniden kalkış süresi dolduktan sonra çalışır, tam kapasiteye de birkaç dakikada çıkar. 5 test modeli denetliyor: kesinti yokken sıcaklık sabit kalıyor; soğutma durduğu anda havanın ısınma hızı P/C_hava; enerji korunuyor (üretilen ısı = depolanan + soğutucunun aldığı); fan ve pompalar UPS'teyse ilk sıçrama yok oluyor.

### Kalibrasyon ve doğrulama

Model, bu konudaki en net yayımlanmış çalışmaya, [Schneider Electric White Paper 179](https://www.sustainabilitymatters.net.au/content/sustainability/white-paper/data-centre-temperature-rise-during-a-cooling-system-outage-303657868/download) (Lin, Zhang, VanGilder, 2013) çalışmasına kalibre edildi. Bu çalışma bir örnek salonun bütün ölçülerini veriyor: 30 × 24 × 4 m, 100 kabin, kabin başına 545 kg ve 4 kW, soğuk su 7,2 °C. Bilinmeyen dört değer en küçük kareler yöntemiyle (Nelder–Mead araması) bulundu ([`vm_kalibrasyon.ts`](vm_kalibrasyon.ts), sonuç: [`sonuc/vm_kalibrasyon.json`](sonuc/vm_kalibrasyon.json)). Hedef olarak çalışmanın Şekil 4 ve 5'teki eğrilerinden okunan 8 sıcaklık tepesi kullanıldı.

| Bulunan değer | Sonuç | Yorum |
|---|---|---|
| Katı kısımların özgül ısısı | 0,64 kJ/(kg·K) | Çelik (0,49) ile alüminyum (0,90) arasında |
| Katıdan havaya ısı yolu | kabin başına 0,50 kW/K | Normal işletmede sunucu içi, havadan 8 °C sıcak |
| Borulardaki soğuk su | 0,1 m³ | Küçük: borular tek başına kısa bir tampon |
| Soğutucunun tam kapasiteye çıkışı | 2,0 dk | Çalışmanın eğrilerinde tepeler soğutucu kalktıktan 1,5–2 dk sonra geliyor |

**Uyum:** 8 eğri noktasında ortalama karesel hata 0,86 °C.

**Doğrulama:** Çalışmanın Tablo 2'si (32 °C'yi korumak için gereken soğuk su deposu) kalibrasyona hiç girmedi; modelin doğruluğunu sınamak için ayrı tutuldu. Model eğilimi doğru veriyor (yoğunluk arttıkça ve soğutucu yavaşladıkça depo büyüyor), ama gereken hacmi %15–42 küçük buluyor. Bu yüzden model depo boyutlandırmak için değil, önlemleri karşılaştırmak ve sınırın ne zaman aşıldığını bulmak için kullanıldı. Aşağıdaki depo hacimleri "en az" diye okunmalı.

### Deney

[`vm_calisma.ts`](vm_calisma.ts): 100 kabinlik aynı salon, kabin başına 4, 8, 12, 20 ve 30 kW (12 kW'ın üstü kalibrasyonun dışında, bir dışa kestirim). Altı önlem düzeni ve iki jeneratör süresi: çalışmadaki 60 s ve hızlı bir 10 s ([bir deney çalışması](https://par.nsf.gov/servlets/purl/10074935) jeneratörün soğutmayı geri getirmesinin 10–20 s veya daha uzun sürebileceğini belirtiyor). Çıktı: [`sonuc/vm_calisma.json`](sonuc/vm_calisma.json).

**Salon 32 °C'yi kaç saniyede aşıyor? (jeneratör 60 s)**

| Önlem | 4 kW | 8 kW | 12 kW | 20 kW | 30 kW |
|---|---|---|---|---|---|
| Temel: fan ve pompalar jeneratörde, standart soğutucu (12 dk) | 110 | 27 | 17 | 10 | 7 |
| Fan ve pompalar UPS'te | 94 | 40 | 26 | 15 | 10 |
| Hızlı soğutucu (5 dk) | 110 | 27 | 17 | 10 | 7 |
| 2,3 m³ soğuk su deposu | 612 | 27 | 17 | 10 | 7 |
| UPS + hızlı soğutucu + 2,3 m³ depo | aşmıyor | 252 | 158 | 90 | 59 |

**32 °C'nin üstünde geçen süre (dakika, jeneratör 60 s):** temel düzende 15–27 dk; hızlı soğutucuyla 6–9 dk; üç önlem birlikte 0–11 dk.

**Depo + hızlı jeneratör (10 s):** 8 kW'ta 254 s, 12 kW'ta 159 s, ama 20 kW'ta yine 10 s.

**Batarya tarafı:** Fan ve pompaları UPS'e almak, BT yükünün yaklaşık %10'u kadar ek güç demek (fanlar %9,4, pompalar %1,0; hava debisi × basınç / verim ile hesaplandı, temsilî değerler). Soğutucunun kendisini de UPS'e almak bunu yaklaşık %30'a çıkarıyor. UPS aküsü güçle boyutlandığı için ek akü de aynı oranda.

**Bulgular:**

1. **Veri merkezinde de sınırı akü değil soğutma belirliyor.** UPS aküsü genelde 5–10 dakikalık; salon ise kabin başına 8 kW'ta 27 saniyede, 20 kW'ta 10 saniyede 32 °C'yi aşıyor. Akü yetiyor, soğutma yetmiyor.
2. **Tek başına hiçbir önlem yetmiyor.** Yalnız fanları UPS'e almak, yalnız hızlı soğutucu ya da yalnız depo 8 kW ve üstünde sınırı ancak saniyeler öteliyor. Hızlı soğutucu sınırın üstünde geçen süreyi kısaltıyor ama aşılmasını engellemiyor.
3. **Önlemler birbirini tamamlıyor.** Depodaki soğuk su ancak fan ve pompalar çalışıyorsa kullanılabiliyor. Fan ve pompalar UPS'te değilse depo, jeneratör gelene kadar işe yaramıyor. Üçü birlikte sınırı 8 kW'ta 4 dakikaya, 12 kW'ta 2,6 dakikaya öteliyor.
4. **Yoğunluk arttıkça jeneratör hızı da yetmiyor.** 10 s'de devreye giren bir jeneratör 8–12 kW'ta deponun işe yaramasını sağlıyor, ama 20 kW ve üstünde salon 10 saniyeden önce sınırı aşıyor. Orada fan ve pompaların UPS'te olması zorunlu.
5. **Telekomdaki sonucun aynısı:** Çözüm aküyü büyütmek değil, aküden soğutmanın hareketli kısımlarını (fan, pompa) beslemek ve soğuğu önceden depolamak. Bunun akü bedeli BT yükünün yaklaşık %10'u.

**Gereken soğuk su deposu, fan ve pompalar UPS'te (en az, m³):**

| Kabin başına | 4 kW | 8 kW | 12 kW | 20 kW | 30 kW |
|---|---|---|---|---|---|
| Standart soğutucu (12 dk) | 3,3 | 9,1 | 15,3 | 28 | 44 |
| Hızlı soğutucu (5 dk) | 1,1 | 3,6 | 6,4 | 12 | 19 |

**Sınırlar:**
- Salon tek bir hava sıcaklığıyla modellendi. Gerçekte sıcak hava sunucu girişlerine geri döner ve bazı kabinler ortalamadan daha önce ısınır; çalışmanın CFD sonucu soğuk koridorların birkaç dakikada sıcak koridordan da sıcak olabildiğini gösteriyor.
- 12 kW'ın üstü kalibrasyonun dışında. 30 kW ve üstü kabinler genelde sıvı soğutmalı; bu model hava tarafını anlatıyor.
- Model, çalışmanın Tablo 2'sine göre depoyu %15–42 küçük buluyor; depo hacimleri alt sınır.
- Sıcaklık tepeleri yüksek yoğunlukta (50 °C üstü) fiziksel anlamını yitiriyor: sunucular çok önce yavaşlar veya kapanır. Bu yüzden ana ölçü 32 °C'ye kadar geçen süre.
- Fan, pompa ve soğutucu güçleri temsilî tasarım değerleriyle hesaplandı.


## Duyarlılık: sonuçlar varsayımlara ne kadar bağlı?

Modellerdeki birçok değer ölçülmedi, temsilî olarak seçildi (kabinin ısı sığası, duvarın ısı iletkenliği, yükün ne kadarının kabinde ısıya döndüğü…). Bu bölüm şunu soruyor: bu değerler makul aralıkta değişirse ana sonuçlar hâlâ geçerli mi? [`duyarlilik.ts`](duyarlilik.ts), çıktı [`sonuc/duyarlilik.json`](sonuc/duyarlilik.json).

### Yöntem

**Telekom kabini.** Karar haritasındaki önlemlerden beşi: bugünkü kabin (klima, VRLA), yalnız LFP, yalnız erken yük ayırma, yalnız DC fan (hibrit) ve DC fan + erken yük ayırma. Ölçü, duyurulu bir kesintinin servis kaybıyla bitme olasılığı (ana çalışmadaki gibi 2024 saatlik sıcaklıklarıyla yıl boyunca her 3 saatte başlayan kesintiler). İki iklim: sıcak Antalya, soğuk Erzurum.

Değiştirilen varsayımlar ve aralıkları:

| Varsayım | Temel | Düşük | Yüksek |
|---|---|---|---|
| Kabin ısı sığası (kJ/K) | 600 | 300 | 1200 |
| Duvar iletkenliği (W/K) | 20 | 10 | 40 |
| Yükün kabinde ısıya dönen payı | 0,45 | 0,30 | 0,60 |
| DC yük (kW) | 3 | 2 | 4 |
| Akü sağlığı | 0,9 | 0,7 | 1,0 |
| Güneş kazancı (W) | 300 | 0 | 600 |
| DC eşanjör (W/K) | 80 | 40 | 120 |
| Ayrılabilir yük payı | 0,30 | 0,15 | 0,45 |
| Klima ayar noktası (°C) | 25 | 22 | 28 |
| Kesinti süresi dağılımı (Weibull biçim k) | 1 (üstel) | 0,7 | 1,5 |

Son satır ayrıca önemli: ana çalışma kesinti sürelerinin üstel dağıldığını varsaydı. Weibull dağılımında aynı ortalama korunarak biçim değiştirildi: k < 1 daha çok çok kısa ve çok uzun kesinti, k > 1 ortalamaya yakın süreler demek. Bir kesintinin t dakikayı aşma olasılığı exp(−(t/λ)^k), λ = ortalama / Γ(1 + 1/k).

İki adım:
1. **Tek tek değiştirme:** Her varsayım diğerleri temelde kalırken önce düşüğe, sonra yükseğe çekildi.
2. **Hepsi birlikte (Monte Carlo):** 200 kez her varsayım kendi aralığından rastgele seçildi (ısı sığası ve iletkenlik logaritmik ölçekte). Süreyi kısaltmak için burada kesintiler her 6 saatte başlatıldı. Rastgele sayı üreteci sabit tohumla başlıyor; sonuç her çalıştırmada aynı.

Sınanan üç sonuç:
- **S1:** Klima kabininde LFP tek başına kazanç getirmiyor (fark 3 puandan az).
- **S2:** DC fan + erken yük ayırma olasılığı en az %40 azaltıyor.
- **S3:** İkisi birlikte, ikisinin tek başına olandan iyi.

**Veri merkezi salonu.** Kabin başına 8 kW. Kalibrasyonla bulunan dört değer (sunucu ısı sığası, sunucu–hava ısı geçişi, boru suyu hacmi, soğutucu yükselme süresi) ve iki verilen değer (salon hava hacmi, kabin kütlesi) ±%30 değiştirildi; önce tek tek, sonra 200 kez hep birlikte. Sınanan sonuç: tek önlem salonu 1 dakika bile 32 °C altında tutamıyor, üçü birlikte en az 2 dakika tutuyor.

### Sonuçlar: telekom kabini

**Temel değerlerle** (duyurulu kesinti başına servis kaybı olasılığı):

| | Bugün | LFP | Erken yük ayırma | DC fan | DC fan + yük ayırma | Oran (son / bugün) |
|---|---|---|---|---|---|---|
| Antalya | 0,435 | 0,439 | 0,287 | 0,316 | 0,216 | 0,50 |
| Erzurum | 0,352 | 0,336 | 0,222 | 0,305 | 0,206 | 0,59 |

**En etkili varsayımlar (Antalya, bugünkü kabin):** kabin ısı sığası (0,29–0,66), DC yük (0,26–0,56) ve yükün kabinde ısıya dönen payı (0,31–0,56). DC eşanjör, güneş kazancı ve ayar noktası sonucu az değiştiriyor.

**Hepsi birlikte (200 örnek), sonucun tuttuğu örneklerin payı:**

| | S1: LFP kazanç getirmez | S2: fan + yük ayırma ≥ %40 azaltır | S3: birlikte en iyi | Oran, ortanca (%5–%95) |
|---|---|---|---|---|
| Antalya | %71 | %64 | %65 | 0,53 (0,27–0,84) |
| Erzurum | %44 | %47 | %49 | 0,61 (0,29–0,86) |

**Bulgular:**

1. **DC fan + yük ayırma her durumda işe yarıyor, ama ne kadar yaradığı varsayımlara bağlı.** 200 örneğin hepsinde olasılığı düşürüyor (en kötü örnekte %7), %95'inde en az %14–16 düşürüyor; ortanca kazanç sıcakta %47, soğukta %39. "Riski yarıya indirir" cümlesi sıcak bölge için makul bir ortanca, ama kesin bir sayı değil: doğru ifade "riski üçte bir ile üçte iki arasında azaltır".
2. **Önlemin sonucu kabin varsayımlarına neredeyse duyarsız.** Kabin ısı sığası dört kat değişince bugünkü kabinin olasılığı 0,29'dan 0,66'ya çıkıyor, ama DC fan + yük ayırma 0,21–0,23 arasında kalıyor. Sebebi: fan çalışınca sahayı artık ısı değil akü düşürüyor, ve akünün dayanımı kabinin ısıl özelliklerinden bağımsız. Önlemin değeri, bilinmeyen kabin özelliklerine değil, ölçülebilen DC yük ve akü sağlığına bağlı.
3. **"LFP kazanç getirmez" sonucu yalnız ısının baskın olduğu kabinler için doğru.** Kabin ağır (ısı sığası yüksek), duvarı ısıyı iyi geçiriyor, yükün az kısmı ısıya dönüyor ya da akü yaşlıysa, kabin daha geç ısınıyor ve sahayı yine akü düşürmeye başlıyor. O zaman LFP'nin daha fazla kullanılabilir enerjisi işe yarıyor (Erzurum, akü sağlığı 0,7: 0,40 → 0,36). Soğuk iklimde bu durum daha sık; bu yüzden Erzurum'da S1 örneklerin ancak %44'ünde tutuyor.
4. **Kesinti süresi dağılımı sıralamayı değiştirmiyor.** k = 0,7 olasılıkları düşürüyor (kısa kesinti çok), k = 1,5 yükseltiyor, ama önlemlerin sırası aynı kalıyor.
5. **Pratik ders:** Önlemin hangi sahada ne kadar kazandıracağı, sahanın ısıl davranışına bağlı. Bir sahada kesintide kabin sıcaklığının ne hızla yükseldiğini bir kez ölçmek (ya da saha alarm kayıtlarından okumak), ikizin en belirsiz iki değerini (ısı sığası ve ısıya dönen yük payı) daraltır.

### Sonuçlar: veri merkezi salonu

| Değiştirilen değer (±%30) | Temel (s) | Hepsi birlikte (s) |
|---|---|---|
| Hiçbiri | 27 | 252 |
| Sunucu ısı sığası | 27 | 251–254 |
| Sunucu–hava ısı geçişi | 25–28 | 238–268 |
| Boru suyu hacmi | 27 | 250–255 |
| Soğutucu yükselme süresi | 27 | 252 |
| Salon hava hacmi | 19–35 | 238–266 |
| Kabin kütlesi | 27 | 251–254 |

Hepsi birlikte 200 örnekte: sonuç örneklerin **%100'ünde** tutuyor. Üç önlem birlikte 223–279 s; tek önlemlerin en iyisi en çok 50 s.

**Bulgular:**

1. **Veri merkezi sonucu varsayımlara karşı sağlam.** Kalibrasyonla bulunan değerler ±%30 değişse de sıralama ve büyüklük aynı kalıyor.
2. **İlk saniyeleri hava hacmi belirliyor.** Soğutma durunca salon havası ilk anda P / C_hava hızıyla ısınıyor (P: BT gücü, C_hava: havanın ısı sığası); sunucuların katı kısımları ısıyı yavaş alıyor. Bu yüzden 32 °C'ye kadar geçen süre en çok hava hacmine bağlı, kalibrasyon değerlerine az bağlı. Bu, sonucun en çok kalibrasyonun en zayıf olduğu yerden etkilenmediği anlamına geliyor.
3. **Depo boyutu için bu kadar sağlamlık yok.** Doğrulama bölümünde görüldüğü gibi model gereken depoyu %15–42 küçük buluyor. Duyarlılık sonucu önlemlerin karşılaştırılmasını destekliyor, depo hacmini değil.

### Sınırlar

- Aralıklar mühendislik yargısıyla seçildi, ölçülmüş dağılımlardan değil. Monte Carlo payları "bu aralıklar içinde" geçerli.
- Varsayımlar birbirinden bağımsız seçildi. Gerçekte bazıları birlikte değişir (ör. ağır beton kabinin hem ısı sığası hem duvar iletkenliği farklıdır).
- Monte Carlo'da kesintiler her 6 saatte başlatıldı (ana çalışmada 3 saat); tek tek değiştirmede 3 saat korundu.

## UPS aküsü: kaç dakika işe yarar, fan ve pompaları taşımak neye mal olur?

Veri merkezi çalışması, fan ve pompaları UPS'e almanın BT yükünün yaklaşık %10'u kadar ek güç istediğini bulmuştu. Bu bölüm bunu aküye çeviriyor ve iki kimyayı karşılaştırıyor. LFP tarafı [bess-twin](https://github.com/akyuzirem/bess-twin)'in hücre modeliyle hesaplandı. [`ups_aku.ts`](ups_aku.ts), çıktı [`sonuc/ups_aku.json`](sonuc/ups_aku.json). Betik bess-twin deposunun bu deponun yanında olmasını bekliyor (ya da `BESS_TWIN_DIR`).

### Yöntem

**Salon:** Önceki bölümdeki kalibre salon, 100 kabin × 8 kW = 800 kW BT. Fan ve pompalarla UPS yükü 883 kW, soğutucu da eklenirse 1043 kW. İnvertör verimi 0,95 (temsilî).

**1. Kaç dakika işe yarar?** En kötü durum: jeneratör hiç gelmiyor. Fan ve pompalar UPS'te, soğutucu duruyor; salonu yalnız depodaki soğuk su soğutuyor. Salonun 32 °C'yi aşmasına kadar geçen süre, akünün "işe yarayan" dakikası. Bundan uzun akü sunucuları çalıştırır, ama sınırın üstündeki bir salonda.

**2. Akü boyutu.**
- *VRLA:* Yüksek akımlı bir UPS bloğunun (12 V) yayımlanmış sabit güç tablosu, 25 °C'de hücre başına 1,67 V'a kadar: 2 dk 6207 W, 4 dk 5325 W, 5 dk 5026 W, 6 dk 4794 W, 15 dk 3240 W (hücre başına 540 W); blok 43,9 kg ([veri sayfası](https://csb-battery.com/wp-content/uploads/2026/03/CSB-Datasheet-HRL12540W-01312026.pdf); değerler arama sonucundaki veri sayfası alıntılarından okundu, PDF'in kendisi çalışma ortamından açılamadı). Bu bloklar amper-saatle değil güçle verildiği için VRLA blok sayısı ve kütleyle karşılaştırıldı. Ömür sonu (%80 kapasite) için IEEE Std 485'teki 1,25 yaşlanma payı eklendi. Tablo 2–15 dakikayı kapsıyor; dışı hesaplanmadı.
- *LFP:* bess-twin'in eşdeğer devre hücre modeli (açık devre gerilimi, iç direnç, iki RC çifti, ısınma, BMS akım sınırları). UPS'lerde kullanılan türden yüksek akımlı bir hücre tanımlandı (50 Ah, sürekli 4C; temsilî). Hücre ömür sonunda: kapasite %80, iç direnç bess-twin'in yaşlanma modelindeki gibi %40 fazla. Hücre dolu başlıyor (şamandıra şarjı), oda 25 °C, hava soğutmalı. Her süre için hücrenin BMS kesmeden taşıyabildiği en yüksek güç ikiye bölme ile bulundu.

**3. Ömür.** Akü odası 20, 25, 30, 35 °C.
- VRLA için ikizin kuralı: 10 yıl, her 10 °C'de yarıya.
- LFP için iki tahmin. İkizin kuralı: 15 yıl, her 20 °C'de yarıya. bess-twin'in yarı ampirik takvim yaşlanması: dolu bekleme, yılda 12 test boşalması, %80'e kadar yıl.
- Hangisi kısaysa o alındı. 15 yılda kaç takım akü alınacağı sayıldı.

### Sonuçlar

**Jeneratör hiç gelmezse salon kaç dakika 32 °C altında kalır? (8 kW/kabin)**

| Soğuk su deposu | Fan ve pompalar UPS'te değil | Fan ve pompalar UPS'te |
|---|---|---|
| Yok | 27 s | 40 s |
| 2,3 m³ | 27 s | 4,2 dk |
| 5 m³ | 27 s | 7,8 dk |
| 10 m³ | 27 s | 14 dk |
| 20 m³ | 27 s | 26 dk |
| 40 m³ | 27 s | 48 dk |

**KW yük başına gereken akü (ömür sonunda, 25 °C):**

| Süre | VRLA blok/kW | VRLA kg/kW | LFP kWh/kW | LFP kg/kW* | LFP'yi ne sınırlıyor |
|---|---|---|---|---|---|
| 2 dk | 0,20 | 8,8 | 0,34 | 3,8 | akım (4C) |
| 5 dk | 0,25 | 10,9 | 0,34 | 3,8 | akım (4C) |
| 10 dk | 0,31 | 13,4 | 0,36 | 4,0 | sıcaklık (hücre 46 °C) |
| 15 dk | 0,39 | 16,9 | 0,41 | 4,5 | sıcaklık (hücre 48 °C) |
| 30 dk | tablo dışı | – | 0,66 | 7,3 | enerji |

\* Hücre kütlesi × 1,6 (modül, raf ve BMS payı; temsilî).

**800 kW'lık salon, 5 dakikalık UPS:**

| UPS'in beslediği | Yük (kW) | VRLA (blok / ton) | LFP (kWh) |
|---|---|---|---|
| Yalnız BT | 800 | 210 / 9,2 | 288 |
| BT + fan ve pompa | 883 | 232 / 10,2 | 318 |
| BT + fan, pompa ve soğutucu | 1043 | 274 / 12,0 | 376 |

10 dakikada VRLA 257 / 284 / 335 blok, LFP 304 / 335 / 396 kWh.

**Akü odası sıcaklığı ve 15 yıl (BT + fan ve pompa, 5 dk):**

| Oda | VRLA ömrü | LFP, ikizin kuralı | LFP, bess-twin modeli | 15 yılda VRLA | 15 yılda LFP |
|---|---|---|---|---|---|
| 20 °C | 10 yıl | 15 yıl | > 60 yıl | 2 takım, 464 blok | 1 takım, 318 kWh |
| 25 °C | 10 yıl | 15 yıl | 39 yıl | 2 takım, 464 blok | 1 takım, 318 kWh |
| 30 °C | 7,1 yıl | 12,6 yıl | 21,5 yıl | 3 takım, 696 blok | 2 takım, 636 kWh |
| 35 °C | 5,0 yıl | 10,6 yıl | 11,9 yıl | 3 takım, 696 blok | 2 takım, 636 kWh |

### Bulgular

1. **Fan ve pompalar UPS'te değilse akü dakikası soğutmaya yaramaz.** 40 m³ depo olsa bile salon 27 saniyede sınırı aşıyor, çünkü suyu ve havayı hareket ettiren yok. UPS'in geri kalan dakikaları sunucuları sınırın üstündeki bir salonda çalıştırıyor.
2. **Akünün işe yarayan süresini depo belirliyor.** Fan ve pompalar UPS'teyken 5 dakikalık bir UPS'le eşleşen depo yaklaşık 2,5–3 m³; 10 dakikalık UPS için yaklaşık 6–7 m³. Depodan büyük akü ya da aküden büyük depo, öbürü bitince boşa kalıyor. Tasarımda ikisi birlikte seçilmeli.
3. **Fan ve pompaları UPS'e almanın bedeli küçük.** 5 dakikalık UPS'te VRLA'da 22 blok (yaklaşık 1 ton), LFP'de 30 kWh ek akü, yani %10. Karşılığında jeneratör gelmezse salonun dayanımı 27 saniyeden depo kadar dakikaya çıkıyor.
4. **LFP kısa sürede güçle, uzun sürede enerjiyle boyutlanıyor.** 5 dakikada LFP'yi enerji değil akım sınırı belirliyor: 5 dakika için alınan akü 9–10 dakikaya neredeyse ek maliyetsiz yetiyor (288 → 304 kWh). VRLA'da her ek dakika ek blok demek (210 → 257). LFP ile UPS'i 10 dakikaya, depoyu da 6–7 m³'e çıkarmak ucuz bir dayanım artışı.
5. **10 dakikanın üstünde LFP'yi hücre sıcaklığı sınırlıyor.** Hava soğutmalı bir LFP dolabında hücreler 4C civarında 10–15 dakikada 45 °C'yi geçiyor ve BMS akımı kısıyor. Uzun dakikalar için ya daha düşük C oranında daha büyük akü ya da daha iyi soğutma gerekiyor.
6. **Akü odasının sıcaklığı VRLA'da takım sayısını değiştiriyor.** 25 °C'de 15 yılda 2 takım VRLA, 30 °C'de 3. LFP 25 °C'de tek takımla 15 yılı çıkarıyor. Telekom kabinindeki "akü ömrü ile soğutma enerjisi" ödünleşimi burada da geçerli. Fark şu: veri merkezinde akü odası ayrı soğutulabildiği için onu 25 °C'de tutmak ucuz.
7. **Kütle:** Aynı 5 dakika için LFP, VRLA'nın yaklaşık üçte biri ağırlıkta (3,8 ve 10,9 kg/kW). Bu, bina taşıma yükü ve yer açısından da önemli.

### Sınırlar

- VRLA tek bir ürünün tablosuyla temsil edildi ve değerler arama sonucundaki alıntılardan okundu. Başka bloklar farklı. Gerçek tasarımda seçilen ürünün tablosu kullanılmalı.
- LFP hücresi temsilî (50 Ah, 4C, iç direnç bess-twin'in kimya varsayılanından). C oranı 2C olan bir hücreyle kısa sürelerde gereken kWh yaklaşık iki katına çıkar.
- LFP ömrü için iki tahmin çok farklı (25 °C'de 15 ve 39 yıl). bess-twin modeli yalnız takvim yaşlanmasını anlatıyor. İkizin 15 yıllık kuralı ise elektroniği, BMS'yi ve garanti süresini de kapsayan bir tasarım ömrü. Kısa olan alındı.
- Kesinti sırasında akü odası soğutmasının durması, deşarj sırasındaki ısınmaya eklenmedi.
- Maliyet hesaplanmadı. Karşılaştırma blok, ton, kWh ve takım sayısıyla yapıldı.

## Afet senaryosu: günlerce süren kesintide jeneratör ve yakıt kime gitmeli?

Önceki bölümler tek bir sahaya ve birkaç saatlik kesintiye bakıyordu. 6 Şubat 2023 depremlerinde sorun bambaşkaydı: şubat ayıydı, kabinler ısıdan değil enerjiden düştü. Şebeke günlerce gelmedi, aküler birkaç saatte bitti, sahalar jeneratör ve yakıt bekledi. BTK'ya göre bölgedeki 8.900 baz istasyonundan 2.451'i devre dışı kaldı; operatörler bölgeye 3.485 jeneratör, 190 mobil baz istasyonu gönderdi ([Türk İnternet](https://turk-internet.com/btk-operatorlere-6-subat-depremi-icin-sorusturma-acti/), [Paratic](https://paratic.com/deprem-bolgesindeki-2451-baz-istasyonu-calismiyor/)). BTK Başkanı asıl sorunun elektrik kesintisi, akaryakıt ve hava koşulları olduğunu söyledi ([Sözcü](https://www.sozcu.com.tr/btk-baskani-asil-problem-elektrik-kesintisi-akaryakit-ve-hava-kosullariydi-wp7636135), [Webtekno](https://www.webtekno.com/btk-baz-istasyonlari-sorunun-kucuk-kismi-h133349.html)).

Bu bölümün sorusu: **Elde sınırlı jeneratör, ekip ve yakıt varken bir bölgede bir haftada en çok abone-saatini nasıl ayakta tutarız? Ve kesintiden önce ne hazırlanmalı?** [`afet.ts`](afet.ts), çıktı [`sonuc/afet.json`](sonuc/afet.json).

### Model

**Bölge (genel, gerçek bir operatörün sahaları değil):** 100 × 100 km. Şehir merkezinde 60 kentsel saha, 15 toplama (hub) sahası, çevrede 90 kırsal saha. Kırsal sahaların yarısı en yakın hub'ın arkasında: hub düşerse onlar da düşer. Abone sayıları kentsel 4.000, kırsal 600, hub 1.200 (temsilî). Her senaryo 20 farklı rastgele bölgede koşturuldu; tablolar ortalamayı veriyor.

**Sahaların başlangıç durumu (temsilî):**
- Sabit jeneratörü olanlar: kentsel %10, kırsal %25, hub'ların tamamı. Depo 150 L, kesinti anında %25–100 dolu.
- Depremde yıkılanlar: kentsel %10, kırsal %3. Bunlar hafta boyunca karanlık.
- Akü sağlığı %50–100, sahaların %15'i LFP.
- Şebekenin geri gelişi saha başına rastgele: ortanca 72 saat, bir haftayı aşanlar hiç gelmiyor.

**Akü süresi ikizden:** Her sahanın aküsünün kaç saat dayandığı, ikizin kendi simülasyonuyla, Kahramanmaraş istasyonunun 6 Şubat 2023 04:00'ten sonraki 72 saatlik gerçek sıcaklıklarıyla hesaplandı (NOAA ISD). O hafta hava −2,5 ile 7 °C arasındaydı, yani soğutma hiç sorun olmadı. Ortanca akü süresi 3,2 saat.

**Saha modeli ([`disaster.ts`](../src/layers/3-calc/disaster.ts)):** Her 3 dakikada bir, her saha için: şebeke varsa çalışır ve akü dolar; yoksa jeneratörü ve yakıtı varsa jeneratörle; o da yoksa aküyle; akü de biterse karanlık. Jeneratör yakıtı ikizin yakıt formülüyle harcanıyor. Hub'ı karanlık olan saha kendi enerjisi olsa da hizmet veremiyor.

**Ekipler:** Depodan çıkan ekipler ya mobil jeneratör götürüp bağlıyor ya da sabit jeneratöre yakıt taşıyor. Yol mesafesi kuş uçuşunun 1,4 katı, hız 40 km/sa, bağlama 1 saat, yakıt ikmali yarım saat (temsilî). Bir ekip boşa çıkınca nereye gideceğini üç kuraldan biriyle seçiyor:
- **En yakın:** en yakın ihtiyaç sahibi saha.
- **İlk kararan:** aküsü ve yakıtı en az süre yetecek saha (çoktan kararmış olanlar dahil).
- **Abone ağırlıklı:** sahanın taşıdığı abone (kendisi + arkasındakiler) bölü yol ve iş süresi; kararmasına ekibin varışından çok daha uzun süre kalan sahanın önceliği aynı oranda düşüyor.

**Yakıt:** İsteğe bağlı olarak bölgenin yakıt stoku ve günlük gelen yakıt sınırlanıyor; ekipler ancak stokta olanı taşıyabiliyor.

9 test modeli denetliyor: akü bitince saha kararıyor; sabit jeneratör yakıt bitene kadar taşıyor; şebeke gelince kesinti bitiyor; hub düşünce arkasındaki saha da düşüyor; zamanında gelen ekip sahayı kurtarıyor; "ilk kararan" kuralı "en yakın"ı bir örnekte yeniyor; abone ağırlığı ekibi daha kalabalık sahaya yolluyor; yıkılan sahaya gidilmiyor; stokta yakıt yoksa ikmal yapılamıyor.

### Sonuçlar

Ölçü: hafta boyunca hizmet alan abone-saatinin oranı (%100 = kimse hizmetsiz kalmadı).

**Hiç müdahale olmazsa: %49.** Şebekesi erken gelenler ve sabit jeneratörü olanlar dışında bölge birkaç saatte kararıyor.

**Mobil jeneratör sayısı ve ekip sayısı (abone ağırlıklı kural, yakıt sınırsız):**

| Ekip \ Mobil jeneratör | 10 | 30 | 60 | 100 |
|---|---|---|---|---|
| 1 | %61 | %71 | %77 | %77 |
| 2 | %61 | %73 | %82 | %84 |
| 4 | %62 | %74 | %85 | %88 |
| 8 | %61 | %74 | %86 | %89 |

**Gönderme kuralı (4 ekip):**

| Mobil jeneratör | En yakın | İlk kararan | Abone ağırlıklı |
|---|---|---|---|
| 10 | %56 | %62 | %62 |
| 30 | %62 | %73 | %74 |
| 60 | %73 | %84 | %85 |
| 100 | %84 | %87 | %88 |

**Yakıt kıtlığı (4 ekip, 30 mobil jeneratör):**

| Günlük gelen yakıt | En yakın | İlk kararan | Abone ağırlıklı |
|---|---|---|---|
| Sınırsız | %62 | %73 | %74 |
| 2.000 L | %61 | %73 | %73 |
| 1.000 L | %58 | %68 | %70 |

**Kesintiden önce yapılabilecekler (4 ekip, abone ağırlıklı):**

| Hazırlık | Yakıt sınırsız | 2.000 L/gün | 1.000 L/gün |
|---|---|---|---|
| Bugünkü durum (30 mobil jeneratör) | %74 | %73 | %70 |
| Kesinti başında yük ayırma | %75 | %74 | %71 |
| Sabit jeneratör depoları hep dolu | %74 | %73 | %71 |
| Akü süresi iki katı | %75 | %75 | %72 |
| 30 jeneratörü önceden en kalabalık sahalara koymak (mobil yok) | %73 | %73 | %72 |
| Her sahada sabit jeneratör, depo dolu | %91 | %91 | %90 |

**Duyarlılık (4 ekip):** Şebeke 1 günde gelirse %79–81, 7 günde gelirse %35 (en yakın) ile %43–44 (diğerleri). Yollar 20 km/sa'e düşse sonuç neredeyse değişmiyor (10 jeneratörle %56 / %62 / %61), çünkü sahaların çoğu ekip ilk turunu bitirmeden kararıyor.

### Bulgular

1. **Belirleyici olan jeneratör sayısı.** Akü saatlerle, kesinti günlerle ölçülüyor; akünün süresini iki katına çıkarmak bir haftada yalnızca 1 puan getiriyor. 10'dan 60 mobil jeneratöre çıkmak 23 puan getiriyor. Her sahada sabit jeneratör ise %91'e çıkarıyor.
2. **Ekip, jeneratör kadar olunca önem kazanıyor.** 10–30 jeneratörle 2 ekipten fazlası işe yaramıyor; 60–100 jeneratörle 1 ekip darboğaz oluyor (%77'de kalıyor).
3. **Gönderme kuralı bedava bir kazanç.** "En yakın sahaya git" en kötü kural. Önce kararacak ya da çok abone taşıyan sahaya gitmek aynı ekip ve jeneratörle 5–11 puan daha fazla hizmet veriyor. Yakıt kıtlaştıkça bu fark açılıyor (1.000 L/gün'de 12 puan) ve şebeke ne kadar geç gelirse o kadar büyüyor.
4. **Yük ayırma ve dolu depo bir haftada küçük kalıyor.** Yük ayırma 0,5–1 puan getiriyor. Depoların hep dolu tutulması yakıt bolken hiçbir şey değiştirmiyor, yakıt kıtken 1,5 puan getiriyor.
5. **Jeneratörü önceden sahaya koymak ancak yakıt kıtken kazandırıyor.** Aynı 30 jeneratörü en kalabalık sahalara önceden koymak, yakıt bolken mobil kullanmaktan biraz kötü (%73 ile %74): mobil jeneratör, şebekesi erken gelen ya da yıkılan sahaya gitmek yerine ihtiyacı olana gidiyor. Yakıt kıtken önceden konan dolu depolar öne geçiyor (%72 ile %70).

**Vaka çalışmasının diliyle:**
- **Karar:** Afet planında ilk yatırım jeneratör sayısı (sabit ya da mobil) ve yakıt lojistiği olmalı, akü değil. Ekiplerin gönderilmesi "en yakın" değil, "önce kararacak ve çok abone taşıyan" sahaya göre yapılmalı; bu kural bir listeyle bugünden uygulanabilir.
- **Gerekçe:** Günlerce süren kesintide akü yalnızca ilk saatleri kurtarıyor. Sınırlı jeneratör ve yakıtla kazanılan her saat, doğru sahaya gidilmesine bağlı.
- **Risk ve önlemi:** Bölge genel ve parametreler temsilî; gerçek sahaların konumu, abone yükü ve hub bağları ile kalibre edilmeli.

### Sınırlar

- Bölge sentetik; gerçek bir operatörün saha haritası, abone dağılımı ya da iletim bağları değil.
- Parametreler temsilî: abone sayıları, sabit jeneratör oranları, yıkım oranları, şebeke dönüş dağılımı, yol hızı.
- Mobil jeneratörler, şebeke gelse de geri alınıp başka sahaya taşınmıyor; bu mobil seçeneği biraz kötü gösterebilir.
- Ekipler şebekenin hangi sahaya ne zaman geleceğini bilmiyor.
- Akü, saat cinsinden bir depo olarak modellendi; süresi ikizden ilk 72 saatin sıcaklıklarıyla bir kez hesaplandı. Soğukta akü kapasitesinin düşmesi ikizde yoksa burada da yok.
- Yol hasarı, trafik, ekiplerin dinlenmesi, yakıtın depoya gelişindeki gecikme ve iletim hatlarının (fiber) kopması modellenmedi.

## Hibrit saha: baz istasyonuna güneş paneli ve akü

Afet çalışması, uzun kesintide asıl sorunun yakıt olduğunu göstermişti. Bu bölüm aynı soruya enerji tarafından bakıyor: bir baz istasyonuna güneş paneli (GES) ve akü eklenirse jeneratör ve şebeke ne kadar az çalışır, şebeke ve jeneratör olmadan saha ne kadar ayakta kalır? Bu yeni bir fikir değil; şebekesiz ve hibrit sahalar dünyada ve Türkiye'de kullanılıyor. Burada üç ikiz birlikte çalışıyor:

- **ges-twin:** panel DC verimi (sıcaklık katsayısı, DC kayıp, kirlenme), `pvDcPerKwp`.
- **bess-twin:** LFP akünün yaşlanması (yarı ampirik takvim ve çevrim modeli).
- **telekom-site-twin:** saha, akü, redresör, jeneratör, kabin ısısı.

[`hibrit.ts`](hibrit.ts), çıktı [`sonuc/hibrit.json`](sonuc/hibrit.json). Betik ges-twin ve bess-twin depolarının bu deponun yanında olmasını bekliyor (ya da `GES_TWIN_DIR`, `BESS_TWIN_DIR`).

### Veri ve model

- **Güneş ve sıcaklık:** [PVGIS](https://re.jrc.ec.europa.eu/pvg_tools/en/) (AB Ortak Araştırma Merkezi) saatlik seri, 2023: ışınım uydu tabanlı SARAH-3, hava sıcaklığı ERA5. Panel güneye bakıyor, eğim 30° (yıllık en iyiye yakın) ve 55° (kışı kayıran). PVGIS panel düzlemine gelen ışınımı (direkt + yaygın + yansıyan) veriyor.
- **Panel:** ges-twin'in tek yüzlü 550 Wp modülü (sıcaklık katsayısı −%0,34/K), hücre sıcaklığı = hava + 0,032 × ışınım. Şarj kontrolörü verimi 0,97 (temsilî).
- **Şehirler:** Antalya, Kahramanmaraş, Erzurum. Panel başına yıllık DC üretim (30°): 1822, 1800, 1612 kWh/kWp.
- **Saha:** ikizin üç şablonu. *Şebekesiz saha:* 2 kW yük, 48 V LFP (dizi başına 9,6 kWh), 10 kVA jeneratör, eşanjörlü kabin. *Kırsal saha:* 3 kW yük, şebekeye bağlı, VRLA, 15 kVA jeneratör, klimalı kabin.
- **Jeneratör kontrolü:** şebekesiz sahada akü %30'a inince çalışır, belirli bir doluluğa gelince durur (ikizde varsayılan %90).
- **Akü ömrü:** her yıllık koşudan bess-twin'in görev tanımı çıkarıldı: günlük çevrim, günlük doluluk salınımı, ortalama doluluk, kabin sıcaklığı, ortalama C oranı. LFP'nin %80 kapasiteye inme süresi bu görevle hesaplandı. bess-twin'in 280 Ah LFP hücresi sahadaki LFP dizisini temsil ediyor.
- **Kesinti:** kırsal sahada yıl içindeki kesintiler ELDER 2024 bölge sayılarından ve ortalama sürelerinden çekildi (Kahramanmaraş için bölge verisi yok). Ayrıca 6 Şubat ve 15 Temmuz'dan başlayan, şebekesiz ve jeneratörsüz birer hafta.
- **Yakıt fiyatı:** 86 TL/L ([Paratic, 8 Aralık 2026](https://paratic.com/motorine-5-72-tl-indirim-geldi-litre-fiyati-85-50-tlye-geriledi/)).

### İkize eklenenler ve düzeltilenler

Yıllık koşu için ikize şunlar eklendi (8 test, önce kırmızı):

- Saatlik ölçülmüş hava girişi: sıcaklık, ışık ve panel üretimi, yıl boyunca.
- Birden çok kesinti.
- Şebekeden çekilen enerji.

Yıllık koşular ikizin üç sadeleştirmesini ortaya çıkardı; üçü de düzeltildi:

1. **Dolu akü güneşi yutuyordu.** Şebekesiz sahada akü tam doluyken fazla güneş "aküye girdi" sayılıyordu. Artık boşa gidiyor; düşük sıcaklıkta LFP şarj sınırı da uygulanıyor.
2. **Kapanan saha güneşle geri açılmıyordu.** Akü bitip saha kapanınca, güneş aküyü doldursa bile saha ancak AC gelince açılıyordu. Artık LVD, akü toparlanınca yükü geri bağlıyor.
3. **Eşanjör fanları soğukta da çalışıyordu.** Fanlar kışın da dönüp kabini dışarıya yaklaştırıyordu. Artık kabin 15 °C'nin altındayken duruyor (temsilî), cihaz ısısı kabini ısıtıyor.

Önceki çalışmaların sonuçları yeniden üretildi. Soğukta fanlar durunca aküden biraz daha az güç çekiliyor. Sonuçların çoğu binde birler düzeyinde değişti. En büyük fark Erzurum'un duyarlılık tablosunda: DC fanlı düzenlerin kayıp olasılığı 0,005–0,008 azaldı, Monte Carlo'da S2'nin tuttuğu pay %45'ten %47'ye çıktı. İlgili satırlar güncellendi; hiçbir bulgu değişmedi.

### Sonuçlar

**Şebekesiz saha, yıllık jeneratör yakıtı (LFP 2 dizi = 19,2 kWh, jeneratör %90'da duruyor):**

| Panel | Antalya | Kahramanmaraş | Erzurum |
|---|---|---|---|
| Yok | 6.630 L | 6.607 L | 6.498 L |
| 3 kWp | 4.686 L | 4.685 L | 4.783 L |
| 6 kWp | 3.415 L | 3.446 L | 3.705 L |
| 12 kWp | 2.937 L | 3.010 L | 3.158 L |

**Aynı saha, akü ve jeneratörün durma noktasıyla birlikte (12 kWp):**

| Akü | Jeneratör durur | Antalya | Kahramanmaraş | Erzurum | Jeneratör saati (Antalya) |
|---|---|---|---|---|---|
| 19,2 kWh | %90 | 2.937 L | 3.010 L | 3.158 L | 1.445 sa |
| 38,4 kWh | %90 | 2.818 L | 2.674 L | 2.879 L | 1.250 sa |
| 38,4 kWh | %50 | 1.539 L | 1.551 L | 1.804 L | 745 sa |
| 57,6 kWh | %90 | 787 L | 913 L | 1.324 L | 362 sa |
| 57,6 kWh | %50 | 581 L | 701 L | 1.092 L | 282 sa |

Panelsiz sahanın 6.630 L'si yılda yaklaşık 570 bin TL; 12 kWp, 57,6 kWh ve %50'de duran jeneratörle Antalya'da 581 L, yaklaşık 50 bin TL.

**LFP akünün %80 kapasiteye inme süresi (bess-twin, jeneratör %90'da duruyor, 12 kWp):** 19,2 kWh ile 7,6 / 8,3 / 9,5 yıl; 38,4 kWh ile 11,9 / 13,1 / 15,9 yıl; 57,6 kWh ile 16,1 / 17,8 / 22,8 yıl (Antalya / Kahramanmaraş / Erzurum). Küçük akü her gün derin çevrim yapıyor ve çabuk yaşlanıyor. Erzurum'un serin kabini aküyü koruyor.

**Jeneratörsüz, yalnız güneş ve akü (yılın hizmette geçen payı):** 12 kWp ve 57,6 kWh ile Antalya %94, Kahramanmaraş %92, Erzurum %81. 6 kWp ve 19,2 kWh ile %46–57.

**Şebekeye bağlı kırsal saha (3 kW):** yıllık şebeke enerjisi 30,5–31,3 MWh. 3 kWp panel bunu 5,0–5,6 MWh (%16–18), 6 kWp 8,0–9,0 MWh (%26–29) azaltıyor. Bölgenin kesintilerinde jeneratör yılda yaklaşık 65 saat çalışıyor, 103–106 L yakıyor; panel bunu %9–16 azaltıyor.

**Şebeke ve jeneratör olmadan bir hafta (kırsal saha, yük kesinti başında ayrılıyor; sahanın hizmette geçen payı):**

| Akü | Panel | Kahramanmaraş, 6 Şubat | Kahramanmaraş, 15 Temmuz | Erzurum, 6 Şubat |
|---|---|---|---|---|
| VRLA 2 dizi | yok | %4 | %4 | %4 |
| VRLA 2 dizi | 6 kWp | %50 | %66 | %32 |
| LFP 2 dizi | 6 kWp | %55 | %72 | %4 |
| LFP 4 dizi | 6 kWp | %64 | %82 | %9 |

### Bulgular

1. **Güneş paneli şebekesiz sahada jeneratörü yarıya indiriyor.** 6 kWp panel, ne aküye ne kontrole dokunmadan yakıtı üç şehirde de %43–48 azaltıyor. Güneşin az olduğu Erzurum'da bile kazanç büyük, çünkü yük gece gündüz sabit ve panel her gün bir kısmını karşılıyor.
2. **Jeneratörün nerede durduğu panel kadar önemli ve bedava.** Jeneratör aküyü %90'a kadar doldurunca ertesi günün güneşine yer kalmıyor. Bu yüzden durma noktası %90'da kalırsa daha büyük akü bazen daha çok yakıt yakıyor (6 kWp'de 2 diziden 4 diziye çıkınca). Durma noktasını %50'ye indirmek 12 kWp ve 38,4 kWh'te yakıtı %37–45 azaltıyor. Karşılığında jeneratör yılda daha sık çalışıp duruyor (331'den 403 kalkışa).
3. **Akü büyüdükçe hem yakıt hem akü ömrü iyileşiyor.** Küçük akü her gün derin çevrimle 8–10 yılda %80'e iniyor. Üç katı akü 16–23 yıl dayanıyor ve %50'de duran jeneratörü yılda 280–540 saate indiriyor.
4. **Yalnız güneş ve akü sahayı taşımıyor.** En büyük düzenle bile yılın %6–19'unda saha kapalı kalıyor ve bunun çoğu kışa düşüyor: 12 kWp ve 57,6 kWh ile Kahramanmaraş'ta haziran–eylülde kesinti yok, ocakta %20, aralıkta %25; Erzurum'da şubatta %73. Jeneratör yedek olarak kalmalı, ama yılda yüzlerce saat çalışan bir yedek olarak.
5. **Dik eğim (55°) burada işe yaramadı.** Kış üretimini artırsa da yıllık üretimi %4–5 düşürüyor; jeneratör kışı zaten kapattığı için yakıt %3–7 artıyor. Kışı kayıran eğim yalnız jeneratörsüz sahalarda anlamlı olabilir.
6. **Afette güneş geceleri kurtarmıyor ama günleri kurtarıyor.** Panel sahanın ilk kararmasını geciktirmiyor (kesinti gece başlıyor, akü sabaha kadar bitiyor). Ama gündüz sahayı geri açıyor: deprem haftasında Kahramanmaraş'ta hizmet %4'ten %50–64'e çıkıyor.
7. **Soğuk bölgede LFP'nin ısıtıcısı şart.** Erzurum'da şubatta saha kapanınca kabin donuyor ve LFP 0 °C altında şarj edilemediği için güneş aküyü dolduramıyor: hizmet %4–9'da kalıyor. Aynı koşulda VRLA %32'ye çıkıyor. İkiz ısıtıcıyı modellemiyor; ısıtıcının kendi tüketimi de hesapta yok.

**Vaka çalışmasının diliyle:**
- **Karar:** Şebekesiz ve zayıf şebekeli sahalara güneş paneli ekle. Hibrit kontrolörde jeneratörün durma doluluğunu %50–70'e indir. Bütçe varsa aküyü büyüt, LFP ise soğuk bölgede ısıtıcılı seç.
- **Gerekçe:** Panel ve kontrol ayarı birlikte yakıtı ve jeneratör saatini yarıdan fazla azaltıyor. Büyük akü hem yakıtı hem kendi yaşlanmasını azaltıyor. Afette sahayı gündüzleri ayakta tutuyor.
- **Risk ve önlemi:** Panel ve akü maliyeti hesaba katılmadı; yalnız yakıt tasarrufu var. Geri ödeme için güncel teklif fiyatları gerekiyor. Kar, gölge ve hırsızlık hesaba katılmadı.

### Jeneratörü dinlendiren kontrol

Panel eklenince kesintide jeneratör öğlen neredeyse boşta dönüyor. Burada kırsal şebekeli sahada jeneratörü o saatlerde durduran bir kural denendi. [`jenerator_kontrol.ts`](jenerator_kontrol.ts), çıktı [`sonuc/jenerator_kontrol.json`](sonuc/jenerator_kontrol.json).

**Kural (`genControl: 'sun'`).** Jeneratör üç koşul birlikte sağlanınca durur: akü %90 dolu, panelin gücü DC yükü karşılıyor, kabin klima ayarının en çok 2 K üstünde. İki durumda geri çağrılır: akü %50'ye inince ya da kabin 35 °C'ye çıkınca. Eşikler temsilî. 35 °C, cihazların normal sınırının (40 °C) 5 K altında.

**Bir haftalık kesinti; 3 kW yük, 6 kWp panel, 2 dizi LFP, 15 kVA jeneratör. Kontrolsüz → kontrollü:**

| Yer, ay | Klima: yakıt | kalkış | %30 altı yükte | Klima + DC eşanjör: yakıt | kalkış | %30 altı yükte |
|---|---|---|---|---|---|---|
| Antalya, şubat | 224 → 205 L (−%9) | 22 | 168 → 139 sa | 214 → 163 L (−%24) | 8 | 168 → 74 sa |
| Antalya, temmuz | 222 → 209 L (−%6) | 22 | 95 → 76 sa | 222 → 209 L (−%6) | 22 | 95 → 76 sa |
| Kahramanmaraş, şubat | 227 → 210 L (−%7) | 17 | 168 → 144 sa | 217 → 177 L (−%19) | 7 | 168 → 91 sa |
| Kahramanmaraş, temmuz | 219 → 204 L (−%7) | 26 | 130 → 104 sa | 219 → 205 L (−%6) | 22 | 130 → 110 sa |
| Erzurum, şubat | 238 → 226 L (−%5) | 10 | 168 → 147 sa | 230 → 209 L (−%9) | 4 | 168 → 128 sa |
| Erzurum, temmuz | 216 → 199 L (−%8) | 24 | 168 → 143 sa | 214 → 176 L (−%17) | 16 | 168 → 113 sa |

Bütün koşularda saha hiç düşmedi ve kabin en çok 35,3 °C oldu.

1. **Yalnız klimalı kabinde kazanç küçük (%5–9).** Klima yalnız AC ile çalışıyor; jeneratör durunca o da duruyor. Jeneratör aküyü boşaltmadan, klima için geri dönüyor. Aküyü iki katına çıkarmak bu yüzden hiçbir şey değiştirmiyor.
2. **DC eşanjör serin havada kazancı 1,7–2,7 katına çıkarıyor.** Kabini aküden beslenen fan soğutunca jeneratör gece aküye kadar dinlenebiliyor. Bu durumda büyük akü de işe yarıyor: Antalya, şubat, 4 dizide yakıt 214 → 150 L (−%30).
3. **Sıcak haftada eşanjör yetmiyor.** Antalya ve Kahramanmaraş'ta temmuzda kazanç %6'da kalıyor; dışarısı zaten sıcak, kompresör gerekiyor.
4. **Sıradan bir yılda etkisi az.** Bölgenin yıllık kesintileriyle (Antalya 20, Erzurum 21 kesinti) tasarruf yılda 6–8 L, bugünkü fiyatla 800 TL'nin altında. Kontrol, günlerce süren kesinti için anlamlı.
5. **Düşük yükün bir nedeni de jeneratörün boyutu.** 15 kVA jeneratör, serin havada panel olmadan da çoğu saat %30'un altında kalıyor (Kahramanmaraş, şubat, DC eşanjörlü: 168 saatin hepsi).

**Sınırlar:** Kalkışların aşınması ve kalkışta arıza ihtimali modelde yok; kalkış sayısı bu yüzden ayrıca veriliyor. Kural hava tahmini kullanmıyor. DC klimayla sonuç aşağıda, "Soğutma seçenekleri" bölümünde.

### Soğutma seçenekleri

Kesintide klima duruyor ve sıcak bölgede saha çoğu zaman aküden önce ısıdan kapanıyor. DC fan bunu azaltıyor ama tamamen çözmüyor. Burada dört seçenek daha aynı ikizde denendi: 48 V DC klima, ısı depolayan malzeme (PCM), bildirimli kesintiden önce kabini soğutmak (ön soğutma) ve doğrudan dış hava. [`sogutma.ts`](sogutma.ts), çıktı [`sonuc/sogutma.json`](sonuc/sogutma.json).

**Seçilen değerler (temsilî):**

| Seçenek | Değer | Dayanak |
|---|---|---|
| DC fan (eşanjör) | 80 W/K, 150 W | Önceki adımlardaki değer |
| Doğrudan dış hava | 300 W/K (yaklaşık 1000 m³/h), 100 W | [Filtreli bir 48 V telekom ünitesi](https://danthermgroup.com/products/dantherm-flexibox/print): 2590 m³/h'te 400 W, yarı hızda 71 W |
| DC klima | 1,85 kW, COP 3, kabin 35 °C olunca devreye girer | [48 V telekom kliması](https://www.deltaww.com/en-US/products/cooling-telecom-power-systems/TCAC-1850-Series): 1850 W, COP ≥ 3 |
| PCM | 50 kg, 30 °C'de erir, 190 kJ/kg, ısı yolu 200 W/K | Yayımlanan malzemeler yaklaşık 170–245 kJ/kg |
| Ön soğutma | Kesintiden 3 saat önce klima ayarı 18 °C | Bu çalışmanın seçimi |

Ürün değerleri arama sonuçlarındaki özetlerden alındı; veri sayfaları tek tek açılıp doğrulanmadı.

**Jeneratörsüz kırsal saha, yılda servis kaybı (2 × 200 Ah VRLA, yük LVD'de ayrılıyor):**

| Seçenek | Antalya | Diyarbakır | Ankara | Erzurum | Temmuz ortanca dayanım (Antalya) |
|---|---|---|---|---|---|
| Yalnız klima (bugün) | 3,8 | 7,8 | 1,4 | 3,4 | 2,5 sa |
| Ön soğutma | 3,4 | 6,9 | 1,3 | 3,1 | 3,3 sa (yalnız bildirimli) |
| DC fan (eşanjör) | 2,2 | 5,0 | 0,9 | 2,6 | 4,2 sa |
| DC klima | 2,2 | 4,5 | 0,9 | 2,7 | 4,0 sa |
| Doğrudan dış hava | 2,0 | 4,0 | 0,8 | 2,5 | 4,3 sa |
| PCM (50 kg) | 1,9 | 3,9 | 0,8 | 2,4 | 4,4 sa |
| DC fan + DC klima | 2,2 | 4,4 | 0,9 | 2,6 | 3,9 sa |
| DC fan + PCM | 2,1 | 4,2 | 0,9 | 2,6 | 4,2 sa |
| DC fan + ön soğutma | 2,2 | 4,9 | 0,9 | 2,6 | 4,2 sa |

LFP akü ve yükün kesinti başında ayrılmasıyla sıralama benzer: Diyarbakır'da bugün 3,5; DC fan 1,8; DC klima ve PCM 1,4; dış hava 1,3.

**Bir haftalık kesinti; 6 kWp panel, 2 dizi LFP, jeneratör güneşte dinleniyor. Yakıt (litre) ve jeneratör kalkışı:**

| Yer, ay | Yalnız klima | DC fan | Dış hava | DC klima | PCM |
|---|---|---|---|---|---|
| Antalya, temmuz | 209 (22) | 209 (22) | 209 (22) | 164 (8) | 210 (16) |
| Kahramanmaraş, temmuz | 204 (26) | 205 (22) | 201 (22) | 157 (8) | 204 (19) |
| Erzurum, temmuz | 199 (24) | 176 (16) | 144 (8) | 156 (8) | 193 (22) |
| Antalya, şubat | 205 (22) | 163 (8) | 160 (8) | 171 (8) | 197 (16) |
| Kahramanmaraş, şubat | 210 (17) | 177 (7) | 172 (7) | 184 (7) | 202 (12) |
| Erzurum, şubat | 226 (10) | 209 (4) | 206 (4) | 216 (4) | 223 (6) |

**Kesintisiz bir yılda soğutmanın elektriği (kWh):**

| | Antalya | Diyarbakır | Ankara | Erzurum |
|---|---|---|---|---|
| Yalnız klima | 4.360 | 4.138 | 3.990 | 3.540 |
| Klima + DC fan (eşanjör) | 4.204 (−%4) | 3.436 (−%17) | 3.279 (−%18) | 2.399 (−%32) |
| Klima + dış hava | 2.837 (−%35) | 2.324 (−%44) | 1.903 (−%52) | 1.061 (−%70) |

**Bulgular:**

1. **Birkaç saatlik kesintide en az servis kaybı PCM'de, hemen ardından dış havada.** İkisi de Diyarbakır'da kaybı yarıya indiriyor. PCM aküden hiç elektrik istemiyor; ısıyı erirken yutuyor.
2. **DC klima ısıdan kapanmayı bitiriyor ama aküyü yiyor.** Antalya'da DC fanla aynı sonuca geliyor; yalnız Diyarbakır gibi dışarının çok sıcak olduğu yerde fanı geçiyor (5,0 → 4,5).
3. **Uzun kesintide ve sıcakta tek işe yarayan DC klima.** Temmuzda Antalya ve Kahramanmaraş'ta haftalık yakıt kontrolsüz sahaya göre %26–28 azalıyor; fanla %6. Jeneratör artık klima için geri dönmüyor. Dört dizi aküyle %32–34.
4. **PCM uzun kesintide yardım etmiyor.** Bir kez eriyor, sonra donması için serinlik gerekiyor.
5. **Ön soğutma tek başına zayıf.** Antalya'da temmuzda yaklaşık 50 dakika kazandırıyor, yıllık kaybı %7–12 azaltıyor. Fanla birlikte katkısı neredeyse yok. Ek ekipman istemediği için fansız sahada bir ara çözüm.
6. **Serin bölgede hangisinin seçildiği az fark ettiriyor.** Ankara ve Erzurum'da fandan sonra sınırı akü koyuyor. Orada sıradaki yatırım soğutma değil, akü ya da yükü erken ayırmak.
7. **Dış hava her gün de kazandırıyor.** Soğutma elektriğini %35–70 azaltıyor; eşanjör %4–32.

**Soğutma seçim tablosu:**

| Sahanın durumu | Seçim | Neden |
|---|---|---|
| Serin ya da ılıman bölge | DC fan; hava temizse doğrudan dış hava | Sınırı artık akü koyuyor, daha pahalı soğutma kazandırmıyor |
| Sıcak ve kuru bölge, kesinti birkaç saat | Doğrudan dış hava; toz ya da bakım sorunsa PCM | Kaybı yarıya indiriyorlar |
| Sıcak ve nemli ya da tuzlu hava (kıyı) | PCM ya da DC fan (eşanjör) | Kabine dış hava girmiyor |
| Sıcak bölge, uzun kesinti, panel ve jeneratör var | DC klima | Jeneratörün klima için çalışmasını bitiriyor |
| Hiç yatırım yapılamıyorsa | Bildirimli kesintide ön soğutma | Yalnız ayar değişikliği |

Hava temizliği, toz ve nem satırları hesaptan değil, genel mühendislik bilgisinden geliyor.

**Değerler ne kadar önemli? (Diyarbakır, VRLA, yılda kayıp):** DC klima ayarı 28 / 32 / 35 / 38 °C → 4,9 / 4,6 / 4,5 / 4,3; COP 2 → 4,8. PCM 25 / 50 / 100 kg → 4,8 / 3,9 / 3,8. Dış hava 150 / 300 W/K → 4,4 / 4,0. Ön soğutma 22 / 18 / 14 °C → 7,3 / 6,9 / 6,7. PCM'de 25 kg yetmiyor, 50 kg'dan sonrası az kazandırıyor.

**Sınırlar:**
- Her kesintide PCM'in tamamen donmuş olduğu varsayıldı. Klima kabini 25 °C'de tutarken yeniden donması yaklaşık 3 saat sürüyor; art arda gelen kesintide yararı azalır. PCM'in yıllar içinde kapasite kaybetmesi yok.
- Dış havada toz, nem, tuz ve filtre değişimi modelde yok; yalnız fan gücünde pay bırakıldı. Ön soğutmada kabinde terleme riski hesaplanmadı.
- DC klimanın COP'si sabit; gerçekte dışarısı ısındıkça düşer.
- Hiçbir seçeneğin satın alma ve montaj fiyatı yok. Tablo teknik bir sıralama, maliyet sıralaması değil.

**Düzeltilen hata: klimanın elektriği.** İkiz, ana klimanın elektriğini attığı ısıya göre değil, kabindeki ısıya sabit bir pay ekleyerek hesaplıyordu. Duvardan kaybedilen ısı düşülmediği için klima fazla yakıyor görünüyordu. Bu adımda yazılan bir testle ortaya çıktı ve düzeltildi. Hibrit saha ve jeneratör çalışmaları yeniden koşuldu: haftalık yakıt en çok %7, panelsiz şebekeli sahanın yıllık enerjisi %5–8 azaldı. Servis kaybı, dayanım ve şebekesiz sahanın sayıları değişmedi. Bulguların yönü aynı.

### Sınırlar

- Tek yıl (2023), tek bir ışınım kaynağı (PVGIS SARAH-3).
- PVGIS panel üstündeki karı hesaba katmıyor; Erzurum'un kış üretimi gerçekte daha düşük olabilir. Gölge de yok.
- Panel modeli sade: ges-twin'in kayıp zinciri, sabit eğim, şarj kontrolörü sabit verimli.
- Şebekesiz sahada jeneratör kontrolü yalnız iki eşikle çalışıyor. Asgari çalışma süresi, hava tahmini ya da kalkış sayısının jeneratör aşınmasına etkisi yok.
- Şebekeye bağlı sahada akü günlük kullanılmıyor (yalnız kesintide). Fazla güneş şebekeye verilmiyor ve boşa gidiyor.
- LFP ısıtıcısı modellenmedi. LFP yaşlanması bir yılın ortalama göreviyle hesaplandı; temsilci hücre bess-twin'in 280 Ah hücresi.
- Maliyet: yalnız yakıt TL'ye çevrildi. Panel, akü, montaj ve bakım maliyeti yok.
