# Kurgu

Bu belge projenin neden var olduğunu, nasıl kurulduğunu ve sırada ne olduğunu anlatır. Hangi araçta devam edilirse edilsin (Claude sohbeti, Claude Code, başka bir ajan) bağlam buradan okunur.

## Amaç

Bir telekom operatörünün saha enerji sistemlerini (şebeke, jeneratör, redresör, akü, soğutma) **dokunarak ve kurcalayarak** öğrenmek. Proje, telekom enerji sistemleri alanındaki bir mühendislik vaka çalışmasına hazırlık olarak başladı. Hedef okuyucu, yenilenebilir enerji, depolama ve şebeke bilgisi olan ama telekom sahasını yeni öğrenen bir mühendistir.

Öğrenme ilkeleri:

1. **Temelden başla.** Enerji zinciri → -48V → redresör → akü → soğutma → jeneratör → hibrit saha.
2. **Bildiğinden köprü kur.** BESS'teki SoC, DoD, PCS kavramları telekom sahasındaki karşılıklarıyla eşleştirilir. Telekom sahası küçük bir mikroşebekedir.
3. **Hesapla, sonra yorumla.** Her kavramın bir formülü ve seçili sahada hesaplanmış bir örneği vardır.
4. **Mühendislik dengesi.** Doğru cevap çoğu zaman bir denge kurmaktır: akü ömrü ile soğutma enerjisi, jeneratör payı ile düşük yük gibi.
5. **Vaka formatı.** Karar → 2–3 gerekçe → 1 risk ve önlemi.

## Aile ile bağ

Proje, bess-twin ve ges-twin ile aynı aileden:

- Aynı araçlar: Vue 3 + TypeScript + Vite, Biome, Playwright mantık testleri, GitHub Actions.
- Aynı katman mimarisi ve bağımlılık kuralı; katmanlar başka uygulamaya kopyalanarak alınabilir.
- Aynı CSS değişkenleri. Ana uygulama renkleri verir.
- Aynı içerik biçimleri: kavramların farklı rollere göre notu olur. Vaka kartları, bess-twin'deki anomali vaka kütüphanesi alanlarıyla yazılacak: bileşen, uygulanabilirlik, belirti, sinyaller, yöntem, test, yorum, kanıt boşluğu, değer.

Öğrenme temasıyla ayrıştığı yerler:

- **Önce canlı 2D saha**: Hafif, iPad'de akıcı ve öğrenmek için okunaklı. Kablolar kaynağın renginde akar.
- **3B yalnız hibrit saha için**: Güneşin açısı, gece ve gündüz, panelin kapladığı alan ve ekipmanın yan yana duruşu düz çizimde anlatılamıyor. 3B sahne 2D ile aynı durumu ve aynı akış listesini alır; ayrı sayfada durur ve three.js yalnız orada yüklenir.
- **Roller:** saha teknisyeni, enerji mühendisi, NOC operatörü, planlama.
- **Öğrenme aksanı:** turuncu (`--learn`). Ders, kavram ve ilerleme öğeleri bu rengi kullanır.

## Model varsayımları

Model eğitim amaçlıdır. Ana basitleştirmeler:

- Akü tek bir SoC ile temsil edilir. Hücre farkları yoktur (bess-twin hücre düzeyinde modeller).
- Deşarjda bara gerilimi SoC'den yaklaşık hesaplanır. LVD-1 kullanılabilir aralığın %15'inde, LVD-2 DoD sınırında devreye girer.
- Şarj CC-CV gibi davranır: %90'a kadar sabit güç, sonra azalan güç. Şarj hızı kimya (VRLA 0,1C, LFP 0,5C) ve redresörün N+1 yedek gücüyle sınırlıdır.
- Kabin tek ısıl kütledir (600 kJ/K). Isı girişi cihaz ısısı, redresör kaybı ve güneştir. Isı çıkışı zarf iletkenliği (20 W/K), eşanjör ve klimadır. Eşanjör fanları DC ile beslenir, kesintide çalışmaya devam eder; klima AC ister.
- Jeneratör: 30 sn'de yükü alır. Yakıt Willans doğrusuyla hesaplanır: anma gücünün her kW'ı için 0,06 L/sa, artı çıkışın her kW'ı için 0,25 L/sa (temsili).
- VRLA takvim ömrü her 10°C'de yarılanır. LFP için 20°C temsili bir değerdir; lityum için tek bir sektör kuralı yoktur.
- Akü ömrü takvim ömrü ve çevrim ömrünün küçüğüdür. Yıllık eşdeğer çevrim sayısı kaba bir tahmindir: Jeneratörlü sahada kesinti başına küçük bir pay sayılır, jeneratörsüz sahada kesinti süresinin otonomiye oranı, şebekesiz sahada yılda yaklaşık 900.

## Yol haritası

### 0.1 (bu sürüm)

Keşif, Simülasyon, Kesinti senaryosu ve Kavramlar modları; üç saha şablonu; Türkçe.

### 0.2: Vaka ve quiz (katman 6, `6-practice`)

- **Vaka kütüphanesi.** Her vaka bir saha şablonundan ve bozulmuş parametrelerden kurulur. Okuyucu ekipmanlara dokunarak "ölçüm alır", kök nedeni ve önerisini seçer, geri bildirim alır. İlk vakalar:
  - T01 Kırsal saha yazın 40 dakikada düştü: yaşlı VRLA (SoH ~%15), 40°C kabin, jeneratör çalışma hatası (bakım 14 ay önce).
  - T02 Kabin sıcaklık alarmı: tıkanmış eşanjör (W/K düşmüş), tek klima.
  - T03 Şebekesiz sahada yakıt tüketimi yüksek: jeneratör 7/24 düşük yükte, döngü kapalı.
  - T04 Yeni 5G yükü eklendi: redresör N+1 yetmiyor, jeneratör şarj anında yetersiz.
  - T05 Kışın LFP şarj olmuyor: 0°C altı, akü ısıtıcısı yok.
- **Rehberli dersler.** Dersler sohbetteki akışı izler: Her adımda soru sorulur, cevap beklenir, sonra geri bildirim gelir. Ders 1 enerji zinciri, 2 dönüştürücüler, 3 -48V, 4 aküler ve otonomi, 5 seri/paralel, 6 VRLA–LFP ve sıcaklık, 7 soğutma ve ısıl Ohm, 8 jeneratör ve ATS, 9 hibrit döngü.
- **Formül alıştırması.** Her seferinde rastgele sayılarla: otonomi, 4S2P, verim, kVA, gerekli W/K, COP, sıcaklıkla ömür.
- **İlerleme.** Hangi ders ve vakaların bittiği tarayıcıda saklanır.

### 0.3 ve sonrası

- İngilizce çeviriler.
- Hibrit sahanın aküsünü bess-twin'in hücre modeline bağlamak (panel verimi ges-twin'den geliyor).
- Saha akülerinin esneklik hizmeti (sanal santral) için kullanımını tartışan bir senaryo: yedek rezervi korunarak.
