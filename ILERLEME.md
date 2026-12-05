# İlerleme (gece oturumu)

Dal: `claude/beautiful-dijkstra-2fdzfs` (PR açılmadı).

## İş listesi

1. [x] Ortam, mimari (Node + sharp, Preact/htm derlemesiz arayüz, JSON katalog), kadraj geometrisi, gerçek JPG doğrulaması
2. [x] Çekirdek: kütüphane dizini, sürümlü katalog + geçişler, iş kuyruğu, yerel HTTP (127.0.0.1, Host/çerez/Origin/CSP)
3. [x] İçe alma: klasör/yükleme, EXIF yönü, SHA-256, birebir kopya, RAW+JPEG çifti, yanlış uzantı, bozuk dosya, iptal
4. [x] Seçki: ızgara/büyük/karşılaştırma (eşzamanlı yakınlaşma), seriler (ayır/birleştir/eşik), klavye, geri al/yinele, toplu işlem
5. [x] Kadraj: öneri + gerekçe, koruma kutuları, hedef kutusu, karar bekliyor, düz kenar, 4:5/9:16, kılavuzlar (tahmini), yakın karelere uygula, toplu onay
6. [x] Teslim: satır satır denetim, adlandırma önizlemesi, gerçek JPG, ZIP + yeniden doğrulama, kısmi teslim, geçmiş, yeni sürüm, mesaj, revizyon
7. [x] Bugün + İş Listesi (tekrar, kontrol listesi, sıralama, takvim, .ics) + proje merkezi + şablonlar + global arama
8. [x] Orijinal arşiv: .part + SHA-256, referans modu, dışa çıkarma, koleksiyon, yeniden bağlama, doğrulama, yedek/geri yükleme
9. [x] XMP ayrıştırma + Adobe klasör köprüsü + Demo renk + önce/sonra + renk onayı (gerçek Adobe ile doğrulanmadı)
10. [x] Seçki PDF’i, carousel masası + telefon önizlemesi, Story/kapak
11. [x] Video: ffprobe, proxy, işaretler, drop-frame zaman kodu, CSV/MD/PDF, dikey dışa aktarım, kareyi kapak adayı yapma
12. [x] Demo, başlatıcılar (Linux doğrulandı), performans 50/200/500, ekran görüntüleri, belgeler

## Son geçen komut

`npm test` → 32/32 geçti (Linux, Node 22.23.5). `npm run perf` (50/200/500) ve `npm run screens` geçti, konsol hatası yok. Ayrıntı: TEST_RAPORU.md, PERFORMANS.md.

## Kalan testler / sıradaki iş

- Gerçek Adobe Lightroom Classic / Camera Raw ile köprü denemesi (kullanıcı makinesi gerekli).
- macOS ve Windows’ta başlatıcıyı bir kez açma (o platformlarda doğrulanmadı).
- Yerel kişi algılama (ağsız model) — şu an elle hedef/koruma kutusu.
- Gerçek kamera RAW dosyasıyla içe alma denemesi.
