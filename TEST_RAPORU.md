# Test raporu (gece oturumu)

- **Tarih:** 5 Aralık 2026
- **Dal:** `claude/beautiful-dijkstra-2fdzfs`
- **Ortam:** Linux 6.18 (bulut kapsayıcı), x64, 4 çekirdek, Node v22.23.5, npm 10.9.9, ffmpeg 6.1.1, Chromium (Playwright)

Bütün testler `os.tmpdir()` altında geçici kütüphane ve klasörlerle koşar. Kullanıcı arşivine veya `~/CekimAlani-Veri`’ye dokunulmaz.

## Platform ve Adobe durumu

| Konu | Durum |
|---|---|
| Linux — `./baslat.sh`, `npm start`, `npm test` | Doğrulandı |
| macOS — `Baslat.command` | **O platformda doğrulanmadı** |
| Windows — `Baslat.bat` | **O platformda doğrulanmadı** |
| Gerçek Adobe Lightroom Classic / Camera Raw | **Doğrulanmadı.** Kapsayıcıda Adobe yok. Klasör köprüsünün dosya tarafı (iş klasörü, belirteç eşleme, çerçeve/ölçü denetimi, eskiyen onay) testlerle doğrulandı. |
| DEMO renk / “Adobe dönüşünü taklit et” | Yalnız akışı göstermek içindir. `DEMO` olarak etiketlenir ve Adobe kanıtı **sayılmaz**. |
| Gerçek kamera RAW | Denenmedi. Demo `.ARW` gerçek RAW değildir. |
| Kişi algılama | Yok. Öneri yöntemi her yerde açıkça yazar: “Demo: sentetik konu kutusu”, elle hedef ya da “Merkez önizlemesi (algılama yok)”. |

## Komutlar ve sonuçlar

| Komut | Sonuç |
|---|---|
| `npm test` (`node --test --test-concurrency=1 "test/*.test.js"`) | **32/32 geçti**, ~58 sn |
| `npm run perf` (`scripts/perf.js 50,200,500`) | Geçti → `PERFORMANS.md` |
| `npm run screens` (`scripts/ekran-goruntuleri.cjs`) | Geçti, tarayıcı konsolunda hata yok, 404 yok → `docs/ekran/`, `ornekler/ornek-cikti/` |
| `./baslat.sh` (Linux) | Sunucu `127.0.0.1:4370`’te açıldı, `/` 200 döndü |

### Test dosyaları

- **`test/crop.test.js` (16):**
  - Kırpma oranı tam ve görüntü içinde.
  - Koruma kutusu dışa yuvarlanır.
  - Baş ve top sığmazsa “karar bekliyor” olur.
  - Merkez önizlemesi algılama gibi sunulmaz.
  - Hareket yönünde boşluk bırakılır.
  - EXIF yönü 1–8’de önizleme ile tam boy aynıdır.
  - Dikey, yatay ve çok geniş kaynaktan 4:5 ve 9:16 tam ölçü çıkar.
  - Düz kenar modu kareyi orantılı korur.
  - P3 kaynak sRGB’ye çevrilir, GPS taşınmaz.
- **`test/e2e-akis.test.js` (1):** Maç günü akışı. 20 feed, 3 Story ve 1 kapak gerçek JPG olarak üretilir, ZIP yeniden açılıp her dosya doğrulanır.
- **`test/arsiv-ve-cekirdek.test.js` (12):** Arşiv, yarıda kalan kopya, yedek/geri yükleme, görev tekrarı ve .ics, XMP, Adobe köprüsü, adlandırma, Türkçe arama, drop-frame zaman kodu ve VFR, katalog geçişi, HTTP güvenliği, “ertesi gün” senaryosu.
- **`test/kurtarma.test.js` (3):** Taşınan kaynak klasör ve yeniden bağlama, farklı içerikle yeniden bağlamanın reddi, bozuk katalogun önceki kopyadan açılması, yarıda kalan işin “kesildi” görünmesi.

## Kabul akışı (kullanıcı gözüyle, Playwright ile arayüzden)

Akış: Örnek projeyi aç → Bugün’e görev ekle → Seçki’de klavyeyle 20 kare (`1`, `→`, `Ctrl+Z` ile geri al/yinele) → 3 Story ve 1 kapak → seri grubunu aç → `C` ile karşılaştır → 4:5 ve 9:16 kadraj → Renk (XMP) paneli → Teslim → ZIP oluştur.

- Özet satırı: “20 feed hazır, 3 Story hazır, 1 kapak hazır”.
- ZIP `FB_MAC_DEMO_v01_20261205_DEMO.zip`, 25 dosya:
  - `FEED_4x5/` 20 × 1080×1350
  - `STORY_9x16/` 3 × 1080×1920
  - `REELS_KAPAK_9x16/` 1 × 1080×1920
  - Seçki PDF’i
- Her JPEG yeniden açıldı: ölçü, sRGB, EXIF yönü 1, GPS yok.
- Ayrıntı: `ornekler/ornek-cikti/DEMO_teslim_zip_icerigi.md`.
- Tarayıcı konsolunda hata yok.

## Orijinal arşiv — hash eşlemesi

Tam tablo: `ornekler/ornek-cikti/DEMO_arsiv_hash_eslemesi.md`.

