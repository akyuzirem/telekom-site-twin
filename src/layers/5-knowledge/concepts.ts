import { BATTERIES, ratings, type Site } from '../1-equipment'
import { calendarLifeY, snapshot } from '../3-calc'

// Layer 5 · Knowledge. The concepts of a telecom site's power system, each with a short definition, its formula, an
// example worked on the chosen site, and what it means to the four people who meet it on the job. The shape follows
// the knowledge layer of the sibling twins, so a host can show them side by side.

export type Role = 'teknisyen' | 'muhendis' | 'noc' | 'planlama'
export type Concept = {
  id: string
  title: string
  short: string
  formula?: string
  example?: (site: Site) => string
  views: Record<Role, string>
}

export const ROLES: { id: Role; title: string }[] = [
  { id: 'teknisyen', title: 'Saha teknisyeni' },
  { id: 'muhendis', title: 'Enerji mühendisi' },
  { id: 'noc', title: 'NOC operatörü' },
  { id: 'planlama', title: 'Planlama' },
]

const n = (value: number, digits = 1) => value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const CONCEPTS: Concept[] = [
  {
    id: 'enerji-zinciri',
    title: 'Sahanın enerji zinciri',
    short: 'Güç AC tarafta şebekeden ya da jeneratörden gelir, ATS üzerinden redresöre ulaşır. Redresör -48V DC barayı besler. Akü baraya paralel bağlıdır, bu yüzden kesintide geçiş anı olmadan yükü devralır.',
    views: {
      teknisyen: 'Arıza ararken zinciri sırayla tara: şebeke → ATS → jeneratör → redresör → akü → soğutma → yük.',
      muhendis: 'Zincirdeki her halkanın yedeği var mı bak: N+1 redresör, iki akü dizisi, jeneratör, gerekiyorsa yedek klima.',
      noc: 'Alarmı zincirdeki yerine göre oku: "şebeke yok" tek başına sorun değil; "şebeke yok + jeneratör çalışmadı" acil.',
      planlama: 'Yeni yük (5G, yeni operatör) zincirin her halkasını büyütür: redresör, akü, jeneratör ve soğutma birlikte boyutlanır.',
    },
  },
  {
    id: 'eksi-48v',
    title: '-48V ve eksi işareti',
    short: 'Telekom cihazları -48V DC ile çalışır. Pozitif kutup topraklanır, hat toprağa göre negatif kalır ve katot olur. Katot olan metal elektrokimyasal korozyondan korunur. Ayrıca 60V altı güvenli düşük gerilim sayılır ve 24 adet 2V hücreyle elde edilir.',
    formula: 'Float ≈ 24 × 2,25V = 54V · LVD ≈ 24 × 1,8V = 43V',
    views: {
      teknisyen: 'Siyah prob topraktayken -48V hattında eksi değer okumak normaldir. Renklere güvenme, ölç.',
      muhendis: 'Sigorta ve kesiciler canlı taraf olan -48V hattına konur; pozitif bara dönüş (0V) hattıdır.',
      noc: 'Bara gerilimi float değerinden düşmeye başladıysa saha aküden besleniyor demektir.',
      planlama: 'Gerilim seçimi standarttır; uzak radyolarda kablo kaybı için DC booster ya da kalın kesit planlanır.',
    },
  },
  {
    id: 'redresor',
    title: 'Redresör, inverter ve PCS',
    short: 'Redresör AC\'yi DC\'ye çevirir ve aküyü şarj eder. İnverter DC\'yi AC\'ye çevirir. PCS çift yönlüdür, BESS\'te şarjda redresör, deşarjda inverter gibi çalışır. Telekom yükü zaten DC olduğu için sahada UPS yerine redresör + akü kullanılır.',
    formula: 'P(giriş) = P(çıkış) ÷ η · N+1: kullanılabilir = (modül − 1) × modül gücü',
    example: (site) => {
      const s = snapshot(site, 25)
      return `Seçili saha: ${n(site.dcLoadKW)} kW yük için redresör %${n(s.rectifierEfficiency * 100)} verimle ${n(s.rectifierAcKW, 2)} kW AC çeker; ${n(s.rectifierLossKW * 1000, 0)} W kayıp ısıya dönüşür.`
    },
    views: {
      teknisyen: 'Arızalı modülü sıcak değiştirebilirsin; N+1 sayesinde saha etkilenmez. Kontrolörde modül alarmlarına bak.',
      muhendis: 'Düşük yükte verim düşer. ECO mod, yük azken bazı modülleri kapatıp kalanları verimli bölgede çalıştırır.',
      noc: 'Tek modül alarmı acil değil ama yedeksiz kalındığını gösterir; ikinci arıza sahayı etkiler.',
      planlama: 'Redresör yükün yanında kesinti sonrası akü şarjını da taşıyacak kadar yedek güçle boyutlanır.',
    },
  },
  {
    id: 'seri-paralel',
    title: 'Seri ve paralel bağlantı',
    short: 'Seride gerilim toplanır, kapasite (Ah) aynı kalır. Paralelde kapasite toplanır, gerilim aynı kalır. Toplam enerji bağlantı şeklinden bağımsızdır. Telekomda iki ya da daha fazla paralel dizi tercih edilir: bir dizi arızalanırsa ya da bakıma alınırsa diğeri sahayı taşır.',
    formula: 'Seri: V toplanır · Paralel: Ah toplanır · E = V × Ah',
    example: (site) => {
      const r = ratings(site)
      return `Seçili saha: ${site.battery.strings} dizi × ${site.battery.ahPerString} Ah = ${r.ah} Ah, ${r.nominalV}V'ta ${n(r.nameplateKWh)} kWh.`
    },
    views: {
      teknisyen: 'Dizileri ayrı ayrı ölç; tek dizideki düşük hücre bütün diziyi sınırlar.',
      muhendis: 'Paralel dizi sayısı genelde 3–4 ile sınırlı tutulur; her dizinin kendi sigortası olur.',
      noc: 'Bir dizi devreden çıkınca otonomi yarıya iner, alarm eşiklerini buna göre değerlendir.',
      planlama: 'Yük artınca mevcut diziye dokunmadan yeni dizi eklenir.',
    },
  },
  {
    id: 'otonomi',
    title: 'Otonomi',
    short: 'Şebeke ve jeneratör yokken sahanın akü ile ayakta kalma süresi. Etiketteki enerjinin tamamı kullanılamaz: LVD sınırı, yaşlanma (SoH), sıcaklık ve deşarj hızı kullanılabilir enerjiyi azaltır.',
    formula: 'Otonomi ≈ V × Ah × DoD × SoH ÷ yük',
    example: (site) => {
      const s = snapshot(site, 25)
      return `Seçili saha: kâğıt üzerinde ${n(s.paperAutonomyH)} saat; akü sağlığı %${n(site.battery.soh * 100, 0)} olduğu için gerçekte yaklaşık ${n(s.autonomyH)} saat.`
    },
    views: {
      teknisyen: 'Periyodik deşarj testi gerçek otonomiyi gösterir; "kâğıtta 4 saat, gerçekte 1,5 saat" en yaygın sürpriz.',
      muhendis: 'Otonomi hedefi jeneratörün devreye girme süresinden ve ekibin sahaya ulaşma süresinden çok daha uzun olmalı.',
      noc: 'Kesinti başlayınca kalan süreyi tahmin et; jeneratörsüz sahalarda ekibi buna göre yönlendir.',
      planlama: 'Akü yenileme bütçesini yaşa göre değil, ölçülen sağlığa göre planla.',
    },
  },
  {
    id: 'dod-soc',
    title: 'SoC, SoH ve DoD',
    short: 'SoC aküdeki doluluk oranı, SoH aküde kalan sağlık, DoD ne kadar derin boşaltıldığı. Kurşun asit derin deşarjı sevmez, çevrim ömrü derinlikle hızla düşer. LFP derin deşarja çok daha dayanıklıdır.',
    formula: 'Bir çevrim = bir boşalma + bir dolma',
    views: {
      teknisyen: 'Kısa kesintiler sığ, uzun kesintiler derin çevrimdir; kesinti süresini mutlaka sor.',
      muhendis: 'VRLA: %30 DoD\'da ~1000 çevrim, %80\'de ~300–500. LFP: binlerce çevrim.',
      noc: 'SoH\'u BMS raporlayan LFP sahalarında eşiğin altına düşen akü için iş emri aç.',
      planlama: 'Sık kesintili sahada çevrim ömrü takvim ömründen önce biter; teknoloji seçimi buna göre yapılır.',
    },
  },
  {
    id: 'vrla-lfp',
    title: 'VRLA ve LFP',
    short: 'VRLA ucuz ve güvenli ama sıcağa, derin deşarja ve yarı dolu çalışmaya dayanıksız. LFP pahalı ama çevrim ömrü uzun, sıcağa dayanıklı, hafif ve hızlı şarj olur. LFP 0°C altında ısıtılmadan şarj edilemez.',
    example: () => {
      const v = BATTERIES.vrla
      const l = BATTERIES.lfp
      return `Çevrim ömrü: VRLA ~${v.cycleLife}, LFP ~${l.cycleLife}. Verim: VRLA %${n(v.rte * 100, 0)}, LFP %${n(l.rte * 100, 0)}. Ağırlık: kWh başına ${v.kgPerKWh} kg ve ${l.kgPerKWh} kg.`
    },
    views: {
      teknisyen: 'LFP modülleri BMS ile uzaktan izlenir; hırsızlığa karşı BMS kilidi olabilir.',
      muhendis: 'Güvenlik LFP\'nin VRLA\'ya değil NMC\'ye göre avantajıdır; termal kaçakta yanıcı gaz için havalandırma gerekir.',
      noc: 'LFP\'de SoC ve hücre sıcaklığı doğrudan okunur; VRLA\'da gerilimden tahmin edilir.',
      planlama: 'Karşılaştırmayı 10 yıllık toplam maliyetle yap: sıcak ve sık kesintili sahada VRLA 2–3 yılda yenilenir.',
    },
  },
  {
    id: 'sicaklik-omur',
    title: 'Sıcaklık ve akü ömrü',
    short: 'VRLA\'da ortalama sıcaklık 25°C\'nin her 10°C üstünde takvim ömrü yaklaşık yarıya iner. LFP de sıcakta yaşlanır ama çok daha yavaş. Sahadaki en sıcaklık hassas bileşen aküdür; cihazlar 45–55°C\'ye dayanır.',
    formula: 'Ömür(T) ≈ Ömür(25°C) ÷ 2^((T − 25) / 10)',
    example: (site) => {
      const m = BATTERIES[site.battery.chemistry]
      return `Seçili akü (${m.name}): 25°C'de ${m.designLifeY} yıl, 35°C'de ${n(calendarLifeY(m.designLifeY, 35, m.halvingC))} yıl, 45°C'de ${n(calendarLifeY(m.designLifeY, 45, m.halvingC))} yıl.`
    },
    views: {
      teknisyen: 'Klima arızası gizli bir akü maliyetidir; kabin sıcaklığı alarmını ertelemeden gider.',
      muhendis: 'Kabini 25°C\'de tutmak yerine akü ömrü ile soğutma enerjisi arasındaki dengeyi kur.',
      noc: 'Sürekli yüksek kabin sıcaklığı gösteren sahaları listele; akü yenileme riskleri oradadır.',
      planlama: 'LFP\'ye geçen sahalarda klima ayar noktası yükseltilerek soğutma enerjisi düşürülebilir.',
    },
  },
  {
    id: 'isil-ohm',
    title: 'Isıl Ohm kanunu',
    short: 'Isı akışı akıma, sıcaklık farkı gerilime, ısıl direnç dirence benzer. Kabin, içeride üretilen ısı dışarı atılan ısıya eşit olunca dengeye gelir. Dışarı ısı atmak için içerinin dışarıdan sıcak olması gerekir.',
    formula: 'ΔT = Q ÷ G (W/K) · G gerekli = Q ÷ (T iç − T dış)',
    example: (site) => {
      const s = snapshot(site, 25)
      return `Seçili sahada kabine giren ısı yaklaşık ${n(s.heatKW * 1000, 0)} W. ${site.cooling.exchangerWPerK} W/K eşanjörle bu ısı ${n((s.heatKW * 1000) / (site.cooling.exchangerWPerK + 20))}°C sıcaklık farkı ister.`
    },
    views: {
      teknisyen: 'Eşanjör filtresi ve kanatları tıkanınca W/K düşer, kabin ısınır; temizlik bakımın parçasıdır.',
      muhendis: 'Kabin sıcaklığı hedefini yarıya indirmek eşanjör kapasitesini iki katına çıkarır.',
      noc: 'Dış sıcaklıkla birlikte yükselen kabin sıcaklığı soğutmanın sınırda olduğunu gösterir.',
      planlama: 'Yeni yük eklenince ısı da artar; soğutma kapasitesi yükle birlikte kontrol edilir.',
    },
  },
  {
    id: 'free-cooling',
    title: 'Free cooling, eşanjör ve klima',
    short: 'Dışarısı içeriden yeterince soğuksa ısıyı fanlar atar (free cooling). Doğrudan sistem dış havayı içeri alır; dolaylı sistem (ısı eşanjörü) havaları karıştırmadan yalnız ısıyı aktarır. Free cooling asla kabini dış sıcaklığın altına indiremez; bunu yalnız kompresörlü klima yapar.',
    formula: 'Klima elektriği = taşınan ısı ÷ COP · dış ünite = ısı + elektrik',
    views: {
      teknisyen: 'Tozlu ya da tuzlu-nemli sahada dolaylı sistem kullanılır; doğrudan sistemde filtre bakımı kritiktir.',
      muhendis: 'Hibrit kontrolör iç ve dış sıcaklığı karşılaştırıp yalnız gerektiğinde klimayı çalıştırır.',
      noc: 'Kışın çalışan klima, free cooling\'in devre dışı kaldığını gösterebilir.',
      planlama: 'Free cooling saatlerini artırmak, sahaların en hızlı geri dönen verimlilik projelerinden biridir.',
    },
  },
  {
    id: 'ats',
    title: 'ATS ve zamanlayıcıları',
    short: 'ATS yükü şebeke ile jeneratör arasında aktarır. Kısa kesintilerde jeneratörü boşuna çalıştırmamak için birkaç saniye bekler. Şebeke dönünce kararlılığı izlemek için 3–5 dakika bekler. Yük şebekeye geçince jeneratör birkaç dakika yüksüz soğur, sonra durur.',
    views: {
      teknisyen: 'Zamanlayıcı ayarlarını ve kontaktör durumunu kontrol et; sürekli gidip gelen ATS kontaktörü yıpratır.',
      muhendis: 'Şebeke tekrar kapama yaparken elektrik gidip gelebilir; geri dönüş gecikmesi bu yüzden vardır.',
      noc: 'Şebeke kesildiği halde jeneratör başlama alarmı gelmediyse ATS ya da marş sistemi şüphelidir.',
      planlama: 'Jeneratörsüz sahalarda ATS yoktur; otonomi tek savunma hattıdır.',
    },
  },
  {
    id: 'jenerator-yuk',
    title: 'Jeneratör boyutu ve düşük yük',
    short: 'Jeneratör kVA ile etiketlenir; cosφ 0,8 kabul edilir. Sahanın en zor anına (kesinti sonrası akü şarjı, klima kalkışı) göre seçilir. Ama %30 yükün altında uzun süre çalışan dizelde yakıt tam yanmaz (wet stacking): egzozda is birikir, silindirler cilalanır, yağ incelir.',
    formula: 'S (kVA) = P (kW) ÷ cosφ · ideal yük %50–80',
    example: (site) => {
      const s = snapshot(site, 30)
      return site.generator.installed
        ? `Seçili saha: şarj anında ~${n(s.generatorKVAneeded)} kVA gerekiyor; ${site.generator.kva} kVA'lık jeneratör normal yükte %${n(s.generatorLoadShareSteady * 100, 0)}, şarj ederken %${n(s.generatorLoadShareCharging * 100, 0)} yükte.`
        : `Seçili sahada jeneratör yok. Olsaydı şarj anında ~${n(s.generatorKVAneeded)} kVA gerekirdi.`
    },
    views: {
      teknisyen: 'Yakıt, marş aküsü, çalışma saati ve son bakımı kontrol et; bakım çalışma saatine göre yapılır.',
      muhendis: 'Şebekeli sahada düşük yük kısa sürdüğü için tolere edilir; düzenli yük bankası testiyle is yakılır.',
      noc: 'Jeneratör çalışma saati ve yakıt seviyesi uzaktan izlenmiyorsa kesintide en büyük kör nokta budur.',
      planlama: 'Pay bırak ama abartma: 1,5–2 kat iyidir, 6 kat jeneratör hem pahalı hem zararlıdır.',
    },
  },
  {
    id: 'hibrit-dongu',
    title: 'Hibrit saha ve jeneratör döngüsü',
    short: 'Şebekesiz sahada jeneratör 7/24 düşük yükte çalışmak yerine akü azalınca çalışır, sahayı besler ve aküyü yüksek yükte hızla şarj eder, sonra durur. Akü %30\'a inince çalıştır, %90\'a çıkınca durdur: son %10 sabit gerilim aşamasında yavaş dolar, jeneratörü yine düşük yüke düşürür. GES eklenirse gündüz güneş şarj eder.',
    formula: 'Başlat ~%30 · durdur ~%90 · LFP: günde 2–3 çevrim',
    views: {
      teknisyen: 'Başlatma eşiği, jeneratör çalışmazsa ekibe birkaç saat kazandıran rezervdir.',
      muhendis: 'Eşikleri ve GES boyutunu dijital ikizle yakıt, çalışma saati ve rezerv için optimize et.',
      noc: 'Beklenen saatte başlamayan jeneratör, akü rezervi bitmeden müdahale fırsatıdır.',
      planlama: 'Yakıt ikmali ve bakım ziyaretleri çalışma saatiyle birlikte düşer; LFP bu modelin ön şartıdır.',
    },
  },
  {
    id: 'lvd',
    title: 'LVD: düşük gerilim ayırma',
    short: 'Akü gerilimi sınıra inince kontrolör yükü ayırır ve aküyü derin deşarjdan korur. İki kademeli LVD önce kritik olmayan yükleri (bazı bantlar, ek cihazlar) ayırır, kalan enerjiyi temel hizmete bırakır.',
    views: {
      teknisyen: 'LVD ayarlarını akü tipine göre kontrol et; yanlış eşik aküyü öldürür ya da sahayı erken düşürür.',
      muhendis: 'Sabit güç çeken yükte gerilim düştükçe akım artar; derin deşarjdan kaçınmanın bir sebebi de budur.',
      noc: 'LVD-1 alarmı, sahanın düşmesine az kaldığının son uyarısıdır.',
      planlama: 'Hangi yükün kritik sayılacağı (acil çağrı, temel kapsama) işletme kararıdır.',
    },
  },
]

export const conceptById = (id: string) => CONCEPTS.find((c) => c.id === id)
