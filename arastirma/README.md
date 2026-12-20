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

