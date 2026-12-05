# ÇEKİM ALANI — kısa ürün kuralları

Tek kullanıcılı, yerel öncelikli bir web uygulaması (Node 20+, `server/` + derlemesiz Preact arayüzü `public/`). Tam şartname: `CEKIM_ALANI_GECE_GOREVI_V4.md`.

## Değişmez kurallar
- **Yerel kalır.** Sunucu yalnız `127.0.0.1`’e bağlanır. Veri veya fotoğraf hiçbir hizmete gönderilmez. Ücretli hizmet veya hesapla giriş isteyen bağımlılık temel özelliğe şart koşulmaz.
- **Kaynaklara dokunulmaz.** Kart, disk veya klasördeki dosyalar silinmez, yeniden adlandırılmaz, üzerine yazılmaz. Kopya önce `.part` olarak yazılır, sonra yeniden okunup SHA-256 ile doğrulanır.
- **Görüntüye yalnız şunlar yapılır:** XMP renk ayarı (Adobe’de), oranlı kırpma ve yeniden boyutlandırma. Üretken dolgu, esnetme, rötuş ve keskinleştirme yapılmaz. Kılavuz, logo veya metin çıktıya basılmaz. Düz kenar modunda boşluk düz renkle doldurulur.
- **Dürüst durum.** “Hazır” denmesi için dosyanın yeniden açılıp doğrulanması gerekir (ölçü, sRGB, EXIF yönü 1, GPS yok). DEMO çıktısı Adobe kanıtı sayılmaz ve her yerde `DEMO` olarak etiketlenir. Kişi algılama yoksa öneri “Merkez önizlemesi (algılama yok)” diye etiketlenir.
- **Onaylı iş korunur.** Kullanıcının onayladığı kadraj yeniden öneriyle değişmez. Kaynak veya preset değişirse onay düşer ve bu açıkça gösterilir.
- **Git dışında kalır:** kaynak medya, arşiv, katalog, yedekler, teslim ZIP’leri, kullanıcı dosyaları ve kimlik bilgileri. Testler yalnız geçici klasörlerde koşar; kullanıcı arşivinde test koşulmaz.
- **Dil:** Arayüz ve mesajlar Türkçe. Arama `foldTr` ile I/İ/ı/i ve aksan farkını yok sayar.

## Çalışma
- Başlat: `./baslat.sh` (macOS: `Baslat.command`, Windows: `Baslat.bat`) veya `npm start`.
- Test: `npm test`. Performans: `npm run perf`. Ekran görüntüleri: `npm run screens` (Playwright gerekir).
- Kütüphane: `~/CekimAlani-Veri` (`CEKIM_ALANI_VERI` veya `--kutuphane` ile değişir).
- Dal: `claude/beautiful-dijkstra-2fdzfs`. `main`’e birleştirme kullanıcının incelemesinden sonra yapılır.
