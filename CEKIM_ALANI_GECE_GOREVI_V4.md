# ÇEKİM ALANI

## V4 · Claude Code için gece uygulama görevi

Bu uygulamayı benim için baştan sona geliştir. Ben Mert. Fenerbahçe için maç günü ve oyuncu içerikleri, Alçak Tekme için MMA röportajları ve kısa videolar, ayrıca konser fotoğrafı ve videosu üretiyorum. Çekimden sonra SD karttaki dosyaları ayıklamak, benzer kareleri karşılaştırmak, oyuncuya göre tek tek kadraj almak, kendi XMP rengimi uygulamak, kapak hazırlamak, dosyaları adlandırmak ve ekibe temiz bir teslim paketi çıkarmak sürekli zamanımı alıyor. **ÇEKİM ALANI bu işleri tek projede bitirsin ve bir sonraki işe aynı ayarlarla başlamamı sağlasın.**

Sıfırdan geliştirilecek tek kullanıcılı, yerel öncelikli bir web uygulaması. Günlük iş listem, orijinal arşivim, çekim projelerim ve sosyal medya teslim akışım aynı yerde olacak. Uygulamayı kendi bilgisayarımda tekrar tekrar açıp kullanacağım. Kişisel fotoğraflar ve proje kayıtları benim seçtiğim yerel depoda saklanır. Bu görev dosyası bütün kapsamı içerir.

**En önemli kabul senaryosu.** Bir maç klasörünü bıraktım. Seri çekim gruplarını gezip 20 kare seçtim. Araç her kare için oyuncuya göre bir 4:5 kadraj önerdi. İşaretlenen zor kareleri düzelttim. Verdiğim tek XMP renk presetini seçtim. Üç farklı karede sonucu önizledim. 20 adet gerçek **1080×1350 JPG** içeren bir ZIP indirdim. Seçtiğim üç Story ve bir Reels kapağının **1080×1920** çıktıları ayrı klasörlere yerleşti. Ertesi gün programı yeniden açtım, iş listeme yeni görev yazdım, kaydettiğim 6000×4000 örnek orijinali arşivden aynen dışa çıkardım ve aynı ayarlarla yeni maça başladım.

## 0. Bu gece otonom uygulama talimatı

Bu sıfırdan başlayan yeni bir ürün. Repoda yalnızca bu dosya veya bir README varsa normal kabul et ve projeyi kur. Ben bilgisayarı kapatıp uyuyacağım. Bu oturum boyunca proje klasöründe dosya oluşturma ve düzenleme, geliştirici bağımlılıklarını kurma, sentetik demo üretme, test/build çalıştırma, hata düzeltme, yerel sürümü paketleme, dokümantasyon yazma ve bağlı repodaki yetkili çalışma dalına commit/push için yetki veriyorum. Bu işleri yürütürken benden rutin karar, onay, örnek fotoğraf veya XMP isteme. Belirsiz konularda sağlam ve değiştirilebilir varsayılanlar seç, ilerle ve sabah özette belirt. Yayıma alma ve `main` dalına birleştirme benim incelemem sonrasında gerçekleşir. Kullanıcı dosyaları, kimlik bilgileri ve gerçek medya çalışma dalının dışında kalır.

### Başlarken

1. Depoyu, ortamı ve mevcut yetkili çalışma dalını kontrol et. Başlatma ve test yolunu seç. 8–12 maddelik uygulanabilir bir iş listesi yaz ve aynı oturumda hemen ilk maddeyi uygula. Uzun tasarım tartışmasıyla başlamaktansa dosya yazıp ilk çalışan uygulamayı erken aç.
2. Bulutta geliştirdiğin için bu gece benim bilgisayarım, yerel Adobe kurulumum, harici SSD’m ve kişisel dosyalarım yerine sentetik demoları kullan. Uygulama ilk açılışta kendi arşiv klasörümü ve presetimi seçebileceğim noktaya kadar hazır olsun. Adobe işleme adımının nerede doğrulandığını ve benim kurulumumda ilk neyi deneyeceğimi yaz. Uygulama Claude’a yeniden komut vermeden kendi başına açılıp kullanılabilsin.
3. Gerekli ürün kurallarını repo içindeki `CLAUDE.md` dosyasına kısa biçimde yaz. Şartnameyi repo içinde bırak. Bir aşama doğrulanınca çalışan parçayı commit et ve atanan/yetkili dalı güncelle. İlerleme dosyasında son geçen komutu, kalan testleri ve sıradaki işi tut. Build veya kullanılabilir prototip yalnız bulut makinesindeki geçici dizinde kalmasın.

### Bir şey takılırsa

- Hatanın tekrarlanabildiği en küçük örneği çıkar. Ortam veya paket hatasında resmi dokümana, kurulu araçlara ve desteklenen alternatif bağımlılıklara bak. Yeni bağımlılık kurulamıyorsa mevcut araçlarla çalışan eşdeğer çekirdeği tamamla. Sürekli aynı komutu tekrarlamak yerine sebebe göre yaklaşım değiştir. Ardından bağımsız işleri sürdür.
- İzin veya giriş ekranı yakalarsan erişilebilir çalışma alanında devam et. Eksik yetkiye bağlı adımı ilerleme dosyasına yaz, onu atlayarak yerelde test edilebilir yol bırak. Ücretli hizmet, erişim kuralı değişikliği veya kullanıcı hesabıyla giriş gerektiren bir bağımlılığı temel özellik şartı haline getirme. Hesap, kimlik bilgisi ve gerçek medya gerektirmeyen akışları önce tamamla.
- Kullanıcı gerçek fotoğraf yüklemediyse orijinal çözünürlüklü sentetik kareler üret. Özel XMP yüklenmemişse açık etiketli demo preset/ara dosya kullan. Demo çıktısını gerçek Adobe destek kanıtı olarak sayma. Windows veya macOS üzerinde çalıştırılamayan bir paketi **O platformda doğrulanmadı** olarak raporla.
- Kota veya oturum süresi yaklaşırsa son çalışan değişikliği commit et. `SABAH_BURADAN_BASLA.md` içine nasıl açacağımı ve neyin beklediğini yaz. Nihai dosyaları bildir. Bir aşama yarıda kalırsa sabah açılabilen iş en güncel çalışan commit olmalı.

### Çalışma kalitesi

Görev için mevcut Claude kullanım hakkını kapsamlı geliştirme ve tekrarlanan doğrulamada kullan. İlk build geçince durma. En az bir kod inceleme turu, bir gerçek kullanıcı akışı turu ve bir hata/kurtarma turu yap. Testi geçen işe yeni, gereksiz bir katman eklemek yerine günlük görevimi gerçekten hızlandıran fonksiyonları sırayla tamamla. Masaüstü deneyimini, büyük arşivi ve geri yüklemeyi ikinci turda özellikle zorla. Bitirme ölçütlerini tamamlanma durumuna göre yaz. Oturum imkan verdiği sürece bağımsız bekleyen işlere devam et.

## 1. Ürün kapsamı ve çalışma önceliği

Altı iş akışını bitir. Bunlar günlük kullanımda birbirini tamamlasın.

1. **Seri çekim ayıklama.** Klasör alımı, seri grupları, hızlı karşılaştırma ve kullanıcı onaylı seçki.
2. **Sosyal medya kadrajları.** 1080×1350 feed ve carousel, 1080×1920 Story ve Reels kapağı, tek presetle toplu fotoğraf hazırlama.
3. **Toplu isimlendirme.** Proje şablonları, özgün kaynak adıyla bağ ve teslim sırasına göre tutarlı adlar.
4. **Seçki PDF’i ve kapak adayları.** Numaralı paylaşılabilir önizleme, carousel sırası, kapak ve Story çıktıları.
5. **Videodan kurgu listesi.** Klipleri bulma, iyi anları zamanıyla işaretleme ve kurguya aktarılabilir referans paketi.
6. **Teslim kontrolü.** Gerçek dosya doğrulaması, eksiklere giden bağlantılar, temiz ZIP ve teslim özeti.

Bu altı akışı iş listesi, proje merkezi ve orijinal arşivle birleştir. Önce 4:5 fotoğraf çıktısı uçtan uca çalışsın ve gerçek dosyayı test et. Ardından temel görev listesi ve orijinal arşiv kopya/geri alma dâhil ürünün günlük omurgasını tamamla. Sırada Adobe renk köprüsü, güvenilir kadraj onayı ve kalan modüller var. Eforu uzun açıklamalara değil, çalışan arayüze, dosya doğrulamasına, performansa ve ikinci tur hata düzeltmeye ayır. Kullanıcı seçimi gerektirmeyen rutin mimari kararları kendin al. Ücretli servis veya harici hesap gerektiren opsiyonları kapalı başlat. İlk test ortamında Adobe erişimi eksikse renk adımı için yerel köprüyü ve doğrulama prosedürünü tamamla. Bu arada bütün bağımsız özellikleri çalıştır.

## 2. Sosyal medya formatları

Bu ölçüler benim teslim şablonlarım. Format adlarını ve varsayılan ölçüleri tutarlı kullan. Her çıktı kendi dosya türü, kadrajı ve teslim amacıyla izlenir.

| İş | Varsayılan ölçü | Dosya ve davranış |
| --- | --- | --- |
| Instagram feed fotoğrafı | **1080×1350, 4:5** | Ana çıktı. sRGB JPG. Tüm seçili fotoğraflar bu akışa girer. |
| Instagram carousel | **1080×1350, 4:5** | Elle sıralanmış slaytlar. Her slayt ayrı JPG, birinci slayt kapak olarak işaretlenebilir. |
| Instagram Story | **1080×1920, 9:16** | Yalnızca Story için işaretlenen kareler. Kendi onaylı kadrajı ve açılıp kapanan güvenli alan kılavuzu vardır. |
| Reels kapağı | **1080×1920, 9:16** | Fotoğraftan veya videoda benim seçtiğim kareden JPG. Dikey görünüm ve ayarlanabilir 4:5/3:4 merkez önizleme kılavuzları. |
| Dikey video referansı | **9:16 çalışma çerçevesi** | Kurgu adayı ve zaman kodu. Klip dışa aktarımı ayrıca seçilirse hedef **1080×1920 MP4**. |

