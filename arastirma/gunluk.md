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

## 5. Belgeler okundu: varsayımlar sağlam çıktı

Çalışma ortamına dört siteye erişim izni eklendi. Ardından ilk hesaptaki üç yer tutucu, birincil kaynaklarla kontrol edildi.

- **45 °C nereden geliyor?** ETSI EN 300 019-1-3 (V2.4.1, Tablo 1), sıcaklığı kontrol edilen yerler (sınıf 3.1) için normal çalışmayı +5…+40 °C olarak tanımlar. Standardın notu açık: *"İstisnai koşullar, sıcaklık kontrol sisteminin arızasından sonra oluşabilir."* Bu istisnai durum için üst sınır **+45 °C**. Yani ilk hesapta yer tutucu olarak seçtiğimiz değer, standardın tam olarak "soğutma durdu" durumu için verdiği sınır çıktı. Gerçek cihazın kapanma sıcaklığı üreticiye göre değişir; 45 °C, standardın garanti ettiği dayanım sınırıdır.
- **Kabin parametreleri uydurma mı?** Petraglia ve arkadaşlarının *Energy* dergisinde yayımladığı çalışma (2015, cilt 89, s. 75–83), İtalya'da gerçek bir baz istasyonu kabininin ısıl modelini kurup ölçümle doğrulamış. Makaledeki değerler şöyle:
  - duvarlar 30 m² × 0,7 W/m²K ≈ **21 W/K**,
  - cihaz ve iç yapının ısıl kütlesi yaklaşık **600 kg hava eşdeğeri**, yani yaklaşık 600 kJ/K.

  telekom-site-twin'deki değerler 20 W/K ve 600 kJ/K. Yani ikizin kabin modeli, ölçümle doğrulanmış yayımlanmış bir modelle aynı büyüklükte. Makaledeki kabinde cihaz ısısı 3000 W; bizim kırsal şablonda içeride kalan ısı yaklaşık 1500 W. Dolayısıyla bizim sonuçlarımız ısınma hızı açısından iyimser tarafta.
- **Türkiye'de kesintiler ne kadar sürüyor?** TEDAŞ'ın 2024 Dağıtım Sektörü Raporu (Şekil 13–16) Türkiye için 2024 değerlerini veriyor:
  - **bildirimsiz** kesinti: kullanıcı başına yılda **1099 dakika**, **17,8 kez**,
  - **bildirimli** kesinti: yılda **721 dakika**, **3,37 kez**.

  Buradan ortalama süreler çıkıyor: bildirimsiz bir kesinti ortalama **~62 dakika**, bildirimli bir kesinti ortalama **~3,6 saat** sürüyor. Aynı rapordaki karşılaştırmaya göre Türkiye'nin bildirimsiz kesinti süresi, raporda yer alan Avrupa ülkelerinin hepsinden yüksek. Ancak Avrupa değerleri 2018'e ait, yani bu bir yıl karşılaştırması değil.

**Bu adımın sonucu:** Ortalama bildirimli kesinti (3,6 saat), ilk hesapta sıcak bölgelerde DC eşanjörlü kabinin temmuzda 45 °C'ye ulaşma süresiyle (3,5–4,1 saat) aynı büyüklükte. Yani bu sınır uç bir senaryo değil: Türkiye'deki *sıradan* bir bildirimli kesintinin süresine denk düşüyor.

**Hâlâ eksik olan:** Dağıtım bölgesi bazında kesinti verisi (ELDER raporu; sitesi farklı bir adresten açılıyor) ve kesinti sürelerinin dağılımı. Ortalamalar elimizde, dağılım yok. Monte Carlo'da bunun için varsayılan bir dağılım kullanılacak ve bu açıkça yazılacak.

## 6. İkizin kendi simülasyonuyla: ısı mı, akü mü?

İlk hesap yalnız kabin sıcaklığına bakıyordu. Asıl soru ise *hangisinin önce geldiği*: akünün bitmesi mi, kabinin ısınması mı?

Bu soruyu cevaplamak için ayrı bir model yazmak yerine telekom-site-twin'in zaten var olan zamanlı simülasyonu kullanıldı. Bu simülasyonda kabin ısısı, akünün dolum durumu, LVD kademeleri ve eşanjör fanının aküden çektiği güç birbirine bağlı. Böylece öğretici ikiz ile araştırma aynı kodu kullanıyor; araştırmanın sonucu uygulamada da görülebilecek.

**Simülasyona eklenen tek şey:** ETSI'nin 45 °C sınırı (katman 1'de, kaynağıyla birlikte). Kabin bu sınırı geçtiği an artık sonuçta `overheatMin` olarak kaydediliyor ve olay günlüğüne yazılıyor. Önce bunu sınayan iki test yazıldı ve testlerin başarısız olduğu görüldü, sonra kod yazıldı:
- sıcak bir günde klimasız kabin, akü bitmeden sınırı geçiyor;
- soğuk bir günde sahayı akü bitiriyor.

**Deney ([calisma.ts](calisma.ts)):**
- 4 şehir × 3 soğutma düzeni × 2 akü kimyası;
- her biri için 2024'ün her 3 saatinde bir kesinti;
- toplam yaklaşık 70.000 simülasyon, birkaç saniyede.

Kesinti süreleri için TEDAŞ'ın ortalamaları kullanıldı. Sürelerin dağılımı bilinmediği için üstel dağılım varsayıldı.

