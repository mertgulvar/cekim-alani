import { html, useState, useEffect, get, post, patch, del, toast, errorToast, cls, store, pickFolder, openDialog, closeDialog, fmtBytes, fmtDateTime } from '../lib.js';
import { refreshBoot, showShortcuts } from '../app.js';
import { Storage } from './archive.js';

const ZONES = ['Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Asia/Dubai', 'UTC'];

export function SettingsView() {
  const [s, setS] = useState(store.boot?.settings || null);
  const [arch, setArch] = useState(null);
  const [presets, setPresets] = useState([]);
  const boot = store.boot || {};
  const load = async () => {
    try {
      await refreshBoot();
      setS(store.boot.settings);
      setArch(await get('/api/archive/status'));
      setPresets(await get('/api/presets'));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, []);
  if (!s) return html`<div class="page"><p class="muted">Yükleniyor…</p></div>`;
  const set = async (body) => {
    try {
      setS(await patch('/api/settings', body));
      await refreshBoot();
      toast('Kaydedildi', 'ok', 1200);
    } catch (e) {
      errorToast(e);
    }
  };
  const pf = boot.platform || {};
  const osName = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[pf.os] || pf.os;
  return html`<div class="page">
    <h1>Ayarlar</h1>
    <div class="grid g2">
      <section class="card col gap">
        <h2>Kütüphane ve klasörler</h2>
        <label class="field"><span>Kütüphane (katalog, önbellek, çıktılar)</span><input class="mono" readonly value=${boot.libraryDir} /></label>
        <p class="muted small">Başka bir kütüphane açmak veya yedekten geri yüklemek için: <a href="#/arsiv?bolum=yedek">Arşiv → Yedek</a>. Katalog en son ${boot.savedAt ? fmtDateTime(boot.savedAt) : '—'} kaydedildi${boot.loadedFrom === 'onceki' ? ' (son açılışta önceki kopyadan kurtarıldı)' : ''}.</p>
        <label class="field"><span>Arşiv klasörü</span>
          <div class="row gap"><input class="mono grow" readonly value=${arch?.configured ? arch.path : 'Seçilmedi'} />
          <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Arşiv klasörü' }); if (r) { try { await post('/api/archive/root', { path: r.path }); load(); } catch (e) { errorToast(e); } } }}>${arch?.configured ? 'Değiştir…' : 'Seç…'}</button></div></label>
        ${arch?.configured && html`<p class="muted small"><span class=${cls('statusdot', arch.connected ? 'ok' : 'bad')}></span> ${arch.text} · ${arch.complete} doğrulanmış kopya. Var olan arşivi başka bir kök klasörle değiştirmek, eski kayıtların kimliğini korur; disk yer değiştirdiyse “Arşiv → yeniden bağla” kullanın.</p>`}
        <label class="field"><span>Teslim ZIP’leri için çıktı dizini</span>
          <div class="row gap"><input class="mono grow" readonly value=${s.outputDir || 'Kütüphane içinde (teslimler/)'} />
          <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Teslim ZIP’lerinin yazılacağı klasör' }); if (r) set({ outputDir: r.path }); }}>Seç…</button>
          ${s.outputDir && html`<button class="btn ghost small" onClick=${() => set({ outputDir: null })}>Varsayılan</button>`}</div></label>
        <label class="field"><span>Saat dilimi (görev tarihleri, dosya adındaki tarih)</span>
          <select value=${s.timezone} onChange=${(e) => set({ timezone: e.target.value })}>${[...new Set([s.timezone, ...ZONES])].map((z) => html`<option>${z}</option>`)}</select></label>
      </section>

      <section class="card col gap">
        <h2>Çıktı</h2>
        <label class="row gap"><input type="checkbox" checked=${s.keepCopyright} onChange=${(e) => set({ keepCopyright: e.target.checked })} /> Çıktı JPEG’lerine telif metni (EXIF Copyright) yaz</label>
        <label class="field"><span>Telif metni (görüntüye yazılmaz, yalnız meta veri)</span><input value=${s.copyrightText || ''} onBlur=${(e) => e.target.value !== s.copyrightText && set({ copyrightText: e.target.value })} placeholder="© Ad Soyad" /></label>
        <p class="muted small">Çıktılarda GPS ve diğer konum bilgileri her zaman silinir. Görüntüye logo, metin veya kılavuz basılmaz.</p>
        <h2 style="margin-top:8px">Kişi algılama</h2>
        <p class="muted small">Bu sürümde gerçek bir kişi algılayıcı yoktur. Kadraj önerileri; elle çizdiğiniz hedef kutusu, koruma kutuları veya (yalnız DEMO’da) sentetik konu kutularıyla yapılır. Hiçbiri yoksa “Merkez önizlemesi (algılama yok)” olarak etiketlenir ve onay ister. Hiçbir görüntü dışarı gönderilmez.</p>
        <h2 style="margin-top:8px">Örnek projeler</h2>
        <label class="row gap"><input type="checkbox" checked=${s.demoHidden} onChange=${(e) => set({ demoHidden: e.target.checked })} /> DEMO projelerini listelerde gizle</label>
      </section>

      <section class="card col gap">
        <h2>XMP preset kütüphanesi</h2>
        ${presets.length ? html`<table class="t"><tbody>${presets.map((x) => html`<tr><td>${x.name} ${x.isDemo && html`<span class="badge demo">DEMO</span>`}<div class="muted small mono">${x.fileName} · ${x.shortId}</div></td><td>${x.usable ? (x.warnings.length ? html`<span class="badge warn">uyarı</span>` : html`<span class="badge ok">renk odaklı</span>`) : html`<span class="badge bad">kullanılamaz</span>`}</td>
          <td><button class="btn ghost small" onClick=${async () => { try { await del(`/api/presets/${x.id}`); load(); } catch (e) { errorToast(e); } }}>Sil</button></td></tr>`)}</tbody></table>` : html`<p class="muted small">Preset yok.</p>`}
        <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'XMP dosyası', files: true, note: 'Bir .xmp dosyasına tıklayın.' }); if (r?.file) { try { await post('/api/presets', { path: r.path }); load(); } catch (e) { errorToast(e); } } }}>XMP ekle…</button>
        <p class="muted small">Projeye preset seçmek: proje → Kadraj ve renk → Renk (XMP).</p>
      </section>

      <section class="card col gap">
        <h2>Platform ve Adobe durumu</h2>
        <dl class="kv">
          <dt>Sürüm</dt><dd>ÇEKİM ALANI ${boot.version}</dd>
          <dt>Sistem</dt><dd>${osName} ${pf.arch} · Node ${pf.node}</dd>
          <dt>Video araçları</dt><dd>${boot.ffmpeg ? 'ffmpeg/ffprobe bulundu' : html`<span class="prio-high">ffmpeg bulunamadı — video süresi, kare ve dikey dışa aktarım kapalı</span>`}</dd>
          <dt>Adobe köprüsü</dt><dd>Klasör tabanlı: uygulama Lightroom/Camera Raw’u çalıştırmaz; dosyaları sizin işlemeniz için hazırlar ve geri gelenleri eşler. Gerçek Adobe ile <b>bu kurulumda doğrulanmadı</b>; DEMO düğmesiyle üretilen ara dosyalar Adobe kanıtı değildir.</dd>
          <dt>Ağ</dt><dd>Yalnız bu bilgisayarda (127.0.0.1). Veriler ve fotoğraflar hiçbir hizmete gönderilmez.</dd>
        </dl>
        <button class="btn small" onClick=${showShortcuts}>Klavye kısayolları (?)</button>
      </section>
    </div>
    <h2 style="margin-top:18px">Depolama</h2>
    <${Storage} />
  </div>`;
}

/** İlk kurulum: arşiv klasörü, çıktı dizini, XMP kütüphanesi. Her adım atlanabilir. */
export async function firstSetupDialog() {
  const st = { archive: null, output: null, xmp: [] };
  const Body = () => {
    const [, force] = useState(0);
    const re = () => force((x) => x + 1);
    return html`<div class="dialog-body">
      <h2>Gerçek projeye başla</h2>
      <p class="muted">Üç ayar; hepsi sonradan Ayarlar’dan değiştirilebilir. Seçtiğiniz klasörlerdeki dosyalar silinmez veya yeniden adlandırılmaz.</p>
      <ol class="col gap" style="padding-left:18px">
        <li><b>Arşiv klasörü</b> — orijinallerin doğrulanmış kopyası (harici disk önerilir).
          <div class="row gap" style="margin-top:4px"><button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Arşiv klasörü' }); if (r) { try { await post('/api/archive/root', { path: r.path }); st.archive = r.path; re(); } catch (e) { errorToast(e); } } }}>Seç…</button>${st.archive && html`<span class="mono small">✓ ${st.archive}</span>`}</div></li>
        <li><b>Çıktı dizini</b> — teslim ZIP’leri (boş bırakılırsa kütüphane içinde).
          <div class="row gap" style="margin-top:4px"><button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Çıktı dizini' }); if (r) { await patch('/api/settings', { outputDir: r.path }); st.output = r.path; re(); } }}>Seç…</button>${st.output && html`<span class="mono small">✓ ${st.output}</span>`}</div></li>
        <li><b>XMP kütüphanesi</b> — Lightroom’dan dışa aktardığınız renk presetleri.
          <div class="row gap" style="margin-top:4px"><button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'XMP dosyası', files: true, note: 'Bir .xmp dosyasına tıklayın.' }); if (r?.file) { try { const x = await post('/api/presets', { path: r.path }); st.xmp.push(x.name); re(); } catch (e) { errorToast(e); } } }}>XMP ekle…</button>${st.xmp.map((n) => html`<span class="small">✓ ${n}</span>`)}</div></li>
      </ol>
      <div class="row end gap" style="margin-top:12px"><button class="btn primary" onClick=${() => closeDialog(true)}>Bitti</button></div>
    </div>`;
  };
  await openDialog(() => html`<${Body} />`);
  await patch('/api/settings', { onboardingDone: true });
  await refreshBoot();
}