Seçim ve kadraj her format için ayrı tutulur. Feed için seçilen tüm fotoğrafları otomatik Story’ye de atama. Story ve kapak için **Bu kareyi kullan** eylemi sun. 4:5 kırpılmış dosyadan tekrar dikey kırpma yapma. Her çıktı yönü düzeltilmiş orijinalden veya aynı geometriye sahip tam boy renkli ara dosyadan üretilir. Güvenli alan ve profil görünümü çizgilerini düzenlenebilir kılavuz olarak tanımla. Fotoğrafın içine çizgi, tanıtım yazısı, filigran veya logo gömme. PDF’deki gerçek işaretlemeler ve kullanıcı isteğiyle ayrı çıktı alınan onay kopyaları bu kuralın dışında kendi amaçlarına göre işlenir.

## 3. Ana ekran ve çalışma masası

Uygulama açıldığında **Bugün** ekranında önce **Yeni teslim**, **Görev ekle** ve varsa **Son projeye dön** görünsün. Altta yaklaşan işler, arşiv durumu, tamamlanan teslimler ve tekrar kullanılabilir şablonlar. Proje kartında etkinlik, tarih, seçilen fotoğraf, sorunlu kadraj ve hazır çıktı sayısı yeterli. Örnek proje içerik taşımayan boş panonun arkasına saklanmasın. İlk açılışta tek eylemle oynanabilir bir örnek olsun.

Masaüstü çalışma ekranı şu yapıda olsun.

- Üstte proje adı ve **İçe al → Seç → Kadraj ve renk → Paketle** adımları. Önceki adıma dönülebilsin. İşi doğrulanabilir duruma getirmeden bir sonraki adıma geçildiğinde açık bekleyenler görünür kalsın.
- Ortada geniş görsel alan. Solda koleksiyonlar veya filtreler. Sağda seçili karenin ayarı veya teslim özeti. Sağ panel kapatılabilsin. Yoğun çalışırken fotoğraf yeterince büyük görünsün.
- Altta ince film şeridi, seçili kare, ileri/geri ve sıra numarası. Oynatılan video kareleri fotoğraf seçim durumlarından ayrılır.
- Klavyeyle hızlı gezinme. Oklar önceki ve sonraki kare, `1` seç, `2` eleme işareti, `0` sıfırla, `F` favori, `C` karşılaştır, `G` ızgara; tarayıcının veya metin alanının doğal kısayollarını bozma. Uygulama içinden kısayollar görüntülenebilsin. Her işlem fareyle de erişilebilir olsun.
- Koyu füme çalışma alanı, okunabilir nötr tipografi ve tek ana vurgu. Renkli durumlar metin ve simgeyle de ayrılsın. Menü kalabalığını azalt. Ürün metinleri Türkçe, kısa ve işlem odaklı olsun. 390 px genişlikte teslim özeti ve seçkiyi görüntüleme rahat çalışsın. Ağır toplu düzenleme için masaüstü yerleşimi optimize et.

Her işten sonra aynı proje tekrar kullanılabilsin. **Şablondan yeni teslim** kaynak yolu, dosya adlandırma, çıktı formatı, varsayılan preset ve teslim hedeflerini kopyalayabilsin. Önceki projeye ait medya, kişi onayları ve teslim notları yeni işe taşınmasın. İlk hazır şablonlar **Maç Günü**, **Alçak Tekme Röportaj** ve **Konser** olsun. Sabit logo, sabit metin veya önceden tanımlanmış kişi gerektirmesin. Ben kendi şablonumu ekleyebileyim.

## 4. Klasör içe alma ve dosya yönetimi

Dosya seçimi, çoklu seçim ve bir klasör içe alma çalışsın. SD kart veya harici disk okunsa bile dosyaları silme, yeniden adlandırma veya üzerine yazma. Yerelde saklanan proje, kaynak konumuna referans ve küçük önizleme önbelleği tutabilir. İlk açılışta kaynaklar taşınacaksa açık bir kopyalama eylemi olsun. Disk sonradan ayrıldığında ilgili fotoğrafları **Kaynak bulunamadı** olarak göster ve klasörü yeniden bağlama seçeneği ver. Yeniden bağlama mevcut kadrajları kaybetmesin.

- JPEG ve PNG dosyalarını yerel olarak içe al. Fotoğraf işleme akışını etkileyen EXIF yönünü başta normalize et. Adobe köprüsü varsa Sony ARW ve desteklenen diğer RAW türlerini ona yönlendir. RAW için gömülü önizleme kullanılabiliyorsa bunu **RAW önizlemesi** olarak işaretle. ICC profili ve fotoğraf yönü tespit edilen dosyalarda doğru görüntüye giden yolu test et. Format desteğini resmi özellik veya gerçek dosya denemesiyle doğrula.
- Desteklenen kaynaklarda dosya adı, uzantı, boyut, çözünürlük, çekim saati ve varsa kamera türü. Eksik alanlar **Bilinmiyor** olarak kalır. Dosya sırasına sessizce zaman uydurma. Kullanıcı çekim saatine, dosya adına, içe alma sırasına veya elle belirlediği sıraya göre sıralayabilsin.
- Aynı dosya baytlarını içerik özetiyle işaretle. Benzer kare ile birebir kopyayı farklı göster. Aynı gövdeye sahip RAW ve JPEG ancak kaynak klasörü ve dosya bilgileri makul biçimde eşleşiyorsa çift olarak göster. Bir çiftin düşük boyutlu önizlemesi seçim için, kaliteli ana dosyası işleme için kullanılabilir. Kullanıcı ana kaynağı değiştirebilsin. Aynı isimli farklı kamera veya klasör dosyaları bağımsız kalsın.
- Medyaya stabil bir kimlik ver. Sonradan dosya adı değiştirilse de seçim, kadraj, not ve çıktı eşlemesi kaybolmasın. Proje arşivi ile kamuya giden teslim ZIP’ini ayır. Dışa aktarım adı üretilirken orijinal konum sadece proje içinde kalır.
- Çok dosyada önce liste ve küçük önizlemeler gelsin, tam boy kod çözme ihtiyaç oldukça çalışsın. Kaynak dosya sayısını, geçerli, tekrar, desteklenmeyen ve hatalı toplamlarını ayrı göster. İçe alma iptal edilebilsin. Yeniden seçimde aynı dosyalar iki defa işlenmesin. Kısmi içe alım sonrası proje açılabilir durumda kalsın.

## 5. Seri çekim ayıklama

Bir hücumun veya pota altındaki pozisyonun peş peşe çekilmiş karelerini birlikte göster. Çekim zamanı, dosya sırası ve küçük önizleme benzerliği üzerinden aday gruplar çıkar. Aynı zaman bilgisi olan iki farklı kamera veya konu için gruplamayı kullanıcı onayına bırak. Kullanıcı grupları ayırabilsin, birleştirebilsin ve önizleme benzerliği eşiğini değiştirebilsin. Süresi bulunmayan karelerde görsel eşleşmeye düşük güven etiketiyle yaklaş. Aynı kaynak ve ayarlar her taramada aynı sıralamayı üretsin.

**Grup görünümü.** İlk ekranda temsilci kare, grup adedi, çekim zaman aralığı ve seçilen sayısı olsun. Grubu açınca tüm kareleri kuyruk gibi göster. İki kareyi 1:1 piksel yakınlaştırmayla karşılaştırabilmeliyim. İki tarafta aynı bölgeye yakınlaşma, göz ve forma keskinliği ile topun anını karşılaştırmayı kolaylaştırır. Klavyeyle grup içinde ilerle, favori ver, gruptan bir veya birkaç kare seç. Seçki sıralaması ayrı tutulur.

**Kalite işaretleri.** Aşırı karanlık, aşırı parlak veya düşük keskinlik adayları isteğe bağlı **Kontrol et** etiketi alsın. Bu işaretler mevcut analiz yöntemi ve güven düzeyiyle gösterilir. Kasıtlı hareket bulanıklığı, düşük ışık estetiği, spot ışığı ve tribün karanlığında kullanıcı kararını koru. Otomatik işaretleme seçili fotoğrafı paketten çıkarmaz. Toplu yalnız kopyaları ayıklama eylemi bile önce hangi dosyaların etkileneceğini gösterir ve geri alınabilir.

**Seçim durumu.** Kararsız, seçildi ve elendi çakışmasın. Favori ve kapak adayı ek işarettir. “Seçili 24 / hedef 20” gibi sayaçlar gerçek işaretleri gösterir. Filtrelenmiş ekranda toplu seçim yapılırken kaç kare etkilendiğini yaz. Kullanıcı yanlış seçim yaptıysa geri alma ve yeniden yapma çalışsın. Seçimi değiştirince bağlı kadrajı sakla. Dışa aktarılacak listeyi seçim değişiklikleriyle anında güncelle.

## 6. Oyuncuya göre kadraj ve fotoğrafı koruma