**Beklenmedik sonuç:** Yalnız klimalı bir kabinde VRLA ile LFP *tamamen aynı* sonucu veriyor (adım 7'deki düzeltmeden sonra: temmuz medyanı aynı, olasılıklar arasında 1–2 puan fark). Çünkü saha akü bitmeden ısıdan düşüyor: temmuzda dört şehirde de, yıl boyunca bakıldığında Erzurum'da bile kesintilerin çoğunda. Yani bu tür sahada akü yatırımı kesinti dayanımını hiç artırmıyor. Isıyı dışarı atacak, aküden beslenen küçük bir DC fan (150 W) tabloyu değiştiriyor. Ama sıcak şehirlerde temmuzda o da yetmiyor ve daha büyük akü, darboğazı soğutmaya kaydırıyor.

Çalışmanın ana cümlesi artık şu olabilir: **"Sıcak bölgelerde kesinti dayanımını akü değil, kesintide çalışabilen soğutma belirliyor."**

**Sıradaki sorular:**
- Hangi yük ayırma (LVD) stratejisi kabini serin tutar? Isı yükünü erken düşürmek dayanımı uzatır mı?
- Akünün sıcaklıkla yıpranması (bess-twin) hesaba girince tablo nasıl değişiyor?
- Karar haritasının görselleştirilmesi.

## 7. Yük ayırma ve modelde bulunan bir hata

Bir önceki adım şunu gösterdi: klimalı kabinde sahayı akü değil ısı düşürüyor. Bu da doğal bir soru doğurdu: Isıyı azaltmanın aküye dokunmayan bir yolu var mı? Sahada ayrılabilen kritik olmayan yük (kapasite katmanları gibi) hem aküden güç çekiyor hem de kabini ısıtıyor.

**Modelde bulunan hata.** Bu soruyu sorarken simülasyonda bir eksiklik fark ettik: LVD-1 yükü ayırdığında akü daha az güç veriyordu, ama ayrılan cihazlar kabini ısıtmaya *devam ediyordu*. Bu fiziksel olarak yanlış. Düzeltme için önce bir test yazıldı ("ayrılan cihaz kabini ısıtmaz, erken ayırma ısınmayı geciktirir"), kırmızı görüldü, sonra kod düzeltildi.

Düzeltme bir önceki adımın sayılarını da değiştirdi. Örneğin klima + DC eşanjörlü bir kabinde temmuzda ısının önce geldiği kesintilerin payı Antalya'da %40'tan %29'a düştü. Çünkü akü azalınca LVD-1 yükü ayırıyor ve kabin artık daha az ısınıyor. Ana sonuç değişmedi, sayılar güncellendi. Hatayı belgelemek, sonucu sessizce değiştirmekten daha değerli; o yüzden burada açıkça yazıldı.

**Yeni seçenek.** Simülasyona yükün ne zaman ayrılacağı eklendi (`shedOn`):
- bugünkü gibi yalnızca LVD-1'de;
- kabin ETSI'nin normal sınırı olan 40 °C'yi geçince;
- kesinti başlar başlamaz.

**Deney ([yuk_ayirma.ts](yuk_ayirma.ts)).** 4 şehir × 2 soğutma × 3 politika, VRLA akü, 2024'ün bütün kesintileri.

**Sonuç:**
- Kritik olmayan yükü kesintinin başında ayırmak, sahanın ayakta kalma süresini 1–2 saat uzatıyor.
- Aküden beslenen bir DC fanla birlikte, temmuzda Antalya'da bildirimli bir kesintinin servis kaybettirme olasılığı %50'den %24'e iniyor.
- Aküyü VRLA'dan LFP'ye çevirmek ise yalnız klimalı kabinde bu olasılığı hiç değiştirmiyor.

**Bedeli:** Kesinti boyunca saha yalnızca temel hizmet veriyor. Sıcaklığa göre ayırmak bir orta yol: önce 2–3 saat tam hizmet veriliyor, ama kazanç daha küçük kalıyor.

**Vaka çalışmasının diliyle:**
- **Karar:** Sıcak bölgelerde kesinti dayanımı için önce kesintide çalışan soğutmaya (DC fan) ve kesinti başında yük ayırmaya yatırım yap; akü yükseltmesini sonraya bırak.
- **Gerekçe:** Klimalı kabinde sahayı ısı düşürüyor. Fan ve yük ayırma riski yaklaşık yarıya indiriyor. Akü yükseltmesi ısı darboğazını çözmüyor.
- **Risk ve önlemi:** Erken yük ayırma kesintide kapasiteyi düşürür. Bu yüzden önce sıcaklığa göre ayırma denenmeli, kritik bölgelerde ise erken ayırmaya geçilmeli.

## 8. Akü ömrü: kabin yıl boyunca ne kadar sıcak çalışabilir?

Şimdiye kadar hep kesinti anına baktık. Ama operatörün her gün verdiği bir karar daha var: kabin klimasının ayar noktası. Ayar noktasını yükseltmek klimayı daha az çalıştırır, elektrik faturası düşer. Buna karşılık akü yıl boyunca daha sıcak durur ve daha çabuk yıpranır. Bu adımda bu dengeyi ölçtük. Burada iki ikizi birlikte kullandık: kabin ve soğutma telekom ikizinden, LFP yaşlanma modeli BESS ikizinden geldi.

**Yöntem.** 2024'ün 8784 saatinin her biri için ikizin kararlı durum soğutma hesabı yürütüldü. Böylece her saat kabin sıcaklığı ve soğutmanın çektiği güç bulundu. Akünün kabin havasıyla aynı sıcaklıkta olduğu kabul edildi.

**İkizde bulunan bir eksik.** Telekom ikizi akü ömrünü *ortalama* sıcaklıktan hesaplıyordu. Oysa yıpranma sıcaklıkla üstel artıyor: yarısı 25 °C, yarısı 45 °C geçen bir yıl, sürekli 35 °C geçen bir yıldan daha yıpratıcı. Bu yüzden önce bir test yazıldı ("dalgalanan sıcaklık, ortalamasının söylediğinden hızlı yıpratır"), kırmızı görüldü, sonra saat saat toplayan `calendarLifeFromTemps` eklendi. Bu küçük bir ayrıntı gibi görünüyor ama sonucu değiştiriyor: Erzurum'da yalnız eşanjörlü bir kabinde ortalama "akü 10 yıl gider" diyor, saatlik hesap 7,1 yıl diyor.

**İki ikiz farklı konuştu.** LFP için telekom ikizinde basit bir kural vardı (her 20 °C'de ömür yarılanır). BESS ikizinde ise daha ayrıntılı bir model var: kayıp zamanın karekökü ile büyür, sıcaklık etkisi Arrhenius denklemiyle girer, dolu tutulan akü daha hızlı yaşlanır. Değişen sıcaklıkta bu modelin nasıl toplanacağını türettik: kayıp a·k(T)·√t ise kaybın karesi a²·k² hızında büyür, yani sıcaklığın etkisi k'nin karesel ortalamasıyla girer. İki model farklı sayılar verdi, ama aynı yönü gösterdi. Bu, sonucun tek bir modelin varsayımına dayanmadığını gösteriyor.

**Sonuç:**
- 25'ten 30 °C'ye çıkmak soğutma enerjisini dört şehirde de %15–17 azaltıyor.
- VRLA'da bunun bedeli 1,2–2,6 yıl akü ömrü. LFP'de bedel çok küçük ya da hiç yok.
- Kesintide servis kaybetme olasılığı ayar noktasıyla neredeyse değişmiyor (Antalya %31–33), ama kaybın ısıdan gelme payı artıyor.

**Vaka çalışmasının diliyle:**
- **Karar:** VRLA'lı sahalarda ayar noktası 25 °C'de kalsın. LFP'ye geçilen sahalarda ayar noktası 30 °C'ye çıkarılabilir; enerji tasarrufu bu geçişin gerekçelerinden biri olur.
- **Gerekçe:** Aynı enerji tasarrufu VRLA'da aküyü 2–3 yıl erken değiştirmeye mal oluyor, LFP'de olmuyor.
- **Risk ve önlemi:** Sıcak kabinde kesinti daha sıcak başlar ve Antalya gibi yerlerde kaybın ısıdan gelme payı artar. Bu yüzden yüksek ayar noktası, kesintide çalışan DC fan ve yük ayırmayla (adım 7) birlikte uygulanmalı.

## 9. Karar haritası

Buraya kadar her adım kendi tablosunu üretti. Bir karar verecek kişi için bunları tek bakışta okunur hale getirmek gerekiyordu. Bu yüzden iki çalışmanın sonuçlarını tek bir ısı haritasında topladık: satırlar önlemler, sütunlar şehirler, hücreler bildirimli bir kesintinin sahayı servis dışı bırakma olasılığı.

**Neden bu biçim.** Okuyucunun yapacağı iş karşılaştırma: "hangi önlem, hangi şehirde, ne kadar". Tek renk tonlu bir ölçek (açık = düşük risk, koyu = yüksek risk) ve her hücrede yazılı değer, hem renge hem sayıya bakan okuyucu için yeterli. Bir sütun da her önlemin bedelini adıyla yazıyor; fiyat koymadık, çünkü elimizde kaynağı olan bir fiyat yok.

**Neyi dışarıda bıraktık.** Yalnız eşanjörlü kabin: sıcak aylarda kabin kesintiden önce zaten 45 °C'nin üstünde. Bu ölçü o saatleri saymadığı için bu satır olduğundan iyi görünürdü. Yanıltıcı bir satırı göstermektense çıkarmayı seçtik ve nedenini yazdık.

**Okunan sonuç:** En pahalı görünen önlem (akü değişimi) klimalı kabinde hiçbir şey kazandırmıyor; en ucuz iki önlem birlikte riski sıcak bölgelerde yarıya indiriyor.

## 10. Araştırmayı uygulamaya taşımak

Bulgular yalnız betiklerde kalırsa okuyan kişi onları deneyemez. Bu yüzden uygulamanın "Kesinti senaryosu" sayfasına iki şey eklendi:
- **Yük ayırma seçimi:** kritik olmayan yük akü azalınca (LVD-1), kabin 40 °C olunca ya da kesinti başlar başlamaz ayrılabiliyor. Bu, 7. adımdaki üç politikanın aynısı.
- **45 °C cihaz sınırı:** kabin sıcaklığı grafiğinde akü sınırının yanında ETSI sınıf 3.1'in istisnai sınırı çizgi olarak görünüyor. Sonuç kutusunda sınırın kesintinin kaçıncı saatinde aşıldığı yazıyor.

Örnek: kırsal saha, sıcak iklimde temmuz, saat 15:00'te başlayan 4 saatlik kesinti, jeneratör arızalı. Yük yalnız LVD-1'de ayrılırsa kabin 2 sa 10 dk sonra 45 °C'yi aşıyor ve saha 3 sa 57 dk sonra düşüyor. Yük kesinti başında ayrılırsa sınır 3 sa 02 dk sonra aşılıyor ve saha kesinti bitene kadar ayakta kalıyor. Uygulamada bu iki durumu art arda oynatmak, haritadaki farkı tek bir kesinti üzerinde gösteriyor.

## 11. Bölge verisi: Türkiye ortalaması yerine her şehrin kendi kesintileri

Buraya kadar bütün şehirleri Türkiye ortalamasıyla hesapladık, çünkü ELDER raporuna ulaşamıyorduk. Sitesi isteği başka bir adrese yönlendiriyordu ve o adres çalışma ortamının izin listesinde yoktu. İzin eklenince eski bağlantının da artık geçersiz olduğu ortaya çıktı. Raporu sitenin rapor sayfasından bulduk (2024 raporu, s. 13–14).

**Rapordan ne aldık.** Her dağıtım bölgesi için müşteri başına yıllık toplam kesinti süresi (OKSÜRE) ve kesinti sayısı (OKSIK), bildirimli ve bildirimsiz ayrı ayrı. Birini ötekine bölünce bir kesintinin ortalama süresi çıkıyor. Bizim 4 şehrimizin bölgeleri birbirinden çok farklı: Ankara'da bildirimli kesinti yılda 1,4 kez ama ortalama 5 saat; Diyarbakır'da yılda 12,8 kez.

**Yeni bir ölçü.** Sıklık elimize geçince "bir kesinti sahayı düşürür mü?" sorusunun yanına "bu saha yılda kaç kez servis kaybeder?" sorusunu da koyabildik. Hesap basit: her kesinti türü için yılda kaç kez olduğu ile bir kesintinin servis kaybettirme olasılığı çarpılıyor ve toplanıyor. Simülasyon değişmedi; aynı kesinti taraması, yalnız sonuç bölgenin kesinti dağılımıyla tartıldı.

**Ne bulduk:**
- Sahanın yeri iklimden daha çok fark ediyor: Diyarbakır'da bugünkü düzen yılda 7,8 kez servis kaybediyor, Antalya'da 3,8. Fark sıcaklıktan değil, kesinti sayısından.
- Ana sonuç değişmedi: LFP tek başına bir şey kazandırmıyor; DC fan ve yük ayırma birlikte kaybı %54–67 azaltıyor.
- Önlemlerden sonra kalan riskin çoğu bildirimli kesintilerden geliyor. Bunlar önceden biliniyor. Bu da araştırmaya yeni bir öneri ekledi: kalan risk için ekipman yatırımı değil, bildirimli kesinti takvimine göre mobil jeneratör planlaması.

**Vaka çalışmasının diliyle:**
- **Karar:** Önlemlere önce kesintinin sık olduğu bölgelerden başla; Diyarbakır gibi bir bölgede bir saha, Ankara'dakinin beş katından fazla servis kaybediyor.
- **Gerekçe:** Aynı önlem kesintinin sık olduğu yerde yılda daha çok servis kaybını önlüyor (Diyarbakır'da 5,2, Ankara'da 0,9 kez).
- **Risk ve önlemi:** Bölge ortalaması kırsal hattı olduğundan iyi gösterebilir. Sahanın kendi kesinti kaydı (saha alarm geçmişi) varsa bölge ortalamasının yerine o kullanılmalı.

## 12. Aşama 2: veri merkezi

Telekom kabininin sonucu şuydu: sahayı akü değil, duran soğutma düşürüyor. Bunu veri merkezine taşıdık, çünkü orada aynı sorun daha keskin. Sunucular UPS'te, ama soğutma genelde değil.

**Önce kaynak aradık.** Konuya tam oturan bir çalışma bulduk: Schneider Electric'in White Paper 179'u, "Data Center Temperature Rise During a Cooling System Outage" (2013). Çalışma bir örnek salonun bütün ölçülerini, sonuçlarını grafik ve tablo olarak veriyor. Bir de veri merkezi laboratuvarında yapılmış bir deney çalışması okuduk (Tradat ve diğerleri, IEEE ITherm 2018). Bu çalışma jeneratörün soğutmayı geri getirmesinin 10–20 saniye ya da daha uzun sürebildiğini söylüyor. İkisine erişmek için çalışma ortamının izin listesine iki site eklendi.

**Model.** Telekom kabinindeki tek düğümlü ısıl modeli üç düğüme genişlettik: salon havası, sunucuların katı kısımları ve soğuk su. Çalışmanın kendisi de aynı türden bir "iyi karışmış hava" modeli kullanıyor. Önce testler yazıldı (kırmızı), sonra model.

**Kalibrasyon: üç deneme.**
- *Birinci deneme:* Modeli, çalışmanın Tablo 2'sindeki depo hacimlerine ve iki sıcaklık değerine oturtmaya çalıştık. Uyum zayıf çıktı ve parametreler arama sınırlarına dayandı. Sınıra dayanan parametre, modelin bir şeyi eksik anlattığının işareti.
- *İkinci deneme:* Depoyu katmanlı (soğuk su altta, sıcak su üstte) modelledik ve soğutucunun tam kapasiteye çıkış süresini ekledik. Uyum düzelmedi; ayrıca enerji korunum testi bir hatayı yakaladı (kısmi akışta ısı kayboluyordu). Hata düzeltildi.
- *Üçüncü deneme:* Çalışmanın grafiklerini görüntüye çevirip eğrileri okuduk. İki şey öğrendik: salon kesintiden önce 27,5 °C'de başlıyor (bizim arama sınırımız 27'ydi, parametre bu yüzden sınıra dayanıyordu), ve eğriler suyun karışık davrandığını gösteriyor. Karışık su modeline döndük ve 8 eğri noktasına oturttuk. Ortalama hata 0,86 °C oldu; parametreler fiziksel olarak makul çıktı.

**Doğrulama.** Tablo 2'yi kalibrasyondan çıkarıp ayrı bir sınav olarak kullandık. Model eğilimi doğru veriyor ama gereken depoyu %15–42 küçük buluyor. Bunu gizlemek yerine modelin ne için kullanılabileceğini daralttık: önlemleri karşılaştırmak ve sınırın ne zaman aşıldığını bulmak için evet, depo boyutlandırmak için hayır.

**Sonuç:**
- Kabin başına 8 kW'ta salon 27 saniyede, 20 kW'ta 10 saniyede 32 °C'yi aşıyor. UPS aküsü dakikalarca yeterken soğutma saniyeler içinde yetersiz kalıyor.
- Tek bir önlem yetmiyor. Fan ve pompaları UPS'e almak, soğuk su deposu ve hızlı soğutucu birlikte sınırı 8 kW'ta 4 dakikaya, 12 kW'ta 2,6 dakikaya öteliyor.
- Fan ve pompaları UPS'e almanın akü bedeli BT yükünün yaklaşık %10'u.

**Vaka çalışmasının diliyle:**
- **Karar:** Yüksek yoğunluklu salonlarda soğutmanın hareketli kısımlarını (fan, pompa) UPS'e al ve soğuk su deposu ekle; hızlı kalkan soğutucuyu yeni yatırımlarda seç.
- **Gerekçe:** UPS aküsü dakikalarca yetiyor, salon ise saniyeler içinde sınırı aşıyor. Depolanan soğuk ancak fan ve pompa çalışırsa kullanılabiliyor. Bunun bedeli UPS aküsünde yaklaşık %10 artış; soğutucunun tamamını UPS'e almak ise %30.
- **Risk ve önlemi:** Model salonu tek sıcaklıkla anlatıyor ve depoyu olduğundan küçük buluyor. Gerçek bir tasarımda depo hacmi CFD ve üretici verisiyle doğrulanmalı.

**Telekomla bağlantı:** İki ölçekte de aynı ders çıktı. Kesinti dayanımını akünün büyüklüğü değil, soğutmanın kesintide çalışıp çalışmadığı belirliyor. Telekom kabininde bunun cevabı aküden beslenen bir DC fan, veri merkezinde UPS'ten beslenen fan ve pompalar artı soğuk su deposu.

## 13. Duyarlılık: sonuçlar varsayımlara ne kadar bağlı?

Modeldeki birçok değer ölçülmedi, seçildi. Bir bilimsel çalışmanın vermesi gereken cevap: bu değerler değişirse sonuç değişir mi? Bunu iki yolla sınadık.

**Ne yaptık?**
- İkize küçük bir ek yapıldı: kabinin ısı sığası ve duvar iletkenliği artık saha başına değiştirilebiliyor (önce kırmızı test). Önceden sabit sayılardı.
- *Tek tek değiştirme:* On varsayımın her biri (ısı sığası, duvar iletkenliği, yükün ısıya dönen payı, DC yük, akü sağlığı, güneş, eşanjör, ayrılabilir yük, ayar noktası, kesinti süresi dağılımı) düşük ve yüksek değerine çekildi.
- *Monte Carlo:* 200 kez on varsayımın hepsi birlikte rastgele seçildi ve üç sonucun kaç örnekte tuttuğu sayıldı.
- *Kesinti süresi dağılımı:* Ana çalışma sürelerin üstel dağıldığını varsaymıştı. Aynı ortalamayla Weibull dağılımı denendi.
- *Veri merkezi:* Kalibrasyonla bulunan değerler ve salon ölçüleri ±%30 değiştirildi.

**Ne bulduk?**
- DC fan + erken yük ayırma 200 örneğin hepsinde riski azaltıyor (en kötü örnekte %7), ama ne kadar azalttığı varsayımlara bağlı: örneklerin ortadaki %90'ında %14 ile %73 arası. Sıcak bölgede ortanca %47. "Yarıya indirir" yerine "üçte bir ile üçte iki arasında azaltır" demek daha dürüst.
- Önlemin sonucu kabinin bilinmeyen ısıl özelliklerine neredeyse bağlı değil (0,21–0,23), çünkü fan çalışınca sahayı akü düşürüyor. Bu iyi haber: önlemin değeri ölçülebilen değerlere (DC yük, akü sağlığı) bağlı.
- "LFP işe yaramaz" sonucu yalnız kabinin hızlı ısındığı durumda doğru. Ağır ya da iyi soğuyan bir kabinde, özellikle soğuk iklimde, sahayı yine akü düşürüyor ve LFP işe yarıyor. Sonucu bu koşulla birlikte söylemek gerek.
- Veri merkezi sonucu 200 örneğin hepsinde tutuyor. İlk saniyeleri havanın ısı sığası belirliyor, kalibrasyon değerleri değil.

**Vaka çalışmasının diliyle:**
- **Karar:** Önlemi sahaya göre seç; önce sahanın kesintide ne hızla ısındığını ölç.
- **Gerekçe:** Isınma hızı, LFP'nin mi fanın mı işe yarayacağını belirliyor. Hızlı ısınan kabinde fan, yavaş ısınan kabinde akü.
- **Risk ve önlemi:** Aralıklar ölçümden değil yargıdan. Birkaç sahadan kesinti sırasında kabin sıcaklığı kaydı alınırsa aralıklar daralır.

## 14. UPS aküsü: BESS ikiziyle

Veri merkezi çalışması fan ve pompaları UPS'e almayı önermişti. Bu adımda bunun aküde neye mal olacağını ve kaç dakika akünün gerçekten işe yaradığını hesapladık.

**Ne yaptık?**
- *İşe yarayan dakika:* Jeneratörün hiç gelmediği en kötü durumu salon modelinde koşturduk. Soğutucu duruyor, fan ve pompalar UPS'te, salonu yalnız depodaki soğuk su soğutuyor. Depo hacmini 0'dan 40 m³'e kadar değiştirip salonun kaç dakikada 32 °C'yi aştığını ölçtük.
- *LFP, BESS ikiziyle:* bess-twin'in hücre modelini (açık devre gerilimi, iç direnç, RC çiftleri, ısınma, BMS sınırları) telekom deposundan çağırdık. UPS'e uygun yüksek akımlı bir LFP hücresi tanımladık. Hücreyi ömür sonundaki haliyle (kapasite %80, direnç +%40) sabit güçte boşalttık ve 2, 5, 10, 15, 30 dakika için gereken aküyü bulduk.
- *VRLA:* İlk denemede Peukert yasasıyla hesapladık. Bu yasa kısa, yüksek akımlı boşalmada güvenilir değil ve VRLA'yı olduğundan küçük gösteriyordu. Bu yüzden onun yerine gerçek bir UPS bloğunun yayımlanmış sabit güç tablosunu kullandık.
- *Ömür:* Akü odası 20–35 °C. VRLA için ikizin kuralını, LFP için hem ikizin kuralını hem bess-twin'in yaşlanma modelini kullandık; 15 yılda kaç takım akü gerektiğini saydık.

**Ne bulduk?**
- Fan ve pompalar UPS'te değilse depo 40 m³ bile olsa salon 27 saniyede sınırı aşıyor. Akünün dakikaları soğutmaya yaramıyor.
- Fan ve pompalar UPS'teyken akünün işe yarayan süresini depo belirliyor: 2,3 m³ → 4,2 dk, 5 m³ → 7,8 dk, 10 m³ → 14 dk. Akü ve depo birlikte boyutlandırılmalı.
- Fan ve pompaları taşımanın bedeli %10: 5 dakikalık UPS'te 22 VRLA bloğu (yaklaşık 1 ton) ya da 30 kWh LFP.
- LFP kısa sürelerde akımla sınırlı. Bu yüzden 5 dakika için alınan LFP 10 dakikaya neredeyse ek maliyetsiz yetiyor. VRLA'da her dakika ek blok demek.
- Akü odası 25 °C'den 30 °C'ye çıkınca VRLA 15 yılda 2 yerine 3 takım oluyor. LFP 25 °C'de 15 yılı tek takımla çıkarıyor.

**Vaka çalışmasının diliyle:**
- **Karar:** Fan ve pompaları UPS'e al, UPS süresini ve soğuk su deposunu birlikte seç. Yeni yatırımda LFP ile 10 dakika ve yaklaşık 6–7 m³ depo hedefle. Akü odasını 25 °C'de tut.
- **Gerekçe:** Soğutmanın hareketli kısımları beslenmezse akü dakikaları salonu korumuyor. LFP'de 5'ten 10 dakikaya çıkmak neredeyse bedava, deponun suyu ise bu süreyi gerçekten kullanılabilir yapıyor.
- **Risk ve önlemi:** VRLA tek bir ürünün tablosuna, LFP temsilî bir hücreye dayanıyor. Gerçek tasarımda seçilen ürünlerin veri sayfaları ve üretici boyutlandırma araçları kullanılmalı.

## 15. Afet senaryosu: günlerce süren kesintide jeneratör ve yakıt

Bu çalışmanın etkisini artırmak için soruyu tek bir sahadan bir bölgeye ve birkaç saatten bir haftaya büyüttük. 6 Şubat depremlerinde kabinler ısıdan değil enerjiden düşmüştü: şubattı, şebeke günlerce gelmedi, sorun jeneratör ve yakıttı.

**Ne yaptık?**
- *Saha modeli:* Her sahanın şebeke, sabit jeneratör, yakıt ve akü durumunu 3 dakikalık adımlarla izleyen bir model yazdık ([`disaster.ts`](../src/layers/3-calc/disaster.ts)). Hub düşünce arkasındaki sahalar da düşüyor. Önce 9 kırmızı test yazdık, sonra modeli.
- *Akü süresi ikizden:* Her sahanın aküsünün kaç saat dayandığını ikizin simülasyonuyla, Kahramanmaraş'ın 6 Şubat 2023 sabahından sonraki gerçek sıcaklıklarıyla hesapladık. Ortanca 3,2 saat.
- *Bölge:* Genel, rastgele üretilmiş 165 sahalık bir bölge; 20 farklı tohumla. Yıkılan sahalar, sabit jeneratörlü sahalar, yarı dolu depolar ve rastgele şebeke dönüşü var.
- *Ekipler ve kurallar:* Ekip sayısı, mobil jeneratör sayısı ve gönderme kuralı (en yakın, ilk kararan, abone ağırlıklı) değiştirildi.
- *Yakıt:* İlk sürümde ekipler sınırsız yakıt taşıyordu; depremdeki gerçek sorunun yakıt olduğu düşünülünce bu gerçekçi değildi. Bölgeye günlük gelen yakıtı sınırlayan bir seçenek ekledik (yine önce kırmızı test).
- *Hazırlık:* Kesintiden önce yapılabilecekleri karşılaştırdık: yük ayırma, dolu depolar, iki kat akü, jeneratörleri önceden en kalabalık sahalara koymak, her sahaya sabit jeneratör.

**Ne bulduk?**
- Hiç müdahale olmazsa bölge bir haftada abone-saatinin yalnızca %49'una hizmet veriyor.
- Belirleyici olan jeneratör sayısı: 4 ekiple 10 mobil jeneratör %62, 60 jeneratör %85. Her sahada sabit jeneratör %91.
- Akü süresini iki katına çıkarmak bir haftalık kesintide 1 puan getiriyor. Yük ayırma 0,5–1 puan.
- "En yakın sahaya git" en kötü kural. Önce kararacak ya da çok abone taşıyan sahaya gitmek aynı kaynakla 5–11 puan kazandırıyor; yakıt kıtken ve şebeke geç gelirken fark büyüyor.
- Jeneratörleri önceden sahalara koymak yakıt bolken mobil kullanmaktan biraz kötü, yakıt kıtken biraz iyi.

**Vaka çalışmasının diliyle:**
- **Karar:** Afet planında önce jeneratör sayısı ve yakıt lojistiği; ekip gönderme sırası "önce kararacak ve çok abone taşıyan saha" kuralıyla.
- **Gerekçe:** Günlerce süren kesintide akü yalnız ilk saatleri kurtarıyor; sınırlı jeneratör ve yakıtın değeri doğru sahaya gitmesine bağlı.
- **Risk ve önlemi:** Bölge sentetik, parametreler temsilî. Gerçek saha haritası, abone yükü ve hub bağlarıyla kalibre edilmeli.

## 16. Hibrit saha: güneş paneli, akü ve jeneratör birlikte

Afet çalışması "asıl sorun yakıt" demişti. Bu adımda aynı soruya enerji tarafından baktık ve ilk kez üç ikizi birlikte kullandık: panel verimi ges-twin'den, akü yaşlanması bess-twin'den, saha telekom ikizinden. Güneş verisi PVGIS'in 2023 saatlik serisi (uydu ışınımı ve ERA5 sıcaklığı); Antalya, Kahramanmaraş ve Erzurum.

**Ne yaptık?**
- *ges-twin'de:* panelin DC verim hesabını santral simülasyonundan ayırıp dışa açtık (ges-twin PR #5), böylece telekom ikizi ölçülmüş ışınımla aynı kayıp zincirini kullanabildi.
- *Telekom ikizinde:* bir yıllık saatlik hava girişi, birden çok kesinti ve şebekeden çekilen enerji eklendi.
- *Üç düzeltme:* Yıllık koşular üç sadeleştirmeyi ortaya çıkardı, hepsini önce kırmızı testle düzelttik.
  - Dolu akü fazla güneşi "yutuyordu".
  - Kapanan saha güneşle geri açılmıyordu.
  - Eşanjör fanları kışın da dönüp kabini donduruyordu.
  Önceki sonuçlar yalnız binde birler düzeyinde değişti.
- *Deneyler:*
  - Şebekesiz sahada panel (0–12 kWp), akü (1–6 dizi), eğim (30° ve 55°) ve jeneratörün durma doluluğu (%90, %70, %50) değiştirildi.
  - Şebekeye bağlı kırsal sahada panel ve şebeke enerjisi incelendi.
  - Şebekesiz ve jeneratörsüz bir hafta koşturuldu: deprem haftası ve temmuz.

**Ne bulduk?**
- 6 kWp panel şebekesiz sahanın yakıtını %43–48 azaltıyor (yılda yaklaşık 6.600 L'den 3.400–3.700 L'ye).
- Jeneratör aküyü %90'a doldurunca güneşe yer kalmıyor; durma noktasını %50'ye indirmek yakıtı %37–45 daha azaltıyor. Bu bir kontrol ayarı, yatırım istemiyor.
- Büyük akü hem yakıtı hem kendi yaşlanmasını azaltıyor: 19,2 kWh LFP 8–10 yılda, 57,6 kWh 16–23 yılda %80'e iniyor.
- Yalnız güneş ve akü yetmiyor: en büyük düzenle bile yılın %6–19'u kapalı. Jeneratör yedek olarak kalmalı.
- Deprem haftasında 6 kWp panel Kahramanmaraş'ta sahanın hizmetini %4'ten %50–64'e çıkarıyor; geceleri değil, gündüzleri kurtarıyor.
- Erzurum'da kışın kabin donunca LFP şarj olamıyor ve güneş işe yaramıyor (%4–9). Soğuk bölgede LFP'nin ısıtıcısı şart.

**Vaka çalışmasının diliyle:**
- **Karar:** Şebekesiz ve zayıf şebekeli sahalara panel ekle, jeneratörün durma doluluğunu %50–70'e indir, LFP'yi soğuk bölgede ısıtıcılı seç.
- **Gerekçe:** Panel ve kontrol ayarı birlikte yakıtı ve jeneratör saatini yarıdan fazla azaltıyor. Afette sahayı gündüzleri ayakta tutuyor.
- **Risk ve önlemi:** Panel ve akü maliyeti hesaplanmadı; kar ve gölge yok. Geri ödeme için güncel fiyatlar ve sahada bir pilot gerekiyor.

## 17. Hibrit saha üç boyutlu

Adım 16'nın sonuçları tabloydu. Aynı sahayı izleyebilmek için uygulamaya **3B hibrit saha** sayfası eklendi.

**Ne yaptık?**
- Kule, içi görünen kabin, güneş panelleri, jeneratör ve şebeke direği tek bir 3B sahada. Panel yüzeyi ve modül ölçüsü ges-twin'den, fan kanadı bess-twin'den.
- Sahne simülasyonun kendi çıktısını oynatıyor; ayrı bir canlandırma yok. Hangi kablodan hangi kaynağın kaç kW akıttığı tek yerde hesaplanıyor, 2D ve 3B çizim onu kullanıyor.
- Hava verisi adım 16'daki PVGIS serisinden kesilmiş altı hafta. Test, deprem haftasının sahnede de çalışmadaki sonucu (%55 hizmet) verdiğini denetliyor.

**Sahnede ne görülüyor?**
- *Şebekesiz, yaz (Kahramanmaraş, 6 kWp):* haftada 44 L yakıt; panelsiz 127 L.
- *Şebekesiz, kış (Erzurum, 6 kWp):* 87 L; panelsiz 117 L. Panel kışın da işe yarıyor ama kazancı yaza göre çok daha küçük.
- *12 saatlik kesinti (Antalya, temmuz):* yakıt 20 L'den 13 L'ye iniyor. Ama öğlen jeneratörün yükü %5'e düşüyor; dizel için önerilen %30'un çok altında. Panel eklenen jeneratörlü sahada kontrolörün öğlen jeneratörü durdurup akü ve güneşle çalışması daha doğru olur (bkz. adım 18).
- *Deprem haftası:* hizmet %4'ten %55'e çıkıyor; saha gündüz açılıyor, gece kapanıyor.

**Adım 16'ya iki düzeltme:** "En kötüsü kışın" cümlesi ölçülmemişti; ay ay hesaplandı ve sayılarıyla yazıldı. LFP modüllerinin ısıtıcısı hakkındaki kaynaksız cümle silindi.

**Sınırlar:** Ölçüler ve yerleşim temsilî. Kablolar görünsün diye yerin üstünden gidiyor. Güneşin yeri basit formülle hesaplanıyor (zaman denklemi yok, en çok çeyrek saat fark). Kar ve gölge yok.

## 18. Güneş taşırken jeneratörü dinlendiren kontrol

Adım 17'de görüldü: panel eklenince kesintide öğlen jeneratörün yükü %5'e düşüyor. Bu adımda jeneratörü o saatlerde durduran kontrol ikize eklendi ve ölçüldü. Ayrıntı ve tablo: [README, "Jeneratörü dinlendiren kontrol"](README.md#jeneratörü-dinlendiren-kontrol).

**Kural:** Akü %90 dolu, güneş DC yükü karşılıyor ve kabin serinse jeneratör durur. Akü %50'ye inince ya da kabin 35 °C'ye çıkınca geri çağrılır.

**Ne bulduk?**
- Yalnız klimalı kabinde kazanç küçük: bir haftalık kesintide yakıt %5–9 azalıyor. Jeneratör durunca klima da duruyor, kabin ısınıyor ve jeneratör akü boşaldığı için değil klima için geri dönüyor.
- Kabinde aküden beslenen eşanjör varsa serin havada kazanç 1,7–2,7 katına çıkıyor: Antalya'da şubatta %9 yerine %24.
- Sıcak haftada (Antalya ve Kahramanmaraş, temmuz) eşanjör yetmiyor, kazanç %6'da kalıyor.
- Yani çalışmanın ilk sorusu burada da geçerli: kesintide soğutmayı kim besliyorsa jeneratörün durup duramayacağını o belirliyor.

**Vaka çalışmasının diliyle:**
- **Karar:** Panel eklenen jeneratörlü sahada jeneratörü dinlendiren kontrolü DC eşanjörle birlikte kur.
- **Gerekçe:** Serin havada yakıtı %9–24 azaltıyor. Dizelin verimsiz düşük yükte çalıştığı süreyi de kısaltıyor.
- **Risk ve önlemi:** Jeneratör daha sık kalkıyor ve her kalkış bir arıza ihtimali. Bu yüzden akünün yarısı yedekte tutuluyor.

## 19. Soğutma seçenekleri: fandan başka ne var?

Adım 18'de sıcak haftada fanın yetmediği görüldü. Bu adımda dört seçenek daha ikize eklendi: 48 V DC klima, ısı depolayan malzeme (PCM), bildirimli kesintiden önce soğutma ve doğrudan dış hava. Tablolar, seçim tablosu ve sınırlar: [README, "Soğutma seçenekleri"](README.md#soğutma-seçenekleri).

**Ne bulduk?**
- Tek bir en iyi yok; cevap kesintinin süresine ve iklime bağlı.
- Birkaç saatlik kesintide PCM ve dış hava en az kaybı veriyor: Diyarbakır'da yılda 7,8'den 3,9 ve 4,0'a. DC fan 5,0, DC klima 4,5.
- Günlerce süren sıcak kesintide yalnız DC klima işe yarıyor: temmuzda haftalık yakıt %26–28 azalıyor, fanla %6.
- Serin bölgede fandan sonrası az kazandırıyor; sınırı akü koyuyor.
- Ön soğutma en çok bir saat kadar kazandırıyor. Fan varsa gereksiz.

**Baştaki tahminlerden hangisi tuttu?** Ön soğutmanın "en çok bir saat" kazandıracağı ve DC klimanın jeneratörü geri çağırmayı bitireceği tuttu. Beklenmeyen: PCM kısa kesintide DC klimayı geçti, çünkü aküden elektrik istemiyor.

**Bulunan hata:** Ana klimanın elektriği fazla sayılıyordu. Düzeltildi, etkilenen iki çalışma yeniden koşuldu (adım 16 ve 18'deki sayılar güncel). Servis kaybı sonuçları etkilenmedi.

**Vaka çalışmasının diliyle:**
- **Karar:** Soğutmayı sahaya göre seç: serin yerde DC fan, sıcak yerde kısa kesinti için dış hava ya da PCM, uzun kesinti için DC klima.
- **Gerekçe:** Diyarbakır'da servis kaybı yarıya iniyor; dış hava günlük soğutma elektriğini de %35–70 azaltıyor.
- **Risk ve önlemi:** Dış havada toz ve nem, PCM'de art arda kesinti. Fiyat hesaba katılmadı; teklif alınmadan karar verilmemeli.

## Kaynaklar

- Deprem ve iletişim:
  - [NTV](https://www.ntv.com.tr/ntvpara/deprem-sonrasinda-telefonlar-neden-cekmedi-ne-yapilmali,NExp896NmkeRhDqYv2V6FA)
  - [Sözcü, BTK Başkanı](https://www.sozcu.com.tr/btk-baskani-asil-problem-elektrik-kesintisi-akaryakit-ve-hava-kosullariydi-wp7636135)
  - [Paratic](https://paratic.com/deprem-bolgesindeki-2451-baz-istasyonu-calismiyor/)
  - [Türk İnternet, BTK soruşturması](https://turk-internet.com/btk-operatorlere-6-subat-depremi-icin-sorusturma-acti/)
  - [Webtekno, BTK açıklaması](https://www.webtekno.com/btk-baz-istasyonlari-sorunun-kucuk-kismi-h133349.html)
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
- Kesinti istatistikleri:
  - [TEDAŞ 2024 Türkiye Elektrik Dağıtım Sektörü Raporu](https://www.tedas.gov.tr/FileUpload/MediaFolder/ff204253-90d1-4560-8946-cdc529dceff2.pdf), Şekil 13–16
  - [ELDER Elektrik Dağıtım Sektör Raporu 2024](https://elder.org.tr/storage/reports/elder-2024-yili-sektor-raporu.pdf), s. 13–14 (dağıtım bölgesine göre müşteri başına kesinti süresi ve sıklığı)
- Ortam sınıfları: [ETSI EN 300 019-1-3 V2.4.1](https://www.etsi.org/deliver/etsi_EN/300001_300099/3000190103/02.04.01_60/en_3000190103v020401p.pdf), Tablo 1 ve Şekil 1'in notu
- Kabin ısıl modeli: A. Petraglia, A. Spagnuolo, C. Vetromile, A. D'Onofrio, C. Lubritto, "Heat flows and energetic behavior of a telecommunication radio base station", *Energy* 89 (2015) 75–83, [doi:10.1016/j.energy.2015.07.044](http://dx.doi.org/10.1016/j.energy.2015.07.044), [arXiv:1509.01197](https://arxiv.org/abs/1509.01197)
- LFP yaşlanma modeli: bess-twin, `src/layers/3-calc/aging.ts` (yarı ampirik takvim ve çevrim yaşlanması; kimya için genel parametreler)
- UPS VRLA bloğu sabit güç tablosu: [yüksek akımlı 12 V UPS bloğu veri sayfası](https://csb-battery.com/wp-content/uploads/2026/03/CSB-Datasheet-HRL12540W-01312026.pdf) (1,67 V/hücre, 25 °C); ömür sonu payı 1,25: IEEE Std 485
- LFP hücre modeli: bess-twin, `src/layers/3-calc/model.ts` (eşdeğer devre) ve `aging.ts`
- İklim verisi: [NOAA ISD (AWS açık veri)](https://registry.opendata.aws/noaa-isd/)
- Güneş ışınımı ve sıcaklık (hibrit saha): [PVGIS, AB Ortak Araştırma Merkezi](https://re.jrc.ec.europa.eu/pvg_tools/en/), saatlik seri 2023 (SARAH-3, ERA5)
- Panel verimi: [ges-twin](https://github.com/akyuzirem/ges-twin), `src/layers/3-calc/series.ts` (`pvDcPerKwp`)
- Motorin fiyatı: [Paratic, 8 Aralık 2026](https://paratic.com/motorine-5-72-tl-indirim-geldi-litre-fiyati-85-50-tlye-geriledi/)
- Veri merkezi soğutma kesintisi:
  - P. Lin, S. Zhang, J. VanGilder, "Data Center Temperature Rise During a Cooling System Outage", Schneider Electric White Paper 179, Rev 0, 2013 ([PDF](https://www.sustainabilitymatters.net.au/content/sustainability/white-paper/data-centre-temperature-rise-during-a-cooling-system-outage-303657868/download)); örnek 1, Şekil 1, 4, 5 ve Tablo 2
  - M. I. Tradat ve diğerleri, "The Impact of Cold Aisle Containment Pressure Relief on IT Availability", 17th IEEE ITherm Conference, 2018 ([PDF](https://par.nsf.gov/servlets/purl/10074935))

