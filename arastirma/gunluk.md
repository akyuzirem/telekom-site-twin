# Araştırma günlüğü

Bu dosya, çalışmanın her adımında neyin neden yapıldığını anlatır. En yeni adım en alttadır.

## 1. Konunun seçilmesi

İlk düşünce, veri merkezi UPS bataryalarını şebekeye frekans hizmeti için açmaktı. Ancak veri merkezleri daha şebeke bağlantısı için yıllarca bekliyor; şebekeye hizmet satmak bugünün sorunu değil. Bu yüzden konu, sahanın *içindeki* bir dengeye çevrildi: kesinti anında akü, soğutma ve kesintisiz güç arasındaki denge.

Bu konunun seçilmesinin dört nedeni var:

- Telekom enerji vaka çalışmasının üç başlığını aynı anda kapsıyor: kesintisiz güç, soğutma, enerji sistemi.
- İki ikizi birden kullanıyor: telekom-site-twin (saha, kabin, kesinti senaryosu) ve bess-twin (akü modeli).
- Önce baz istasyonunda derinlemesine yapılıp sonra veri merkezine taşınabiliyor.
- Şebeke iznine ya da piyasa kurallarına bağlı değil.

## 2. Bu gerçek bir sorun mu?

Modele geçmeden önce sorunun gerçek olup olmadığını araştırdık.

- **2023 depremi:** Basına yansıyan açıklamalara göre bölgede baz istasyonlarının bir kısmı hasar gördü. Ancak iletişimin uzun süre kesilmesinin ana nedeni enerjiydi: aküler 2–8 saatte boşaldı, jeneratörlere birkaç saatte bir yakıt taşımak gerekti. Kaynaklar sayılarda birbirini tutmuyor, bu yüzden çalışmada yalnız şu nitel sonucu kullanıyoruz: *uzun kesintide sahayı enerji ayakta tutuyor ya da düşürüyor.*
- **Veri merkezleri:** Uptime Institute'un yıllık kesinti analizlerine göre ciddi kesintilerin en büyük nedeni güç sorunları. Üretici teknik notlarında chiller'ın yeniden başlamasının dakikalar sürdüğü, yoğun salonlarda sıcaklığın hızla yükseldiği anlatılıyor.
- **Kabin ısınması:** Telekom kabinlerinin soğutması üzerine ABD patentleri, klimanın kesintide durduğunu ve kabinin "20 dakika ile 1 saat" içinde ısıl kapanmaya gidebildiğini yazıyor. Bu bir ölçüm değil, bir iddia. Bunu kendi modelimizle sınamak çalışmanın bir parçası oldu.
- **Kim önemsiyor:**
  - Operatörler: baz istasyonlarına serbest soğutma ve güneş enerjisi yatırımları kamuya açık sürdürülebilirlik sayfalarında yer alıyor.
  - GSMA'nın vaka çalışmaları.
  - Soğutma ve güç üreticileri: konuya teknik notlar ayırıyorlar.
- **Akü ve sıcaklık:** VRLA akünün ömrü her ~8 °C'de yarıya iner. Kural yaygın, ama atıf yapılan IEEE standartlarının asıl maddesi henüz doğrulanmadı.

**Bu adımın sonucu:** Sorun gerçek ve güncel. Ancak kamuya açık, *ölçülmüş* bir "kesintide kabin sıcaklığı" çalışmasına rastlamadık. Çalışmanın katkısı tam bu boşlukta olabilir.

## 3. Veri

- **İklim:** NOAA'nın saatlik istasyon verisi (ISD-lite) AWS açık veri deposundan indirilebildi. 2024 için Antalya, Diyarbakır, Ankara ve Erzurum indirildi. Diyarbakır'da 2024'te 40 °C'yi aşan 102 saat var, Antalya'nın en yükseği 43 °C.
- **Kesinti istatistikleri:** Türkiye'de bölgesel ortalama kesinti süresi ve sıklığı (OKSÜRE, OKSIK) TEDAŞ ve ELDER sektör raporlarında var. Ancak bu raporlar, ETSI standardı ve ilgili bir arXiv makalesi bu çalışma ortamından indirilemedi. Bunlar sonraki adımda elle ya da ağ izni verilerek okunacak. O zamana kadar bu değerler yer tutucu.

## 4. İlk hesap