Fotoğraftaki piksellere estetik müdahale olarak yalnızca seçili XMP’nin izin verilen renk değişiklikleri uygulanır. Geometrik çıktı için kaynak görüntüye orantılı kırpma ve yeniden boyutlandırma yapılır. Yüz, forma, kol, el, top ve arka plan içerikleri kaynak görsele ait kalır. Esnetme, yapay zekâyla tamamlama, yeniden çizme, rötuş, yapay keskinleştirme, yüz düzeltme ve otomatik arka plan değiştirme kullanma. EXIF düzeltmesi dışında kendiliğinden döndürme uygulama. Kullanıcı renk efektinin yanında ayrıca yeniden boyutlandırmaya onay verirken gerçek kaynak kalitesini koru.

### Kadraj önerisi

- Yerelde çalışabilen, doğrulanmış kişi algılaması kullanabiliyorsan aday dikdörtgenler üret. Oyuncunun adı veya kimliği gerekmiyor. Tek belirgin kişide öneriyi onun çevresinde başlat. Çift oyuncu, maskot, kalabalık tribün, küçük silüet, yüzün görünmemesi veya kişi algılamasının devre dışı olması durumunda gerekçeyi gösterip kadraj onayı iste. Algılayıcı kullanılamıyorsa elle işaretleme ve konservatif önizleme eksiksiz çalışsın. Merkez kırpmasını kişi algılaması yapılmış gibi sunma.
- Sağlıklı bir kadraj için ana kişi, baş boşluğu ve hareket yönündeki alanı puanla. Tekrarlanamayacak bir hareketin devamındaki el veya top görünüyorsa onu koruyabileceğim ikinci kutu eklenebilsin. Birden fazla koruma alanı olabilir. Bütün görüntü içinde kalacak 4:5 veya 9:16 dikdörtgenlerini değerlendir. Birden fazla geçerli adayda öneri, ilgili format ve güven düzeyiyle görünür.
- Kullanıcı kişiye tıklayıp hedefi değiştirebilsin. Pencereyi taşıyabilsin, yakınlaştırabilsin, korunan alanı dikdörtgenle belirleyebilsin, öneriye dönebilsin ve orijinal görüntüyü tek tuşla karşılaştırabilsin. Yakın karelere aynı yaklaşımı uygula eylemi sadece seçilen grup ve format dahilinde kullanılabilir. Her karede kutuları yeniden kontrol et ve şüpheli olanları onay listesine bırak. Kullanıcının elle onayladığı kadrajı yeniden algılama ile değiştirme.
- Kaynağın kendisinde kesilmiş bir baş, el veya omuz varsa bunu yeni bir kırpma ihlaliyle karıştırma. Kaynak çerçeveyi, önerilen sınırı ve kaybolacak alanı görsel olarak ayır. Kontrol edilen bölge ile algılayamadığın bölgeyi aynı kesinlikte sunma.

### Geometri ve onay

Koordinatları yönü düzeltilmiş tam kaynak görüntüde normalize edilmiş biçimde sakla. Piksel aralığını açıkça tanımla. Önizleme, kılavuz ve tam boy çıktı aynı kırpma hesabını kullansın. Bir piksel kenar yuvarlamasının koruma bölgesini bozmadığını test et. EXIF yönü 2–8 gibi yansıma ve dönüş örneklerini ele al. Ekrandaki seçim Adobe’den gelen ara dosyanın geometri ve yönüyle uyuşmuyorsa dur ve görüntüyü eşle. Kaynak görüntüyü değiştirirsem eski onayı geçersiz kıl ve etkilenen formatı yeniden göster.

Bir koruma alanı seçilmiş orana fiziksel olarak sığmıyorsa **Kadraj kararı bekliyor** durumu oluşur. İki açık eylem ver. **Kadrajı elle belirle** ve **Tam kareyi düz kenarla sığdır**. Düz kenarın rengini ben seçeyim. Şablonda ben açıkça seçmediysem otomatik olarak ekleme. Korunacak oyuncu veya bölgeyi kesen bir kadraj kullanıcı tarafından onaylanmadan nihai pakete hazır sayılmaz. Küçük kaynaktan büyütme gerektiğinde kaynak ve kırpılan efektif piksel ölçüsünü, hedefle birlikte göster. Kullanıcı kaliteye rağmen onay verebilir. Kaynağa yeni detay eklendiği iddiasında bulunma.

### Renk ve kadrajın sırası

XMP rengini uygulanabilir tam boy kaynaktan al, sonra doğru format için onaylı kadrajı işle. Ara dosya tam boy ve aynı çerçevede kalsın. Adobe kaynak dosyanın yönünü çıktı aşamasında fiziksel olarak düzeltiyorsa bu yönü tekrar uygulama. Aynı kaynak için çıktı kodlamasını gereksiz yere tekrarlama. Oran, renk dönüşümü ve JPEG sıkıştırması dışında fotoğrafa ayrıca değişiklik uygulama.

## 7. Gerçek XMP iş akışı

Bir etkinlik için benim yüklediğim tek `.xmp` Lightroom/Camera Raw renk presetini seç. Preset adı, dosya kimliği ve uygulanma durumu projede görünür olsun. Kullanıcı RAW, JPEG ve farklı kamera fotoğraflarını birlikte seçerse preset uyumsuzluğunu kaynak bazında göster. Renk profili veya panel ayarı o formatta kullanılamıyorsa uygulandı diye işaretleme. Eşleşmeyen preset yüzünden bir kareye farklı filtre uygulama.

- Adobe’nin tanıyacağı bir **Develop preset** ile tek fotoğrafa ait **XMP yan dosyası** arasındaki farkı kontrol et. Desteklenmeyen belge tipine sade bir çözüm ver. Kullanıcı isterse Lightroom’dan renk ayarlarını içeren yeni bir preset dışa aktarsın. Tek bir `.xmp` dosyasının içeriğini kopyalamak efektin piksele işlendiğini kanıtlamaz.
- Presette beyaz dengesi, ton eğrisi, HSL, renk profili veya pozlama gibi renk ve ton değerleri bulunabilir. Bunları presetin parçası olarak uygula. Presetin içinde kırpma, perspektif, maske, rötuş, optik geometri veya renk kapsamı dışındaki değişiklikler varsa **Bu ayarlar görüntünün yapısını etkileyebilir** uyarısı göster ve renk odaklı preset ile devam yolu ver. Dokümanda adı geçmeyen XMP değerlerini körlemesine silip aynı preset olarak sunma.
- Tam otomatik Adobe entegrasyonu için kurulu Lightroom Classic veya Camera Raw ortamını ve güncel resmi entegrasyon yolunu doğrula. Uygunsa Lightroom Classic eklentisi veya Adobe dışa aktarma eylemiyle bağlı akış kur. Proje kendi klasöründen alınan fotoğraflara uygulanmış tam boy, aynı geometride çıktıyı takip edebilsin. Entegrasyonun hazır sayılması için üç farklı kaynakta gerçek uygulamayla efekt ve çıktı doğrulaması gerekir.
- İlk kararlı sürümde **Adobe klasör köprüsü** de kullanılabilir. Seçilen kaynakları orijinalleri bozmadan işlem klasörüne hazırla. Adobe’de seçili fotoğraflara aynı preset bir defada uygulanır. Adobe tam boy TIFF veya uygun tam boy JPEG çıktısını beklenen klasöre verir. Uygulama bunları stabil kaynak kimliği ve iş manifestiyle eşler. Sadece dosya gövdesi veya toplam adet üzerinden eşleme yapma. Yanlış klasör, eksik ara dosya, ad değişikliği ve farklı çerçeve durumlarında sorun kırpma öncesinde yakalanır. Önerilen aktarım adlarında kaynak uzantısını ve özgün dosya adını manifestte koru.
- **Önizleme.** Önden/yakın plan bir oyuncu, loş ortam ve parlak spot veya açık saha içeren üç farklı kare seçilebilir olsun. Yan yana veya sürgülü önce/sonra önizlemesi aynı kadrajı gösterir. Gerçek Adobe çıktısı geldiğinde **XMP uygulandı** ile **Kullanıcı onayladı** ayrı durumlar olsun. Ben onayla toplu üretime geçebileyim. İş başladıktan sonra preset değişirse önceki çıktı sürümü ile yeni çıktıyı ayır ve eski sürümün teslim denetimini geçersiz kıl.
- Çalıştığın ortamda Adobe yoksa kadraj ve ZIP uygulamasını çalışır teslim et. Adobe köprüsünü gerçek kurulum adımları, örnek iş manifesti ve beklenen çıktı diziniyle tamamla. Adobe olmadan yapılan geometrik işlem veya test verisine **Renk uygulanmadı** ya da **Demo** etiketi ver. Yarım kalmış XMP işini gerçek efekt uygulanmış gibi ZIP’e koyma. Kullanıcı açıkça yalnız kadraj teslimi seçtiğinde bu yol ayrı bir işlem olarak dışa aktarılabilir.

## 8. Toplu isimlendirme ve proje şablonları

Tek ekranda mevcut adı, önerilen yeni adı ve paketteki konumu göster. En az üç düzenle ilerle. **Orijinal adı koru**, **Etkinlik + sıra**, **Tarih + etkinlik + sıra**. Varsayılan orijinal adı korumak. Elle sıralanmış bir carousel oluşturduğumda sırasını garanti eden `01_`, `02_` benzeri ön ekleri isteğe bağlı olarak kullanabileyim. Bağımsız çıktı adları için örnekler `FB_MAC_01_FEED.jpg`, `FB_MAC_01_STORY.jpg`, `ALCAK_TEKME_KAPAK_01.jpg`. Kodlamayı veya ayırıcıları kullanıcı seçebilir. Böylece adlandırma Fenerbahçe, Alçak Tekme ve konser projelerinde aynı kurala zorlanmaz.

