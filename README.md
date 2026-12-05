# ÇEKİM ALANI

Spor, MMA ve konser fotoğrafçısı için **yerel** iş masası. Uygulama kendi bilgisayarınızda çalışır; fotoğraflarınız ve verileriniz hiçbir hizmete gönderilmez.

Kapsadığı işler:

- **Seçki.** Seri ayıklama ve 1:1 karşılaştırma.
- **Kadraj.** 4:5 feed/carousel ve 9:16 Story/Reels kapağı için kadraj, koruma alanları ve düz kenar seçeneği.
- **Renk.** Adobe XMP renk köprüsü.
- **Teslim.** Toplu adlandırma, doğrulanmış JPG’lerle ZIP teslim, seçki PDF’i ve video işaretleri/kurgu referansı.
- **Planlama.** Bugün ekranı ve iş listesi.
- **Arşiv.** SHA-256 ile doğrulanmış orijinal arşiv, koleksiyonlar, yedek ve geri yükleme.

> Sabah ilk kez açıyorsanız: **[SABAH_BURADAN_BASLA.md](SABAH_BURADAN_BASLA.md)**. Test sonuçları **[TEST_RAPORU.md](TEST_RAPORU.md)**, ölçümler **[PERFORMANS.md](PERFORMANS.md)** dosyasında.

## Kurulum ve açılış

Gereken: **Node.js 20+**. Video işlemleri için isteğe bağlı olarak **ffmpeg/ffprobe** gerekir; yoksa video süre ve kare işlemleri kapalı kalır.

| Sistem | İlk kurulum + açılış | Sonraki açılışlar |
|---|---|---|
| Linux | `./baslat.sh` | `./baslat.sh` |
| macOS | `Baslat.command` (çift tık; ilk seferde sağ tık → Aç) | aynı |
| Windows | `Baslat.bat` (çift tık) | aynı |
| Herhangi | `npm ci` sonra `npm start` | `npm start` |

İlk çalıştırmada başlatıcı bağımlılıkları bir kez kurar (internet gerekir), sonra tarayıcıda `http://127.0.0.1:4370/` adresini açar. Pencere (terminal) açık kaldığı sürece uygulama çalışır.

Seçenekler: `--port 4371`, `--kutuphane <klasör>`, `--acma` (tarayıcıyı açma). Kütüphane varsayılan olarak `~/CekimAlani-Veri` klasöründedir. `CEKIM_ALANI_VERI` ortam değişkeniyle de değiştirilebilir.

> Başlatıcılar yalnız **Linux’ta** çalıştırılıp doğrulandı. `Baslat.command` (macOS) ve `Baslat.bat` (Windows) **o platformlarda doğrulanmadı**. Ayrıntı: TEST_RAPORU.md.

## Komutlar

```bash
npm test             # tüm testler (geçici klasörlerde; kullanıcı verisine dokunmaz)
```

```bash
npm run perf         # 50/200/500 dosyada ölçüm → PERFORMANS.md
```

```bash
npm run screens      # ekran görüntüleri + örnek PDF/kurgu (Playwright gerekir)
```

```bash
npm run demo         # sentetik DEMO projelerini kütüphaneye üret
```

## Mimari

- `server/` — Node HTTP sunucusu (yalnız 127.0.0.1). Korumalar: Host denetimi, HttpOnly oturum çerezi, Origin denetimi, `script-src 'self'` CSP.
  - Görüntü işleme `sharp`/libvips ile yapılır: EXIF yönü, sRGB, oranlı kırpma, ölçekleme.
  - EXIF `exifr` ile okunur, ZIP `yazl`/`yauzl` ile yazılıp okunur, PDF `pdfkit` ile üretilir, video `ffprobe`/`ffmpeg` ile işlenir.
- `public/` — derleme gerektirmeyen arayüz (Preact + htm, ES modülleri).
- Katalog bir JSON dosyasıdır: atomik yazma, önceki kopya, sürümlü şema ve geçişler. Konumu `<kütüphane>/katalog/catalog.json`.
- Arşiv nesneleri `<arşiv>/nesneler/ab/<sha256>.<uzantı>` yolunda tutulur. Kök klasörde `.cekim-alani-arsiv.json` işaret dosyası bulunur.

## Lisanslar ve kaynaklar

- **Yazı tipi:** DejaVu Sans ve Sans Bold (`assets/fonts/`), Bitstream Vera türevi; DejaVu değişiklikleri kamu malıdır. Lisans: `assets/fonts/DejaVu-LICENSE.txt`, kaynak: https://dejavu-fonts.github.io/. PDF’e gömülür; Türkçe karakterleri kapsar.
- **Demo verisi:** Tamamı bu depodaki kodla (`server/demo.js`) **sentetik** olarak üretilir. Gerçek kişi, takım, logo veya fotoğraf içermez. Oyuncular SVG şekilleridir. Demo videoları ffmpeg test desenleridir (`testsrc2`/`sine`). Demo XMP’leri (`ornekler/xmp/DEMO_*.xmp`) elle yazılmış örneklerdir; Adobe çıktısı değildir.
- **Bağımlılıklar:**
  - MIT: preact 11.2.0, exifr 7.1.3, pdfkit 0.21.0, yazl 3.3.1, yauzl 3.4.0.
  - Apache-2.0: htm 3.1.1, sharp 0.35.6.
  - sharp, libvips’i (LGPL-3.0) önceden derlenmiş ikili olarak içerir.
- **Platform ölçüleri:**
  - 1080×1350 ve 1080×1920 çıktı ölçüleri, 9:16 Reels ve profil ızgarası kılavuzları Meta’nın yayımlanmış rehberlerine dayanır (şartname §19).
  - Kılavuz konumları **tahminidir** ve uygulamada öyle etiketlenir.