Amaç, büyük bir model kurmadan önce sorunun büyüklüğünü görmekti. Bu depodaki kabin modeli kullanıldı:
- tek ısıl kütle: 600 kJ/K,
- kapalı kabin zarf iletkenliği: 20 W/K,
- kırsal şablonun DC eşanjörü: 80 W/K.

Bunlar gerçek 2024 sıcaklıklarıyla birleştirildi. Jeneratörsüz bir kesinti yılın her 3 saatinde bir başlatıldı ve kabinin 45 °C'ye ne zaman ulaştığına bakıldı ([ilk_hesap.py](ilk_hesap.py)).

**Sonuç:**
- Kapalı kabin (fan yok) her şehirde, yılın her mevsiminde 2–3 saatte sınıra ulaşıyor.
- Aküden beslenen bir DC eşanjör, Ankara'da ve Erzurum'da sorunu büyük ölçüde çözüyor.
- Antalya'da ve Diyarbakır'da temmuzda eşanjöre rağmen kesintilerin yaklaşık yarısı 4 saat içinde sınırı aşıyor.

**Neden önemli:** Sıcak bölgelerde sahayı düşüren şey akünün bitmesi değil, kabinin ısınması olabilir. Bu durumda daha büyük akü almak sorunu çözmez; soğutmanın aküyle nasıl besleneceği ya da yükün nasıl ayrılacağı çözer. Asıl soru budur.

**Bu hesabın eksikleri:**
- Parametreler temsilî.
- 45 °C yer tutucu.
- Eşanjör fanının akü tüketimi ve gerçek otonomi henüz modele bağlı değil.

Sıradaki adım, bunu telekom-site-twin'in zamanlı simülasyonuyla (akü SoC'si, LVD, eşanjör fanı) birlikte yapmak.

## Kaynaklar

- Deprem ve iletişim:
  - [NTV](https://www.ntv.com.tr/ntvpara/deprem-sonrasinda-telefonlar-neden-cekmedi-ne-yapilmali,NExp896NmkeRhDqYv2V6FA)
  - [Sözcü, BTK Başkanı](https://www.sozcu.com.tr/btk-baskani-asil-problem-elektrik-kesintisi-akaryakit-ve-hava-kosullariydi-wp7636135)
  - [Paratic](https://paratic.com/deprem-bolgesindeki-2451-baz-istasyonu-calismiyor/)
- Uptime Institute kesinti analizleri:
  - [2025 basın bülteni](https://www.businesswire.com/news/home/20250506733553/en/Uptime-Announces-Annual-Outage-Analysis-Report-2025)
  - [2026 özeti, The Register](https://www.theregister.com/a/5239951)
- Kabin soğutması patentleri:
  - [US 9071078](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9071078)
  - [US 8313038](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8313038)
- Veri merkezi soğutmasının kesintide sürdürülmesi:
  - [Schneider Electric blog](https://blog.se.com/datacenter/architecture/2014/09/25/ensure-data-center-cooling-system-can-ride-power-failure)
  - [Vertiv teknik notu](https://www.vertiv.com/en-us/insights/articles/white-papers/keep-cooling-running-even-when-power-conditions-change/)
  - [ACHR News](https://www.achrnews.com/articles/157407-the-heat-is-on-but-the-cracs-are-off-now-what)
- Akü ve sıcaklık:
  - [Schneider SSS](https://www.se.com/us/en/faqs/FA158934/)
  - [Vertiv/Battcon](https://www.vertiv.com/48e149/globalassets/documents/battcon-static-assets/2004/accelerated-life-testing--does-it-satisfy-vrla-user-and-designer-needs.pdf)
- Kesinti istatistikleri (okunacak):
  - [TEDAŞ 2024 sektör raporu](https://www.tedas.gov.tr/FileUpload/MediaFolder/ff204253-90d1-4560-8946-cdc529dceff2.pdf)
  - [ELDER 2024 sektör raporu](https://www.elder.org.tr/Webkontrol/IcerikYonetimi/Dosyalar/elder-elektrik-dagitim-sektor-raporu-2024_icerik_g815_bP1PYyGN.pdf)
- Ortam sınıfları (okunacak): [ETSI EN 300 019-1-3](https://www.etsi.org/deliver/etsi_EN/300001_300099/3000190103/02.04.01_60/en_3000190103v020401p.pdf)
- İklim verisi: [NOAA ISD (AWS açık veri)](https://registry.opendata.aws/noaa-isd/)