- Proje şablonunda tercih edilen dosya adı, JPEG kalitesi, çıktı türü, varsayılan XMP, güvenli alan kılavuzu, carousel sırası şablonu ve video işaret kategorileri yer alabilir. Ad önerisinde tarih proje saat dilimini kullanır. Türkçe karakterleri destekle. Windows ve macOS dosya adıyla uyumsuz karakterleri görünür bir kuralla değiştir. Önizleme ve son dosya adı aynı fonksiyondan gelsin.
- Aynı ad farklı kaynaklardan gelirse sırayı ve kimliği koruyan bir çakışma çözümü uygula. Kullanıcıya kaç çakışma olduğunu göster. Bir işin yeniden çalıştırılmasında aynı sıralama aynı adları verir. Son teslimden sonra sıra değiştirildiğinde yeni paket sürümü önizlet. Önceki paketin üstüne kendiliğinden yazma.
- Her çıktı için kaynak kimliği, özgün dosya adı, çıktı adı, format, kadraj sürümü ve preset sürümünü kayıt altında tut. Proje içi eşleme tablosu bir hata bulunursa orijinali hızlı açmayı sağlasın. Gerektiğinde iç kullanım için ayrı CSV alınabilsin.

## 9. Seçki PDF’i, carousel ve kapak adayları

### Seçki PDF’i

İşaretlediğim fotoğraflardan bir seçki PDF’i oluştur. Üstte proje adı, tarih ve sürüm. Altında net ve numaralı küçük kareler. Her karenin altında kısa kaynak adı veya benim verdiğim etiket. Bir sayfada 6, 12 veya 20 önizleme seçenekleri sun. A4 portre ve A4 yatay çalışsın. Türkçe karakterler, uzun dosya adları ve sayfa sonu bölünmeleri düzgün görünsün. İsteğe bağlı iç yorumlar ayrı onayla görünür. PDF, JPG teslimlerine dahil edilirse proje adlandırma şablonunu uygula. PDF’de görüntülerin görüntüleme sırası ve numarası iç paket eşlemesiyle tutarlı olsun. PDF ile paylaşıma hazır JPG çıktısı ayrı üretilebilsin.

### Carousel masası

Seçkiden carousel oluştur. Kartları sürükleyerek veya erişilebilir ok düğmeleriyle sırala. Telefon önizlemesinde ilk kareyi ve ardışık geçişi gör. Bir slaytı çıkarmak fotoğrafı asıl seçkiden çıkarmasın. Paket içinde sıra 01’den başlasın ve her slayt doğrulanmış 1080×1350 olsun. Kartların seçim durumuyla carousel içindeki sıra ayrı saklansın. İki sürüm hazırlıyorsam birinci kareyi ve sıralamayı değiştirerek çoğaltabileyim. Aynı oyuncunun benzer kareleri art arda kullanıldığında açık bir uyarı olabilir. Karar kullanıcıda kalır.

### Reels kapağı ve Story

Fotoğrafı favori veya kapak adayı olarak işaretle. Video oynatıcıda durduğum gerçek kareyi de kapak adayı olarak kaydedebilmeliyim. Kapak adayları yan yana 9:16 görünümde ve 4:5/3:4 merkez kılavuzlarıyla karşılaştırılsın. Kılavuzlara başlık, logo, yüz ve metin alanı için düzenlenebilir işaret ekle. Bunlar tasarım kontrolüne yardımcı olan görsel katmanlar. Platformların arayüzü değişebildiği için güncel Meta kaynağıyla doğrulanmayan yerleşimleri kesin diye sunma. Güvenli alanı kapatabilmeliyim. Dışa aktarımda kılavuzlar fotoğrafa işlenmesin. Kapak görselinde hazır text, sahte marka logosu veya otomatik tasarım ekleme. Kullanıcının getirdiği hazır bir kapak JPG’si de aynı format kontrolünden geçebilsin.

## 10. Videodan kurgu listesi

Premiere öncesi zaman alan işi çöz. Her klibi tek tek oynatıp dosya adı ve iyi anları not defterine yazmak yerine bunu proje içinde yapabileyim. `.mp4` ve `.mov` kaynakları ekle. Her birinde süre, çözünürlük, yön, video ve ses bilgisi ile küçük önizleme göster. Tarayıcı oynatıcısı uyumsuzsa yerelde üretilebilen proxy yolunu sağla. Proxy kaynak kimliğine bağlı olsun. Orijinal klip gerekiyorsa tek eylemle konumuna ulaşabileyim. Bir kaynağın ekran dönüşümü veya ses kanalı klipte neyse onu koru ve arayüzde belirt.

- **An işaretle.** Oynat, durdur, zaman çizelgesinde gezin, giriş ve çıkış noktası koy. Kullanıcının kendi etiketlerini ekleyebilmesi için hazır kategoriler olarak **Açılış**, **Oyun anı**, **Tepki**, **B-roll**, **Alıntı**, **Kapanış** ve **Kapak karesi** sun. Aynı klipte birden fazla aralık olsun. Tek kare anı ile süreli anı birbirinden ayır. Aralık dosya süresi içinde kalmalı. İki noktayı ters işaretlersem birini elle düzelteyim.
- **Zaman gösterimi.** Kaynak başlangıcına göre zamanı ve mevcutsa güvenilir gömülü timecode’u ayrı alanlarda göster. Dahili kayıtta hassas zaman birimi kullan ve format bilgisini koru. Kaynak 25, 29.97, 50 veya 59.94 fps ise fps bilgisini kaynağa göre ele al. Değişken fps kullanılan dosyada sabit fps varsayımıyla uydurma kare numarası üretme. Proxy ile gösterilen zamanın orijinale bağlanmasını doğrula. Kesim yapılıyorsa uygulanan gerçek kesim zamanlarını kontrol et.
- **Kurgu taslağı.** İşaretleri elle sıralayarak açılış, ana an, destek görüntüsü ve kapanış düzeni oluştur. Her satırda özgün klip adı, beklenen konum, başlangıç/bitiş, süre, etiket ve not olsun. Yedek planda hangi klibin kullanılacağı isteğe bağlı bir alan. Fiziksel dosyaları taşımadan kullanıcıya ilgili klipleri dışa aktarılabilir bir listede ver. Alçak Tekme şablonunda kurgu notları Türkçe, varsa kullanıcının girdiği röportaj alıntısı özgün dilde kalabilir.
- **Teslim.** UTF-8 CSV ve okunabilir PDF veya Markdown kurgu listesi üret. CSV’nin adı **Premiere kurgu referansı** olabilir. Premiere içinde gerçek işaret veya dizi içe aktarması destekleniyorsa güncel Adobe belgesi ve Premiere testiyle doğrula. İncelenmemiş bir CSV veya XML’i tek tuşla içe aktarılır diye sunma. Kaynağa göre zaman damgası toleransını test et. 9:16 klip önizlemesi ve 1080×1920 MP4 aktarma açılırsa kullanıcı kadrajı onaylasın, ses korunsun, çıktı ölçü ve süre bakımından doğrulansın. Bu özellik ilk fotoğraf teslimini geciktirmesin.

Kırpma ve renk işlemleri fotoğraf presetine bağlıdır. Video kaynağının rengini kendi kendine değiştirme. HDR veya log kaynakta önizleme ile çıktı arasındaki farkı teknik durum olarak göster. Tutarlı yönetim oluşturulmadıysa MP4 dönüştürme adımını beklet, klip listesi ve zaman kodu işlevi çalışmaya devam etsin.

## 11. Teslim kontrolü, ZIP ve geçmiş

Paketle düğmesinden önce kontrol ekranı görünür. Tek üst satırda proje adı, seçilen kare sayısı, onaylanan ve hazır çıktı sayısı. Ayrıntı her sıranın ilgili kadraj veya Adobe durumuna giden bir bağlantı sunmalı. Fotoğraf, Story, kapak ve video sayısı ayrı. **20 feed hazır, 3 Story hazır, 1 kapak hazır, 2 kare kadraj onayı bekliyor** gibi gerçek çıktılardan türeyen bir metin.

### Uygulanacak kontroller

1. İzlenen kaynak mevcut ve açıkça seçilmiş. Kaynak vaat edilen RAW veya JPEG ile eşleşiyor. Eldeki bir ara dosya yanlış iş veya yanlış preset sürümünden gelmiyor.
2. Onay gerektiren kadrajlar çözüldü. Her çıktı beklenen format ve kadraj sürümüne bağlı. Elle onaylanmamış kesilme ve üretilemeyen dosyalar beklentide kalır.
3. 1080×1350 veya 1080×1920 sonucu gerçek dosya çözücüsünden okunur. Yön etiketiyle görünen boyut ve dosyanın gerçek tuvali tutarlıdır. Uzantının `.jpg` olması tek başına JPG kontrolünü geçirmez. Bozuk, sıfır bayt, beklenmedik saydamlık ve hatalı renk profili kontrol edilsin. JPEG için SDR ve sRGB hedefini doğrula. GPS bilgisini teslim kopyasında varsayılan olarak çıkar, kullanıcı tercihli temel telif metadatası kaynağa dokunmadan korunabilir.
4. Dosya adları güvenli, çakışmasız ve beklenen sırada. Paket dışına çıkacak göreli yollar kullanılamaz. Carousel sıradaki eksik slaytı işaretler. Aynı fotoğraf iki formatta yer alıyorsa bu iki bilinçli çıktı sayılır.
5. Renkli teslim için Adobe verisi tamamlanmış. Kadraj teslimi seçildiyse paketin ve özetteki renk durumunun adı bunu yansıtır. Örnek verinin test çıktıları gerçek kaynaklarla karışmaz.
6. Nihai ZIP’i yazdıktan sonra içeriğini aç, beklenen üye adlarını, boyutları ve toplam adedi dosyadan tekrar doğrula. Uygulamanın üretim bildirimindeki sayıyı ZIP’te gerçekten olan dosyadan türet. Başarıya giden yol aynı paketi tekrar açıp inceleyebilsin.