Her satır için kaynak dosyanın, arşiv kaydının ve arşivden dışa çıkarılan kopyanın SHA-256 özeti karşılaştırıldı; üçü de eşit. 6000×4000 orijinal bayt-birebir geri çıktı. Bozuk kart dosyası da bayt-birebir korundu, yalnız önizlemesi üretilemedi.

Testlerde ayrıca doğrulandı:
- Kopya önce `.part` olarak yazılır, yeniden okunup doğrulanır.
- Kesintide yarım kayıt kalır, yeniden deneme tamamlar, geride `.part` dosyası kalmaz.
- Arşiv nesnesi diskte bozulursa durum “bozuk” olur.
- Disk başka yola takılınca yeniden bağlanır; yanlış diskle (farklı `rootId`) bağlama reddedilir.

## İnceleme turları ve bulunan/düzeltilen hatalar

### 1. Kod incelemesi (güvenlik ve doğruluk)

Doğru çalıştığı doğrulananlar:
- Statik dosya yolu normalleştirmesi.
- `execFile` kullanımı (kabuk yok).
- Host, Origin ve çerez denetimi.
- CSP `script-src 'self'`.
- ZIP içindeki kurgu CSV’sinde yerel yolların boşaltılması.

Düzeltilenler:
- Ayarlarda geçersiz saat dilimi artık kaydedilmeden reddediliyor.
- Bozuk URL kodlaması 500 yerine 400 “Geçersiz adres” döndürüyor.
- Katalog geçişi v1, görevler dizi olarak geldiğinde de çökmüyor.
- ZIP, ayarlardaki çıktı klasörüne yazılıyor.

### 2. Kullanıcı akışı turu (Playwright, masaüstü 1280 ve telefon 390 genişliği)

- Masa düzeninde sütunlar yer değiştiriyordu. Açık `grid-column` ile düzeltildi.
- `scrollIntoView` bütün pencereyi kaydırıp üst menüyü gizliyordu. Yalnız kap kaydırılıyor.
- İç içe pencerelerde (klasör seçici) üstteki pencere alttakini kapatıyordu. Pencere yığını eklendi.
- Kadraj masasında onaylanan kare “yalnız bekleyenler” listesinden düşünce akış takılıyordu. Sonraki kareye geçiliyor.
- Seçki, Kadraj ve Renk görünümleri aynı ekrandayken adres değişikliğini (bağlantı, geri tuşu) izlemiyordu. Düzeltildi.
- Profil ızgarası kılavuzunun yönü yanlıştı. Düzeltildi.
- Kadrajdaki “Kaynaktan kesilen kenar: sol” etiketi, yandaki “Kaynakta zaten kesik: sağ” ile çelişkili okunuyordu. İfadeler ayrıldı: “Kırpma dışında kalan: sol” ve “Kişi fotoğrafın kendisinde zaten kesik (sağ kenar)”. Etiket artık konu kutusunun üstüne binmiyor.
- Bugün ekranından eklenen görev tarihsiz kaldığı için Bugün’de görünmüyordu. Artık bugüne tarihleniyor.
- Telefon görünümünde “Son projeye dön” düğmesi ekran dışına taşıyordu. Kısaltılıp tam genişliğe alındı.
- Biten işin kartında “ZIP yeniden açılıp doğrulanıyor…” kalıyordu. Bitince “Tamamlandı” yazıyor.
- Arşivde önizlemesi olmayan dosyalar (`.txt`, `.json`, bozuk JPG) 404 ve boş kutu üretiyordu. Artık uzantı etiketi gösteriliyor.

### 3. Hata ve kurtarma turu

- **Kaynak klasör taşındı:** kareler “Kaynak bulunamadı” olur, paket engellenir; yeniden bağlanınca paket tamamlanır.
- **Aynı adla farklı içerik:** yeniden bağlama reddedilir.
- **Katalog dosyası bozuldu:** önceki kopyadan açılır ve arayüzde bildirilir.
- **Uygulama iş sürerken kapandı:** iş “Yarıda kaldı” görünür.
- **Arşiv kopyası kesildi:** yarım kayıt yeniden denenir.
- **Yedek kurcalandı:** doğrulama reddeder. Dolu klasöre geri yükleme reddedilir.
- **XMP:** `<!ENTITY>` içeren dosya reddedilir. Kırpma veya perspektif içeren preset uyarı verir.

## Performans

Kaynak: `PERFORMANS.md`. Sentetik 6000×4000 JPEG. İçe alma; SHA-256, EXIF, önizleme ve analizi kapsar.

| Dosya | İçe alma | Dosya başı | 20 karelik ZIP (üret ve doğrula) |
|---|---|---|---|
| 50 | 2,1 sn | 43 ms | 5,6 sn |
| 200 | 7,8 sn | 39 ms | 5,4 sn |
| 500 | 19,0 sn | 38 ms | 5,3 sn |

## Yerelde doğrulanması gerekenler

1. Mac ve Windows’ta başlatıcıyı bir kez çift tıklayıp açmak.
2. Lightroom Classic ile köprü: `SABAH_BURADAN_BASLA.md` → “İlk XMP önizlemesi”, 5 adım.
3. Kendi kameranızdan bir RAW+JPEG çifti ile içe alma.
