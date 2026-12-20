# Araştırma: Kesintide soğutmayı kim besler?

**Telekom sahalarında akü otonomisi ile ısıl dayanım arasındaki denge**

> Durum: çerçeve ve ilk hesap (Aralık 2026). Neyin neden yapıldığı [gunluk.md](gunluk.md) dosyasında adım adım anlatılır.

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
| Bölgesel kesinti süresi ve sıklığı (OKSÜRE/SAIDI, OKSIK/SAIFI) | TEDAŞ Dağıtım Sektörü Raporu 2024, ELDER Sektör Raporu 2024, EPDK | ⏳ Raporlar var, bu ortamdan indirilemedi |
| Cihaz çalışma sıcaklığı sınıfları | ETSI EN 300 019-1-3, Tablo 1 | ⏳ Bu ortamdan indirilemedi; ilk hesapta 45 °C yer tutucu |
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
- Parametreler temsilîdir: kabin ısıl kütlesi, zarf iletkenliği, cihaz ısısı.
- 45 °C bir yer tutucudur.
- Otonomi sabit 4 saat alındı; eşanjör fanının aküden çektiği enerji henüz hesaba katılmadı.
- Ölçümle doğrulanmadı.