### Paketleme

Varsayılan teslim ZIP’inde yalnızca istenen yayıma hazır çıktılar var. Gereken klasörlerden `FEED_4x5`, `CAROUSEL_4x5`, `STORY_9x16`, `REELS_KAPAK_9x16`, `KURGU` ve `SECKI` oluştur. Hiç çıktı olmayan klasörü ekleme. Orijinal, Adobe ara dosyası, küçük önizleme önbelleği ve iç çalışma kayıtları teslim ZIP’inden ayrı kalsın. Kullanıcı isterse proje arşivini ayrıca dışa aktarabilsin. Bekleyenleri bilinçli dışarıda bırakıp paket almak istersem **Kısmi teslim** eylemi sayıyı ve hariç kalanları gösterip onay ister.

Başarılı teslimde proje adı, sürüm, tarih ve platforma göre adetleri göster. **Teslim mesajını kopyala** eylemi kısa bir metin üretsin. Örnek “Maç günü paketi hazır. 20 feed fotoğrafı, 3 Story ve 1 Reels kapağı var.” Uygulama paylaşım işlemi yapmaz, mesajı bana verir. Önceki ZIP’leri proje geçmişinden bulup yeniden açabilmeliyim. Klasör taşındıysa yeniden konum göstermeyi destekle.

## 12. Sürekli kullanım ve yerel çalışma

Kendi bilgisayarımda açabileceğim bir çalışma ürünü teslim et. Kullanıcı macOS veya Windows üzerindeki Adobe yazılımına ulaşabilsin. Çalıştığın ortamı tespit et ve hangi işletim sisteminde gerçekten kurulum ve kullanım denediğini belirt. Yerel masaüstü uygulaması veya güvenli biçimde yerelde çalışan, tek komutla başlayan bir arayüz seç. Kurulum ve açma adımı tekrarlanabilir olsun. Masaüstü paketleyebiliyorsan gerçekten yüklenen veya açılan paketi üret. Paketleme doğrulanamazsa kaynakla birlikte kanıtladığın başlatıcı ve kısa kurulum adımlarını ver. Erişilebilir sade bir başlatma seçeneği, karmaşık geliştirme komutlarını her seferinde yazmamı engellesin.

Proje durumu, seçki, kadraj, kaynak kimliği, XMP bağlantısı, teslim şablonları ve iş sırası yeniden başlatınca korunmalı. Varsayılan renk işlemi ve fotoğraf işleme yerel çalışır. Adobe dışa aktarım adımı yerelde kuruludur. Birden fazla sürümü desteklemek için veri şemasını sürümle ve gerekli geçişleri test et. Kurtarılabilir proje yedeği, seçili ayarların JSON dışa aktarımı ve kaynak klasörünü yeniden bağlama işlevi ver. Büyük medya dosyalarını proje durumuna base64 biçiminde doldurma. Kullanıcının her gün erişeceği klasör yapısını tarif et. Ham dosyaları tutma ve yalnızca üretilen önbelleği temizleme işlemleri ayrı kalsın.

Yerel servis seçersen yalnızca yerel erişimle başlat, dosya erişimini kullanıcının açtığı kaynak ve çıktı dizinleriyle sınırla. Kütüphane seçerken ortamın desteklediği sürümleri doğrula ve kilit dosyası ekle. Görüntü, ZIP ve harici süreç işleminde güvenilir, bakımı süren araçları seç. XML/XMP içeriğini dosya verisi olarak işle. Orijinal fotoğrafı koruyan akışın her aşamasını test et. Uygulama içindeki veriler veya fotoğraflar arka planda bir hizmete gönderilmez. Ücretli API veya hesabı ilk kurulumun koşulu yapma.

Uzun işler için işlem kuyruğu, sınırlı eşzamanlılık, ilerleme, geçici dosya ve yeniden deneme tasarla. Kullanıcı kapatıp yeniden açınca tamamlanan işlerin durumu görünsün, yarıda kalan kısım güvenle yeniden çalışabilsin. Başarılı fotoğrafları yeniden kodlamak zorunda bırakma. Aynı kaynak, format, preset ve kadraj sürümü için tekrarlı isteği tanı. Yarım ZIP’i hazır diye gösterme. Disk dolması, klasör yetkisi, kaybolan kaynak, kapanan Adobe, video çözücüsü hatası ve dosya bozulması için kısa ve düzeltilebilir hata mesajı kullan. Yaşayan bir projeye ait veri, hangi anda kaydedildiği belli olmadan kaybolmasın.

## 13. Bugün ekranı ve kişisel iş listesi

Bu alan Trello’dan bağımsız olarak kendi çekim işimi yazabileceğim hızlı giriş olsun. Menüde **Bugün · Projeler · İş Listesi · Arşiv** ana girişleri ve bir **Yeni** düğmesi bulunsun. Teslim geçmişi projeden ve global aramadan açılır. Projenin alt sekmeleri **Özet · Seçki · Kadraj ve renk · Kurgu · Teslim**. Telefonda Bugün, İş Listesi ve teslim özeti rahat okunur. Büyük fotoğraf düzenleme alanı masaüstüne göre tasarlanır.

### Hızlı ekleme ve düzenleme

- Sadece başlık yazarak Enter ile görev ekleyebileyim. Örnek “Maçtan 20 kare seç”, “Gabriel röportajına kapak hazırla”, “Konser RAW’larını diske al”. İstenirse açılır ayrıntıda son tarih, saat, öncelik, etiket, proje, durum, kısa not, kontrol listesi ve referans URL eklenir. Bir proje seçmeden de kişisel iş yazabilmeliyim. Sonradan projeye bağlamak tek işlem olsun.
- **Yapılacak**, **Üzerinde çalışıyorum**, **Bekliyor**, **Tamamlandı** durumları. Bekleyen görev kısa bir gerekçeyle işaretlenebilir. Proje ve görev durumu ayrı tutulur. Bir görev tamamlandığında bağlı projenin tamamı kendiliğinden kapanmaz. Her teslim işi ilgili fotoğraf seçkisine, video işaretine, kadraja, arşiv koleksiyonuna veya ZIP kaydına bağlanabilir. Link ilgili gerçek ekrana gider.
- Görevleri tarih ve önceliğe göre sıralayabilirim. Ben elle sıra belirlediysem bu sıra kaydedilsin. Bir görev birden fazla listede görünse bile aynı kimlik ve durum üzerinden açılır. Tamamlayınca geri alabilirim. Toplu durum değiştirmede etkilenen adet görünür. Şablondan gelen bitmiş işler yeni projeye açık olarak gider, görev metninde önceki projenin özel bilgileri taşınmaz.
- Görevin kontrol listesi sarf malzemesi gibi basit çalışsın. Örneğin “XMP uygula”, “Kadrajı kontrol et”, “ZIP açılıyor mu?” Başlık yazıp kontrol eklemek için ayrı modal turu gerekmesin. Üç tıklama içinde düzenle, bitir ve projeye dön akışını test et.
- En az üç tekrar seçeneği sun. Haftalık, belirli gün, tamamlandıktan sonra belirli süre. Gelecek tekrar yalnız bir defa üretilir. Aynı kayıt yeniden açılınca ikinci kez üretme. Silinen veya atlanan bir tekrar bütün seriyi kendi kendine kaldırmaz. Türkçe tarih görünümlerini ve gece yarısı sınırını proje saat dilimine göre kullan. İlk varsayılan saat dilimi `Europe/Istanbul`, ayarlardan değişebilir.

### Günlük görünüm

Üst sırada bugün teslim edilecekler ve geciken işler. Aşağıda yaklaşan yedi gün, devam eden iş, bekleyen onay, son teslim paketi ve yeniden açılabilecek son proje. **Teslim adedi eksik**, **Kadraj onayı bekliyor**, **Arşiv diski bağlı değil** gibi durumlar doğrudan ilgili sorunu açar. Aynı sorun üç kartta tekrar etmesin. Kişisel görev ve sistem uyarısı görsel olarak ayırt edilsin. 80 görev örneğinde arama ve filtre akıcı kalsın.

**Takvim** olanak varsa haftalık ve aylık görünümde yerel proje tarihlerini ve görev son tarihlerini gösterir. İstersen tek etkinlik veya seçilen bir haftayı `.ics` olarak dışa al. Uygulama içinde sistem bildirimi desteklenmiyorsa uyarıları uygulama içinde göster. Kapalı cihazda veya kapalı uygulamada bildirim garantisi verme. Önce görev ekleme ve tekrar kullanılabilir şablon akışı tamamlanır.

## 14. Orijinal fotoğraf ve video arşivi

Arşiv yalnız küçük resim koleksiyonu olmayacak. Kamera dosyalarımı **orijinal çözünürlükte ve orijinal baytlarıyla** geri alabileceğim bir çalışma alanı olacak. Örneğin 6000×4000 kamera dosyasını arşive koyunca boyutu küçülmeden ve renk uygulanmadan saklanır. Çıkış JPG’leri ayrı kayıt olarak bağlanır. RAW, JPG, TIFF ve desteklenen orijinal video kaynaklarının dosya kopyası korunur. Fotoğraf veya video önizleyici bir türü açamıyorsa arşiv kopyası ve orijinal dışa alma yine çalışabilir. Desteği arayüzde ayır.

### Disk seçimi ve depolama modları

