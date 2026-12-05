#!/usr/bin/env node
// Ekran görüntüleri + örnek çıktılar (seçki PDF’i, kurgu referansı, ZIP içerik raporu).
// Geçici bir kütüphanede sentetik DEMO verisiyle çalışır; gerçek medya kullanılmaz.
// Gerekli: Playwright + Chromium (isteğe bağlı geliştirici aracı; uygulamanın kendisi için gerekmez).
//   node scripts/ekran-goruntuleri.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'ekran');
const SAMPLES = path.join(ROOT, 'ornekler', 'ornek-cikti');

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    console.error('Playwright bulunamadı. Ekran görüntüsü için: npm i -D playwright && npx playwright install chromium');
    process.exit(1);
  }
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(SAMPLES, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-ekran-'));
  const { start } = await import(path.join(ROOT, 'server', 'index.js'));
  const srv = await start({ port: 4600 + Math.floor(Math.random() * 300), libraryDir: path.join(tmp, 'kutuphane'), open: false, quiet: true });
  const base = srv.url;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  pg.on('response', (r) => r.status() === 404 && errors.push('404 ' + r.url().replace(/^https?:\/\/[^/]+/, '')));
  const shot = (name) => pg.screenshot({ path: path.join(SHOTS, name + '.png') });
  const nav = async (h, wait = 2000) => {
    await pg.evaluate((x) => (location.hash = x), h);
    await pg.waitForTimeout(wait);
  };
  const api = (method, url, body) =>
    pg.evaluate(
      async ([m, u, b]) => {
        const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
        return r.headers.get('content-type')?.includes('json') ? r.json() : r.text();
      },
      [method, url, body],
    );

  await pg.goto(base);
  await pg.waitForTimeout(800);
  await shot('00-ilk-acilis');
  console.log('Demo hazırlanıyor…');
  await pg.click('text=Örnek projeyi aç');
  await pg.waitForURL(/secki/, { timeout: 300000 });
  const pid = pg.url().match(/proje\/([^/?]+)/)[1];
  await pg.waitForTimeout(1500);

  // görev ekle
  await nav('#/bugun', 1200);
  await pg.fill('.quickadd input', 'Maçtan 20 kare seç ve Story kapağını hazırla');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(800);

  // seçki: 20 kare
  await nav(`#/proje/${pid}/secki?filtre=undecided`, 2500);
  for (let i = 0; i < 60; i++) {
    if (/Seçili 20/.test(await pg.textContent('.toolbar .counter'))) break;
    await pg.keyboard.press('1');
    await pg.waitForTimeout(140);
    await pg.keyboard.press('ArrowRight');
    await pg.waitForTimeout(60);
  }
  // Story ×3, kapak ×1 (API ile — arayüz düğmeleri e2e’de denendi)
  const data = await api('GET', `/api/projects/${pid}`);
  const picked = data.assets.filter((a) => a.pick === 'picked');
  for (const a of picked.slice(2, 5)) await api('PATCH', `/api/assets/${a.id}`, { storyPick: true });
  await api('PATCH', `/api/assets/${picked[6].id}`, { coverPick: true });

  // seri karşılaştırma
  await nav(`#/proje/${pid}/secki?filtre=all&gorunum=groups&tur=`, 1500);
  await shot('02-seri-gruplari');
  await pg.waitForSelector('.group', { timeout: 15000 });
  const groups = await pg.$$('.group');
  await groups[Math.min(3, groups.length - 1)].click();
  await pg.waitForTimeout(800);
  await pg.keyboard.press('c');
  await pg.waitForTimeout(2500);
  await shot('03-seri-karsilastirma');

  // kadraj: iki oyunculu / kenardaki oyuncu karesi
  const edge = data.assets.find((a) => a.name === 'DSC01008.JPG') || picked[5];
  await nav(`#/proje/${pid}/kadraj?format=feed&kare=${edge.id}`, 2500);
  await shot('04-oyuncu-kadraji-4x5');
  await nav(`#/proje/${pid}/kadraj?format=story`, 2500);
  await shot('05-story-9x16-kilavuz');
  // onaylar
  for (const f of ['feed', 'story', 'cover']) {
    const ck = await api('GET', `/api/projects/${pid}/check`);
    for (const r of ck.rows.filter((x) => (x.format === f || (f === 'feed' && x.format === 'carousel')) && x.state === 'crop')) {
      await api('POST', `/api/assets/${r.assetId}/crop/${f}/approve`, { acceptViolations: true, acceptUpscale: true });
    }
  }
  // renk paneli (DEMO preset + önce/sonra)
  const xmp = fs.readFileSync(path.join(ROOT, 'ornekler', 'xmp', 'DEMO_Mac_Gunu_Sicak.xmp'), 'utf8');
  const preset = await api('POST', '/api/presets', { fileName: 'DEMO_Mac_Gunu_Sicak.xmp', content: xmp });
  await api('POST', `/api/projects/${pid}/preset`, { presetId: preset.id });
  await api('PATCH', `/api/projects/${pid}`, { colorMode: 'crop_only' });
  await nav(`#/proje/${pid}/kadraj?panel=renk`, 4000);
  await shot('06-renk-xmp-once-sonra');

  // teslim: ZIP
  await nav(`#/proje/${pid}/teslim`, 3000);
  await pg.click('button:has-text("ZIP oluştur")');
  await pg.waitForSelector('.alert.ok', { timeout: 300000 });
  await pg.waitForTimeout(1500);
  await shot('07-zip-kontrolu');

  // arşiv: demo kaynak klasörünü doğrulanmış kopya olarak ekle
  const arch = path.join(tmp, 'ArsivDiski');
  fs.mkdirSync(arch);
  await api('POST', '/api/archive/root', { path: arch });
  const job = await api('POST', '/api/archive/add', { paths: [path.join(tmp, 'kutuphane', 'demo-kaynak', 'mac-gunu')], mode: 'copy', event: 'DEMO maç', tags: ['demo', 'basketbol'] });
  for (let i = 0; i < 600; i++) {
    const j = await api('GET', `/api/jobs/${job.id}`);
    if (j.status !== 'running' && j.status !== 'queued') break;
    await pg.waitForTimeout(500);
  }
  // hash eşlemesi: kaynak → arşiv nesnesi → dışa çıkarılan kopya
  {
    const crypto = require('node:crypto');
    const shaOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    const all = await api('GET', '/api/archive/search?limit=1000');
    const srcDir = path.join(tmp, 'kutuphane', 'demo-kaynak', 'mac-gunu');
    const outDir = path.join(tmp, 'disari');
    const rows = [];
    for (const o of all.items.filter((x) => /\.JPG$/i.test(x.origName)).slice(0, 6)) {
      const ex = await api('POST', `/api/archive/${o.id}/export`, { dir: outDir });
      const s = shaOf(path.join(srcDir, o.origName));
      const e = shaOf(ex.file);
      rows.push(`| ${o.origName} | ${o.meta?.width ? `${o.meta.width}×${o.meta.height}` : "okunamadı (bozuk/kesik dosya)"} | \`${s.slice(0, 16)}…\` | \`${o.sha256.slice(0, 16)}…\` | \`${e.slice(0, 16)}…\` | ${s === o.sha256 && s === e ? 'eşit' : 'FARKLI'} |`);
    }
    fs.writeFileSync(
      path.join(SAMPLES, 'DEMO_arsiv_hash_eslemesi.md'),
      ['# Orijinal arşiv — SHA-256 eşlemesi (DEMO)', '', 'Sentetik demo kartından arşive “doğrulanmış kopya” ile alınan ve tekrar dışa çıkarılan dosyalar. Üç özet aynıysa dosya bayt-birebir korunmuştur.', '', '| Dosya | Çözünürlük | Kaynak | Arşiv kaydı | Dışa çıkarılan | Sonuç |', '|---|---|---|---|---|---|', ...rows, ''].join('\n'),
    );
  }
  const list = await api('GET', '/api/archive/search?q=DSC01003');
  await nav(`#/arsiv?bolum=ara&oge=${list.items[0]?.id || ''}`, 2500);
  await shot('08-arsiv');

  // iş listesi ve telefon genişliği
  await nav('#/isler', 1500);
  await shot('09-is-listesi');
  await nav('#/bugun', 1500);
  await shot('01-bugun');
  await pg.setViewportSize({ width: 390, height: 844 });
  await nav('#/bugun', 1500);
  await shot('10-telefon-bugun');
  await nav(`#/proje/${pid}/teslim`, 2500);
  await shot('11-telefon-teslim');
  await pg.setViewportSize({ width: 1280, height: 860 });

  // örnek çıktılar: PDF, kurgu referansı (demo videolarına işaret ekleyerek), ZIP içerik raporu
  const all = await api('GET', '/api/projects');
  const ropId = all.find((p) => /Alçak Tekme/.test(p.name))?.id;
  if (ropId) {
    const rop = await api('GET', `/api/projects/${ropId}`);
    const vids = rop.assets.filter((a) => a.kind === 'video');
    const cats = ['Açılış', 'Alıntı', 'Oyun anı', 'Kapanış'];
    for (const [i, v] of vids.entries()) {
      const d = v.meta.durationUs || 4e6;
      await api('POST', `/api/assets/${v.id}/markers`, { inUs: Math.round(d * 0.1), outUs: Math.round(d * 0.5), category: cats[i % cats.length], label: `Örnek ${i + 1}`, quote: i === 1 ? 'Bu maç bizim için çok önemliydi.' : '' });
    }
    for (const [ext, name] of [['csv', 'DEMO_kurgu_referansi.csv'], ['md', 'DEMO_kurgu_referansi.md']]) {
      const txt = await api('GET', `/api/projects/${ropId}/edl.${ext}`);
      fs.writeFileSync(path.join(SAMPLES, name), txt.replace(new RegExp(tmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '<KUTUPHANE>'));
    }
    await nav(`#/proje/${ropId}/kurgu`, 2500);
    await shot('12-kurgu-isaretleri');
  }
  const pdf = await pg.evaluate(async (u) => {
    const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ perPage: 12 }) });
    return Array.from(new Uint8Array(await r.arrayBuffer()));
  }, `/api/projects/${pid}/contact-sheet`);
  fs.writeFileSync(path.join(SAMPLES, 'DEMO_secki.pdf'), Buffer.from(pdf));
  const proj = await api('GET', `/api/projects/${pid}`);
  const d = proj.deliveries[0];
  const report = [
    `# Örnek teslim ZIP’i (DEMO) — içerik ve doğrulama`,
    '',
    `ZIP dosyası depoya konmaz (teslim ZIP’leri Git dışında kalır). Uygulamada “Örnek projeyi aç → Teslim → ZIP oluştur” ile aynısı üretilir.`,
    '',
    `- Ad: \`${d.zipName}\``,
    `- Dosya sayısı: ${d.counts.members}`,
    `- Doğrulama: ${d.verifyOk ? 'geçti (her JPEG yeniden açıldı: ölçü, sRGB, EXIF yönü 1, GPS yok)' : 'BAŞARISIZ'}`,
    `- Mesaj: ${d.message}`,
    '',
    '## İçerik',
    '',
    ...d.members.map((m) => `- \`${m.name}\``),
    '',
  ];
  fs.writeFileSync(path.join(SAMPLES, 'DEMO_teslim_zip_icerigi.md'), report.join('\n'));
  console.log('Hatalar:', errors.length ? errors : 'yok');
  await browser.close();
  srv.server.close();
  srv.ctl.app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('Ekran görüntüleri:', SHOTS);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
