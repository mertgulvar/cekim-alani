# Performans ölçümü

Tarih: 2026-12-05T00:36:55.821Z  
Donanım: Linux 6.18.44-fc-v1252 · x64 · Intel(R) Xeon(R) Processor @ 2.10GHz · 4 çekirdek · 17 GB · Node v22.23.5

Sentetik 6000×4000 JPEG (6 karelik seriler, EXIF zamanı). Süreler milisaniye.

| Dosya | Toplam boyut | İlk küçük resim | İçe alma (SHA-256 + EXIF + önizleme + analiz) | Dosya başı | Seri grup | Gruplama | 20 seçim | Teslim denetimi | 20 karelik ZIP (üret + doğrula) |
|---|---|---|---|---|---|---|---|---|---|
| 50 | 308 MB | 167 | 2126 | 43 | 9 | 0 | 0 | 8 | 5570 (20 dosya) |
| 200 | 1233 MB | 143 | 7762 | 39 | 34 | 2 | 0 | 2 | 5394 (20 dosya) |
| 500 | 3083 MB | 163 | 18969 | 38 | 84 | 4 | 0 | 11 | 5343 (20 dosya) |

Not: Bu ölçüm bulut kapsayıcısında yapıldı; masaüstü SSD ve daha çok çekirdekle süreler farklı olur. Disk/kart okuma hızı dahildir (tmpfs/yerel disk).