- İlk açılışta kullanıcı bir arşiv klasörü seçer. Dahili disk veya harici SSD olabilir. Yolun yazılabilirliğini, boş alanı ve arşiv kökü kimliğini kontrol et. İsim aynı olan farklı diskleri birbirine karıştırma. **Arşive kopyala** varsayılan yol. Bu mod kaynak dosyadan bağımsız, doğrulanmış orijinal kopya üretir. **Klasörü referans olarak ekle** seçeneği yalnızca konumu kataloglar ve **Arşiv kopyası yok** olarak görünür.
- İçe alma öncesinde gerekli alanı, tekrarları düşebilecek tahmini ve diskte kalan boş alanı göster. Çok büyük klasörde toplu kopyalama ve hash hesaplaması akış halinde çalışır. Belleğe tüm dosyaları alma. Kullanıcı iptal edebilir. Tamamlananlar özetlenir, yarım kopyalar arşivde başarıyla korunuyor sayılmaz.
- Çalışan uygulama repo dışında kendi veri dizinini açar. Kaynak medyalar, arşiv, SQLite/veri tabanı, yedek ve teslim ZIP’leri Git içinde depolanmaz. Git’te kaynak kodu, test demoları ve belgeler kalır. Yol ve tanı kayıtları kullanıcı dizinini harici servislere göndermez. Tarayıcı önbelleği arşivin kendisi olarak kullanılmaz. Arşiv büyüklüğü seçilen diskin alanına bağlı olarak canlı gösterilir.

### Orijinalleri doğrula ve geri al

Dosyayı önce staging alanına kopyala. Kopyanın boyutunu ve içerik özetini kaynakla doğrula. Son dosyayı tamamlanmış konumuna al ve veritabanı kaydını tutarlı biçimde hazır olarak işaretle. Süreç yarıda kalırsa yeniden açılışta bu işi **Tamamlanmadı** olarak bul ve güvenli tekrar yolu ver. İşlemden önce ve sonra orijinal kaynakların içeriğini değiştirme. Arşivden **Orijinali aç**, **Orijinali dışa çıkar**, **Koleksiyondaki orijinalleri klasöre kopyala** eylemleri çalışır. Orijinal dışa alma kaynak boyutunu ve kopyası alınan dosyanın içeriğini korur. Aynı isimli farklı kaynak için dikkatli, tekrar edilebilir çakışma çözümü kullan.

### Tekrarları, serileri ve varyantları ayır

- Aynı bayt içeriğinin fiziksel bir kopyası yeterliyse orijinal nesneye birden fazla proje bağlantısı kur. Her projede farklı görünen adı, etiketi ve notu ayrı tut. Güvenilir içerik özeti eşleşmesi tekrarın kanıtı. Görsel benzerlik daha düşük güvenli bir öneridir ve arşiv orijinalini kaldıramaz. RAW+JPEG tamamlayıcı kaynak olarak bağlanır. XMP yan dosyası varsa ayrı nesne olarak kaydedilebilir, fotoğraf dosyasının üzerine işlenmez.
- **Fotoğraf orijinali**, **önizleme**, **Adobe ara dosyası**, **4:5 sosyal medya çıktısı**, **9:16 kapak** ve **ZIP sürümü** ilişkileri ayrı ve görülebilir olsun. Bir kare dört projede kullanılsa bile arşiv öğesi aynı orijinale dönebilir. Bir koleksiyondan kaldırma kaynak dosyayı silmez. İlk sürümde fiziksel orijinal silmeyi varsayılan arayüze koyma. Koleksiyon temizliğini geri alınabilir bağlantı kaldırma olarak yap.
- Harici disk çıkarılırsa küçük önizleme ve etiketler varsa kullanılabilir kalsın, orijinal işlemleri pasif ve açıklamalı olsun. **Diski yeniden bağla** ile güvenilir kök kimliği ve örnek dosyaların hash/metadata kontrolleri üzerinden eşle. Yeni yol eski kütüphane kaydını çoğaltmasın. Göreli olabilen referanslar arşiv taşındığında kullanılabilir kalsın.

### Arama, koleksiyonlar ve yeniden kullanma

Arşivde etkinlik, tarih aralığı, marka/proje, fotoğraf/video türü, orijinal çözünürlük, içe alma tarihi, kullanıcı etiketi, dosya adı, favori ve daha önce kullanıldığı teslim üzerinden arama yap. Örnek “Hamza maç önü”, “Röportaj portre”, “Konser loş sahne”, “Alçak Tekme kapaklık”, “Henüz kullanılmamış dikey kare”. Etiketleri kullanıcı yazar ve toplu uygulayabilir. Medya içindeki kişi kimliğini tanıma varsayımı kurma. Ekip/müşteri adına bilgi girmediysem sahte otomatik etiket gösterme. Türkçe `I/İ/ı/i` ve `ç/ş/ö/ğ/ü` aramasında eşleşme davranışını test et.

**Koleksiyon** fiziksel dosyaları tekrar kopyalamadan farklı işlerde kullanılabilen seçki. Örnek **Oyuncu portreleri**, **Tünel çıkışı**, **Reels kapak adayları**, **Sponsorlu olmayan kullanılabilir kareler**. Son örnekte durum kullanıcı etiketi olarak girilir. Kaydın detayında hangi projede, hangi tarihte, hangi paket sürümünde kullanıldığını göreyim. **Yeni teslimde kullan** düğmesi arşivdeki orijinali kaynak olarak bağlar, yeni işin seçim ve kadrajı bağımsız kalır. Daha önceki kadraj veya preset ancak kullanıcı kopyalamayı seçerse taşınır.

### Yedek ve taşıma

- **Katalog yedeği** seçimleri, görevleri, etiketleri, ilişkileri ve ayarları kapsar. **Tam arşiv yedeği** katalogla birlikte doğrulanmış orijinal dosya kopyalarını kapsar. Bu iki işlemi açık seçilebilir eylemler olarak sun. Orijinal medyayı içermeyen yedeğin adını ve kapsamını açık yaz. Tam arşiv için hedef ayrı bir konum seçilsin ve kapasite kontrolü yapılsın. Önceki iyi yedeğin üzerine başarısız bir işi yazma.
- Yedek manifestinde şema sürümü, oluşturma zamanı, birim kimliği, dosya adedi, katalog ve medya kapsamı, doğrulama bilgisi olsun. Orijinal hash kontrolü ve erişilemeyen kaynak listesi üret. Tam kapsam beklenirken erişilemeyen orijinal varsa yedeği eksikli olarak işaretle. Yedek ve geri yükleme büyük medya dosyalarını taşırken akış halinde çalışsın. Otomatik ZIP gerekiyorsa büyük arşivi tek dev ZIP’e zorlamak yerine doğrulanabilir klasör yedeğini tercih et.
- Geri yükleme önce geçici bir katalogda doğrulanır. Mevcut kütüphaneyi doğrudan ezmeden yeni katalog olarak aç veya çakışma varsa kullanıcıya ayrı açma imkanı ver. Dosya kimliği bozuk, hash’i uyuşmayan veya yol dışına çıkan bir yedeği güvenli hata ile reddet. İşlem ve arşiv önbelleği temizleme yedekten ayrı. Birkaç orijinalin dışa alınması ve SHA-256 karşılaştırmasıyla yedek doğrulaması göster.

## 15. Proje merkezi, brief ve tekrar kullanılabilir işler

Her çekim işi tek bir proje açar. Proje ana sayfasında etkinlik adı, tür, ekip veya marka (kullanıcı belirtirse), etkinlik tarihi, teslim tarihi, brief, çalışma notları ve gereken çıktılar olur. Başlangıçta ad ve tür yeterli. Sonra kullanıcının çalışması ilerledikçe seçki, orijinal medya, video işaretleri, görev, preset, onay ve teslim sürümleri aynı proje altında görünür. Bir fotoğrafı kütüphanede veya görev detayında açtıysam projeye tek eylemle dönebileyim.

- **Teslim hedefi.** “20 feed fotoğrafı, 3 Story, 1 Reels kapağı” gibi adetler girilir. Uygulama fotoğraf seçimi ve hazır dosya sayısını ayrı gösterir. 20 seçilmiş ama 17 doğrulanmışsa “17/20 hazır” yazar. Taslak video notunu bitmiş MP4 diye sayma. Aynı kare birden fazla teslim formatında bu formatlar için ayrı adet olabilir. Proje özetindeki sayılar gerçek dosya kaydından gelir.
- **Bölümler.** Projede **Brief ve notlar**, **Görevler**, **Medya**, **Kurgu**, **Teslimler**. Gereksiz boş bölüm ilk ekranda yük kaplamasın. Başlığa veya özet satırına ekle, içerik geldikçe aç. Hem global listede hem proje içinde ortak nesne kullan. Arayüz metni Türkçe, zaman ve ölçü net.
- **Günlük şablonlar.** Maç Günü için “medyayı içe al, 20 kare seç, feed, Story, ZIP, teslim”; Alçak Tekme için “röportaj kliplerini bağla, alıntı zamanlarını işaretle, kapak ve dikey kurgu listesi”; Konser için “orijinalleri arşivle, setlerden kare seç, XMP renk önizle, 9:16 kapak”. Bunlar başlangıç örnekleri. Kullanıcının kendi görevi, varsayılan ölçüsü, adlandırması ve başlıklarıyla şablon kaydını çoğaltmasını sağla.
- **Saha planı.** Projeye hızlı bir çekilecekler listesi ekle. Sıra, öncelik, fotoğraf/video, konum ve çekildi durumunu tut. Telefon genişliğinde açılabilsin. Çekim kartı ilgili kaynağa bağlanırsa teslim eksikleriyle birlikte görülebilir. Tam kapsamlı zaman çizelgesi ilk gecenin ana hedefini geciktirirse basit ama çalışan çekim listesi teslim et ve kapsamı yaz.
- **Hazır brief kopyası.** Projeye yapıştırılan brief ve kısa notlar doğru proje kapsamında kaydedilsin. Örnek “Kapağa yakın plan, formanın logosu açık görünsün, 4:5 carousel 8 kare”. Kurgunun önemli bölümünde kaynağı ve klip saatini bağlayabilirim. Özgün metni dışa aldığımda Türkçe karakterleri koru.
- **Global arama.** Aynı alandan görev, proje, arşiv öğesi, not ve teslim paketi bulunabilir. Sonuç türünü açık etiketle ve ayrı filtre ver. Depolama durumu zayıf olan girdiyi aramada yine bulabilmeliyim. İlk görünümde arşiv ayrıntısı ve proje ayarına geri dönebilmeliyim.

