# Sabah buradan başla

## Üç adım

1. **Dalı al.** Kod `claude/beautiful-dijkstra-2fdzfs` dalında; PR açılmadı, `main`’e dokunulmadı.
   ```bash
   git fetch origin claude/beautiful-dijkstra-2fdzfs && git checkout claude/beautiful-dijkstra-2fdzfs
   ```
2. **Uygulamayı aç.** Node 20+ gerekir.
   - macOS: `Baslat.command` (çift tık; ilk seferde sağ tık → Aç)
   - Windows: `Baslat.bat`
   - Linux: `./baslat.sh`

   İlk açılışta bağımlılıklar bir kez kurulur. Tarayıcıda `http://127.0.0.1:4370/` açılır.
3. **Örnek projeden ZIP al.** Bugün ekranında **Örnek projeyi aç** düğmesine basın (sentetik 6000×4000 kareler, yaklaşık 1 dk).
   - **Seçki**’de kareleri `1` ile seçin, bir seri açıp `C` ile karşılaştırın.
   - Seçilen bir kareyi **Bu kareyi Story’de kullan** / **Bu kareyi kapak olarak kullan** ile işaretleyin.
   - **Kadraj ve renk** sekmesinde 4:5 / 9:16 kadrajları `Enter` ile onaylayın.
   - **Teslim → ZIP oluştur → İndir** ile paketi alın.

   ZIP’te `FEED_4x5/` (1080×1350), `STORY_9x16/` ve `REELS_KAPAK_9x16/` (1080×1920) klasörleri ile seçki PDF’i bulunur. Paket adı `_DEMO` ile biter.

---

## Sonra: kendi işinize geçiş

### Gerçek arşiv klasörü
Bugün → **Gerçek projeye başla** (veya Ayarlar → Arşiv klasörü). Harici diskte boş bir klasör seçin.
- Uygulama bu klasöre yalnız `.cekim-alani-arsiv.json` işaretini ve `nesneler/` klasörünü yazar.
- Projede **Özet → Orijinalleri arşive kopyala** dediğinizde her dosya önce kopyalanır, sonra yeniden okunup SHA-256 ile doğrulanır. Ancak bundan sonra “arşivde” sayılır.
- Kart/disk tarafında hiçbir dosya silinmez, taşınmaz, yeniden adlandırılmaz.
- Disk başka harfle/yolla takılırsa **Arşiv → Disk başka konumda — göster…**.

### İlk XMP önizlemesi (Adobe köprüsü)
1. Lightroom Classic’te kendi renginizi **Develop preset** olarak dışa aktarın: yalnız renk/ton kutuları işaretli, kırpma/perspektif/lens kapalı.
2. Projede **Kadraj ve renk → Renk (XMP) → XMP dosyası yükle**. Kırpma/perspektif içeren preset uyarı verir. **Renk odaklı kopya** bunları ayıklar.
3. **Renk modu: Adobe XMP** → **Adobe işi oluştur**. Uygulama seçili kareleri `…/adobe/<iş>/gonder/` klasörüne `CA-xxxxxxxxxx__AD.JPG` adlarıyla kopyalar. Adımlar aynı klasördeki `NASIL_YAPILIR.txt` dosyasında.
4. Lightroom’da bu klasörü içe alın, preseti uygulayın ve şu ayarlarla `gelen/` klasörüne dışa aktarın: tam boy, sRGB, kırpmasız, **dosya adı değişmeden**.
5. **Gelen klasörünü tara** → önce/sonra görünür → **Bu rengi onayla**.

> Gerçek Adobe ile bu gece **doğrulanmadı** (kapsayıcıda Adobe yok). İlk denemede kontrol edilecekler:
> - (a) Lightroom’un dosya adındaki `CA-…` belirtecini koruduğu,
> - (b) dışa aktarılan dosyanın tam boy ve aynı en/boy oranında geldiği,
> - (c) önce/sonra renginin Lightroom’dakiyle aynı göründüğü.
>
> Sorun çıkarsa tarama raporu dosya dosya nedenini yazar.

### İlk kişisel teslim
**+ Yeni teslim** → şablon (**Maç Günü**, **Alçak Tekme Röportaj** veya **Konser**) → **Özet → Klasör seç ve içe al** ile kart veya klasörü içe alın. Sonra **Seçki → Kadraj ve renk → Teslim**.
- Kadraj önerisi için gerçek bir kişi algılayıcı yoktur (aşağıya bakın). Oyuncuyu **Hedef kişiyi işaretle** ile çizin; topu/eli **+ Koruma kutusu** ile koruyun. Aynı serideki karelere **Yakın karelere uygula** deyin; her kareyi `Enter` ile onaylayın.
- **Teslim** ekranı neyin beklediğini satır satır gösterir. Hepsi hazır değilse **Kısmi teslim** paketi `_KISMI` adıyla ayrı işaretler.
- Sonraki maç: proje **Özet → Aynı ayarlarla yeni teslim**. Bu, adlandırma, hedefler, preset ve görevleri taşır; medya ve onayları taşımaz.

---

## Açık kalanlar ve gereken şart

| Konu | Durum | Gereken |
|---|---|---|
| Gerçek Adobe renk doğrulaması | Klasör köprüsü, belirteç eşleme, çerçeve/boyut denetimi test edildi; Lightroom/Camera Raw ile denenmedi. DEMO “taklit” düğmesi Adobe kanıtı değildir. | Adobe kurulu Mac/PC’de yukarıdaki 5 adım |
| Otomatik kişi algılama | Yok. Öneriler; elle hedef, koruma kutuları veya (yalnız demoda) sentetik kutularla yapılır. Hiçbiri yoksa “Merkez önizlemesi (algılama yok)” yazar ve onay ister. | Yerel çalışan bir model (ör. tarayıcıda ONNX/TF.js) — ağ gerektirmeyen bir paket seçilmeli |
| macOS / Windows başlatıcıları | Yazıldı, **o platformlarda doğrulanmadı**. Linux’ta `baslat.sh` doğrulandı. | Her platformda bir kez çift tıklayıp açılış |
| Gerçek RAW (ARW/CR3/NEF) | Gömülü JPEG önizlemesi okunur; demo `.ARW` gerçek RAW değildir. Tam çözünürlük işleme Adobe köprüsüne bırakılır. | Kendi kameranızdan bir RAW+JPEG çifti ile içe alma denemesi |
| Premiere içe aktarma | Kurgu listesi CSV/Markdown/PDF referanstır; Premiere’e otomatik proje olarak aktarılmaz. | — |
| Tek tıkla paket (.app/.exe) | Yok; Node + başlatıcı ile çalışır. | İstenirse sonraki adımda |

Ayrıntılı test kayıtları: **TEST_RAPORU.md** · Ölçümler: **PERFORMANS.md** · Ekran görüntüleri: `docs/ekran/` · Örnek çıktılar: `ornekler/ornek-cikti/`.