## 16. Aynı işi tekrar yaptırmayan özellikler

Bu bölümdeki özellikleri basit, gerçekten kullanılabilir halleriyle uygula. Yalnızca gösterim amaçlı boş tuş ekleme. Bağımsız bir özellik henüz doğrulanmadıysa görünür ana menüye koymadan belirli bir bitirme notuna bırak.

### Son teslimden yeniden üret

Önceki ZIP’i açıp aynı projede **Yeni sürüm oluştur** diyebileyim. Önceki seçki, kadrajlar, formatlar, XMP ve adlandırma kopyalanır. İki fotoğrafı değiştirdiğimde değişenleri doğrulamaya gönder. Geri kalan dosyalar aynı ayarlar ve kaynak kimliğindeyse yeniden kullan. Yeni ZIP ayrı sürüm alır. Eski ZIP’i ve hangi fotoğrafların değiştiğini görebileyim. Arşivden yeni projeye kare eklemek önceki teslimi değiştirmez.

### Revizyon kuyruğu

Bir teslim çıktısı üzerinden “Yüz daha yukarıda kalsın”, “Kapağa ikinci fotoğraf”, “Story metin alanı açık kalsın” diye iş yazabilirim. Not ilgili kareye, formata ve paket sürümüne bağlı olur. **Bekliyor**, **Düzeltildi**, **Onaylandı** durumları kısa ve geri alınabilir. Düzeltmeden sonra önceki ve sonraki kadraj yan yana görünür. Bu, kişisel çalışma kuyruğudur. Ekipten canlı yorum alma veya anonim bağlantı için sunucu kurmayı bu sürümün çalışmasına bağlama.

### Tek ekrandan sabah ve teslim kontrolü

**Bugün ne yapacağım?** ekranında önümde üç yüksek etkili iş görünür. Örnek “Konser tesliminde 4 fotoğraf eksik”, “Alçak Tekme kapağı onay bekliyor”, “Maç arşivi harici diske kopyalanmamış”. **Teslim mesajı** seçilen paketin adetlerinden hazır olur. Metni kopyalayıp istediğim kişiye ben gönderirim. Ekip arkadaşına iç RAW klasörü, disk yolu veya özel notlar kazara gitmesin. Teslim ZIP ve iç çalışma arşivini ayrı tut.

### Depolama görünümü

Arşiv, teslim çıktıları, önizleme önbelleği ve geçici dosyalar için kapasite özeti. Dolu disk uyarısında en çok yer kaplayan projeleri göster. Önizleme önbelleğini güvenle yeniden üretilebilen ayrı bir bölge olarak temizleyebilirim. Orijinal dosya yedeği, önbellek temizliği ve klasör referansı silme ayrı işlemler. ZIP’i yeniden üretmek veya önizlemeyi silmek orijinal dosyayı etkilemez.

### Kısa kullanım provası

Arayüzün başlangıcında beni gerçek bir tura sok. **Örnek projeyi aç** ile bir çekimin RAW veya yüksek çözünürlükte JPG örneğini gör, görev ekle, iki seri kareyi karşılaştır, 4:5 kadrajı değiştir, 9:16 kapağı işaretle, örnek ZIP’i dışa aktar, önceki paketi aç ve arşiv orijinalini geri çıkar. Örnek verileri gerçek işime karışmadan tek eylemle gizleyebileyim. Aynı görünümde **Gerçek projeye başla** doğrudan klasör seçimine gider. Kişisel ilk kurulumda arşiv klasörü, varsayılan çıktı dizini ve XMP kütüphanesi seçilebilir. Bunların hepsi daha sonra düzenlenebilir.

## 17. Örnek projeler ve doğrulama tablosu

Örneklerde kullanıcı medyası kullanmadan, kaynak kullanımına izin verilen görseller veya test için üretilmiş örnekler kullan. Geometri testleri renkli işaretli sentetik örneklerle, kadraj deneyimi uygun lisanslı görselle yapılabilir. Model ve demo görseli ekleniyorsa kaynak ve lisans kaydını README’de ver. Demo verisini açıkça etiketle ve gerçek dosyayla birebir aynı iş akışından geçir.

| Senaryo | Test edilecek sonuç |
| --- | --- |
| Basketbol maç günü | Seri çekim, kırpma sınırındaki tek oyuncu, iki oyunculu yatay kare, topu korumaya alma, 4:5 feed ve 9:16 Story paketi. |
| Konser | Düşük ışık ve sert spot, kalite uyarısı kullanan ama kendi seçimini koruyan kullanıcı, tek XMP, Reels kapağı ve farklı aydınlatmada önce/sonra. |
| Alçak Tekme röportaj | Klipten işaret ve kapak karesi, 9:16 önizleme, ayrı kaynak zamanları ve okunabilir kurgu referansı. |
| Eski işten yeni teslim | Şablon ve tercihlerin geliyor, önceki kaynak ve seçim yeni projeye taşınmıyor, ilk proje yeniden açılıyor. |

Otomatik birim, entegrasyon ve arayüz testlerini gerçek kullanım yolundan çalıştır. Şu durumları açıkça örnekle.

1. Dikey, yatay, döndürülmüş ve çok geniş fotoğraftan 4:5 ve 9:16. Beklenen işaret bölgesi hareket etmesin ve yazılan dosya tam ölçüyü taşısın.
2. Kaynağın EXIF yönü farklı, önizleme ile tam boy çıktı aynı kırpmayı gösteriyor. Adobe çıktısında yön bir kez uygulanıyor.
3. Baş ile top 4:5 kutusuna birlikte sığmıyorsa onay bekliyor. Düz kenar yalnız kullanıcı seçince geliyor. Kaynak görüntüdeki form, logo veya şekiller orantılı kalıyor.
4. Çift oyuncu ve kalabalıkta saha seçimi kullanıcının elinde. Onaylı manuel kadraj toplu öneri ile değişmiyor. Aynı görselin feed ve Story kadrajı birbirini etkilemiyor.
5. Yüzler veya kişiler algılanamadığında kullanıcı manuel işaretlemeyi tamamlayabiliyor. Otomatik analiz durumu gerçekte yapılan işlemle eşleşiyor.
6. RAW+JPEG eşleri, aynı gövdeli farklı kamera dosyaları, gerçek tekrarlar, yanlış uzantılı veya bozuk dosya. Seçim ve çıktılar doğru kaynak kimliğinde kalıyor.
7. XMP gerçek Adobe ortamında varsa üç kaynakla doğrudan elle uygulanan presetin çıktısıyla karşılaştır. Aynı girdi ve dışa aktarma ayarlarında renk doğrulamasını yaz. Adobe yoksa staging, kaynak eşleştirme ve kadraj testlerini gerçek ara dosya örnekleriyle çalıştır. Gerçek Adobe doğrulamasının beklediğini ayrı satırda yaz.
8. XMP değişince eski sonuç geçersiz. Yanlış proje ara dosyası, eksik renkli sonuç ve crop/perspektif içeren preset görünür. Başarı sayacı değişiyor.
9. Carousel sırası ZIP’te sayısal ve doğru. PDF numaraları kaynakla eşleşiyor, Türkçe metin ve sayfa kesimi düzgün. Reels kapağında gösterilen kılavuzlar final JPG’de görünmüyor.
10. Dosya boyutu, JPG formatı, sRGB, ölçü ve gerçek ZIP üye sayısı dışarıdan yeniden kontrol ediliyor. Hatalı tek giriş temiz pakette yer almıyor. Kısmi çıkış açık onay istiyor.
11. Ad çakışması, Türkçe ad, aynı çıktı adının tekrar üretimi ve kaynağın orijinal içeriğinin korunması. Test sırasında işlem öncesi ve sonrası kaynak özetlerini karşılaştır.
12. 50, 200 ve ortam kaldırıyorsa 500 dosyada ilk ızgara görüntülenme süresini, toplam işleme süresini ve mümkünse bellek kullanımını ölç. En az 200 örnekte seçim yaparken arayüzün kullanılabilirliğini, iptali ve yeniden denemeyi dene. Sonuçları donanım ve veri türüyle yaz. Yapamadığın ölçümü tahminle doldurma.
13. Bir iş yarıda kapanıyor, açılınca devam kaydı doğru. Diskte olmayan kaynak, yanlış XMP yolu ve taşınmış projeyi geri bağlama kontrollü. Boş veya geçersiz yedek mevcut çalışmayı bozmuyor.
14. Video kaynak zamanı, proxy ve işaret zamanı örneklerde tutarlı. Değişken fps dosyasına karşı kontrol yap. Kaynağı değişince eski notun hangi kayda ait olduğu görünür. PDF/CSV açıldığında Türkçe notlar ve zaman kodları düzgün.
15. Kullanıcı akışında klavye, 390 px teslim özeti, masaüstü 1280 px çalışma alanı, yazdırma ve tüm hata/boş durumları. Yayıma hazır paketten kullanıcı üç örnek JPG’yi açabiliyor.

### Arşiv, iş listesi ve kalıcı kullanım için ek kabul testleri

Ana fotoğraf/video senaryolarının yanında şunları çalıştır. Testleri gerektiğinde küçük sentetik dosya ve geçici test diziniyle yap. Kullanıcı arşivinde test koşma.

1. Son tarih ve proje vermeden görev ekle, sonra haftalık tekrara ve gerçek projeye bağla. Yinelenen görev yalnız bir kez oluşuyor. Görev durumuyla proje durumu bağımsız. Filtrede kaybolan görev aramayla bulunuyor.
2. Bir teslimde iki fotoğraf eksik ve bir Story hazır olsun. **Bugün** iki eksiği, proje ve doğru format bağlantısıyla göstersin. Sorun çözüldüğünde aynı uyarı kapanır. UI sayacı ve ZIP üyesi sayısı tutar.
3. Örnek yüksek çözünürlüklü JPEG veya RAW dosyasını arşive kopyala, kaynak klasör erişimini kes, arşivden orijinali geri çıkar. Kaynak ve geri çıkarılan dosyanın SHA-256 değeri birebir eşleşsin. Kaynak JPEG için piksel ölçüsü de aynı olsun. Referans modu ayrı denensin, kaynak kapalıyken açık uyarı versin.
4. Aynı baytlı dosyayı iki projeye bağla. Tek doğrulanmış arşiv nesnesi ve ayrı proje bağları çıkmalı. İlk koleksiyondan bağlantı kaldırıldığında ikinci projeden ve arşivden açılabilsin. Aynı isimli farklı RAW/JPEG kopyalarını yanlış eşleştirmediğini kontrol et.
5. Arşiv kopyasının ortasında işlemi kes ve yeniden aç. Yarım nesne tamamlandı diye görünmesin. Tekrar deneme doğru dosyayı oluşturmalı. Yeni disk yoluna taşınmış arşivde tekrar bağlama ve önceki kimliğin korunması doğrulansın.
6. Katalog yedeğini ve tam arşiv yedeğini ayrı üret. Yedekteki içeriği ve boyutu doğrula. Tam arşivi başka bir boş dizine geri yükle, görevler ve seçkilerle birlikte iki örnek orijinali aç. Yanlış hash içeren dosyada eski iyi arşiv zarar görmesin.
7. Arşivden seçili bir kareyi yeni projeye ekle, yeni kadrajı onayla ve yeni ZIP oluştur. İlk projenin kadrajı ve önceki paketi korunur. Yeni çıktının ölçüsünü ve içerik bağını kontrol et.
8. Kullanıcı programı kapatıp ertesi gün açtığında görev, son proje, proje şablonu, arşiv diski durumu ve son teslim kaydını geri alır. Bilgisayar yeniden başlatma deneyi yapılamıyorsa normal süreç yeniden başlatmasını ayrı raporla.
9. Üretim derlemesini temiz bir konumda çalıştır. İlk açılışta örnek proje ve ZIP’e giden yol çalışır. Ağ olmadan veya paketler kurulduktan sonra çevrimdışı kullanım yolunu doğrula. Yerel Adobe haricindeki temel görev, arşiv, kadraj ve dışa aktarımda ağ gereksinimini kontrol et.
10. Kod incelemesinde özel verinin Git’e girme yollarına bak. `git status` ve yapılandırmayı kontrol et. Aynı görev oturumundaki türetilmiş dosyalar, örnekler ve kaynak kodu dışında hiçbir yerel kullanıcı verisi teslim dalına taşınmasın.

**Sabaha hazır alt sınır.** Temiz açılan uygulama, bir gerçek 4:5 JPG ve okunabilir örnek ZIP, temel görev listesi, doğrulanmış orijinal arşiv kopyası ve geri alma, kayıtlı proje geri açma. Bunun üzerine XMP köprüsü, 9:16, PDF, seri ayıklama ve video işaretleri tamamlanır. Tüm işlevlerin tamamlandığı iddiası yalnız ilgili testler geçerse yazılır. Adobe eklentisinin kurulacağı kullanıcı makinesine erişim yoksa gerçek renk doğrulamasının ayrıntılı ilk testi teslim dosyasında yer alır.

## 18. Uygulama sırası ve sabah teslimi

1. **İlk çalışan akış.** Dosya içe alma, seçim, elle düzenlenen 4:5 kadraj, gerçek 1080×1350 JPG, doğrulama ve ZIP. Bir örnekle uçtan uca dene ve ilk çalışan commit’i kaydet.
2. **Her gün kullanılacak çekirdek.** Bugün, İş Listesi, proje geçmişi, doğrulanmış arşiv kopyası ve orijinali geri alma. Uygulamayı kapatıp yeniden aç. Fotoğraf ile görev ve arşiv kaydının aynı örnek projede birbirini bulduğunu doğrula.
3. **Otomasyon ve sosyal medya.** Oyuncu kadrajı, zor kare kuyruğu, Adobe köprüsü, renk önizleme, seri çekim, toplu adlandırma, 9:16 Story ve kapak, carousel, seçki PDF’i ve ZIP. Yerel Adobe erişimi yoksa sabah ilk kontrolü belgele ve bağımsız yolların hepsini çalışır bırak.
4. **Kurgu ve tekrar kullanım.** Video işaretleri ve zaman kodlu kurgu çıktısı, arşiv arama ve koleksiyonlar, yedek ve geri yükleme, eski paketten yeni sürüm, revizyon, iş şablonları ve yerel başlatma.
5. **Kalite turu.** Maç günü, konser ve röportaj demolarını baştan sona kullan. En fazla tekrar ettiren üç kullanıcı adımını sadeleştir. Eksik ara dosya, kopan disk, yarım kalan iş ve başarısız yeniden denemede kurtarmayı doğrula. En az 200 dosyada performansı ölç. Testleri yeniden koş ve çalışan son sürümü yetkili çalışma dalına kaydet.
6. **Kalan çalışma hakkı.** Ek eforu 500 dosya denemesine, arşiv yedek/geri yüklemeye, örnek projelerin hata düzeltmesine, ilk kullanım süresine ve masaüstü etkileşimlerini test etmeye harca. Talep edilen kapsam ölçüldüyse sonuç paketlerini kontrol et. Aynı başarılı testi yalnız kota doldurmak için tekrarlama.

### Teslim edeceğin dosyalar

- **Yetkili çalışma dalı.** Kaynak kodu, bağımlılık kilit dosyası, veri şeması ve geçişleri, sentetik demo verileri, testler ve çalıştırma talimatları. Ana dala birleştirme incelemeden sonra gerçekleşir.
- **Yerel sürüm.** Gerçekten açılan derleme veya doğrulanmış bir komutla çalışan başlatıcı. İlk kurulum ve sonraki açılış adımları ayrı. Windows/macOS paketi varsa hangi ortamda oluşturulduğunu ve açıldığını yaz. Paketleme desteklenmiyorsa doğrulanmış kaynak yolunu ve en kısa kurulum adımlarını hazırla.
- **Örnek teslimler.** Gerçek 1080×1350 ve 1080×1920 çıktılar içeren örnek ZIP, seçki PDF’i ve kurgu referansı. Gerçek Adobe veya demo durumu açık. Orijinal arşiv kopyasının hash eşlemesi raporda.
- **SABAH_BURADAN_BASLA.md.** İlk bölümde en çok üç adım. Dal/PR veya dosya konumu, uygulamanın açılması ve örnek projeden bir ZIP alınması. Sonra gerçek arşiv klasörümü seçme, ilk XMP önizlemesi ve ilk kişisel teslim. Açık kalanları gereken şartla birlikte yaz.
- **TEST_RAPORU.md.** Gerçek çalıştırılan komutlar, sonuçlar, düzeltmeler, ölçüm ortamı, test edilen işletim sistemi ve Adobe doğrulaması. Yapılamayan kontrollerin yanında gereken koşulu yaz.
- **Uygulamadan ekran görüntüleri, araç varsa.** Bugün, seri karşılaştırma, oyuncu kadrajı, arşiv ve ZIP kontrolü. Adobe doğrulaması yalnız o ortamda gerçekten yapıldığında öyle etiketlensin.

Son mesajda çalışan parçaları, yerelde doğrulanması gereken noktayı ve en kısa açma yolunu yaz. Benden o sırada yanıt bekleme. İş tamamlandığında veya zorunlu ortam sınırı yüzünden ilerleyemediğinde, son çalışır durum ve rapor hazır olsun.

## 19. Başvuru belgeleri

- [Instagram fotoğraf çözünürlüğü ve oranları](https://my.workplace.com/help/instagram/1631821640426723)
- [Meta Reels yerleşimi için 9:16 ve kılavuzlar](https://business-auth.facebook.com/business/ads-guide/update/image/instagram-reels/outcome-engagement/instagram)
- [Lightroom Classic preset içe alma](https://helpx.adobe.com/lightroom-classic/desktop/process-and-develop-photos/apply-presets.html)
- [Lightroom Classic dışa aktarma ve eklenti seçenekleri](https://helpx.adobe.com/lightroom-classic/desktop/export-photos/export-presets-settings-plug-ins.html)
- [Camera Raw toplu işleme ve JPEG/TIFF çıktısı](https://helpx.adobe.com/camera-raw/desktop/get-started/overview-and-setup/navigate-open-save-images-camera.html)
- [Adobe Lightroom Classic SDK](https://developer.adobe.com/lightroom-classic/)
- [Adobe Premiere dışa aktarma ve timecode ayarları](https://helpx.adobe.com/premiere/desktop/render-and-export/export-files/overview-of-export-settings.html)

- [Claude Code bulut çalışma ortamı ve GitHub bağlantısı](https://code.claude.com/docs/en/claude-code-on-the-web)
