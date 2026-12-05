// Arşiv, yedek/geri yükleme, görevler, XMP + Adobe köprüsü, adlandırma, arama, video zamanları,
// katalog geçişi ve yerel HTTP güvenliği. Tüm dosyalar geçici klasörlerde üretilir; kullanıcı arşivine dokunulmaz.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import sharp from 'sharp';
import { App } from '../server/app.js';
import { ensureTemplates } from '../server/templates.js';
import * as A from '../server/archive.js';
import * as B from '../server/backup.js';
import * as T from '../server/tasks.js';
import * as X from '../server/xmp.js';
import * as AD from '../server/adobe.js';
import * as P from '../server/projects.js';
import { planNames, sanitizeName } from '../server/naming.js';
import { foldTr, matchesQuery, sha256File } from '../server/util.js';
import { timecodeAt, frameAt, validateMarker, formatTime } from '../server/video.js';
import { migrate, SCHEMA_VERSION } from '../server/store.js';
import { simulateAdobe } from '../server/demo.js';
import { start } from '../server/index.js';
import { tmpDir } from './helpers.js';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');

function newApp() {
  const app = new App(tmpDir('kutuphane'));
  ensureTemplates(app.db);
  return app;
}

async function bigJpeg(file, { w = 6000, h = 4000, seed = 1 } = {}) {
  // 6000×4000 gerçek JPEG (gürültülü desen: sıkıştırma sonrası bayt eşitliği anlamlı olsun)
  const raw = Buffer.alloc(300 * 200 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 31 + seed * 97 + ((i / 600) | 0) * 7) & 255;
  await sharp(raw, { raw: { width: 300, height: 200, channels: 3 } })
    .resize(w, h, { kernel: 'nearest' })
    .jpeg({ quality: 90 })
    .withExif({ IFD0: { Make: 'TEST', Model: 'CAM' } })
    .toFile(file);
  return file;
}

test('arşiv: doğrulanmış kopya, bayt-birebir dışa çıkarma, tekrar, referans, yeniden bağlama', { timeout: 120000 }, async () => {
  const app = newApp();
  const src = tmpDir('kart');
  const f1 = await bigJpeg(path.join(src, 'DSC09001.JPG'), { seed: 1 });
  await bigJpeg(path.join(src, 'DSC09002.JPG'), { seed: 2 });
  fs.copyFileSync(f1, path.join(src, 'DSC09001_yedek.JPG')); // aynı baytlar
  const srcSha = await sha256File(f1);
  const srcMtime = fs.statSync(f1).mtimeMs;

  const root = path.join(tmpDir('arsivdisk'), 'Arsiv');
  fs.mkdirSync(root);
  await A.setArchiveRoot(app, root);
  const pre = await A.preflight(app, await A.listFiles([src]));
  assert.equal(pre.files, 3);

  const job = A.addToArchive(app, (await A.listFiles([src])).map((f) => ({ path: f.path })), { mode: 'copy', tags: ['maç'], event: 'Test maçı' });
  const r = (await job._promise).result;
  assert.equal(r.copied, 2, JSON.stringify(r));
  assert.equal(r.deduped, 1, 'aynı bayt içerik tek kopya');
  const objs = Object.values(app.db.archive);
  assert.equal(objs.length, 2);
  assert.ok(objs.every((o) => o.status === 'complete'));
  const o1 = objs.find((o) => o.sha256 === srcSha);
  assert.equal(o1.meta.width, 6000);
  assert.equal(o1.meta.height, 4000);

  // kaynak değişmedi
  assert.equal(await sha256File(f1), srcSha);
  assert.equal(fs.statSync(f1).mtimeMs, srcMtime);

  // dışa çıkar → bayt-birebir
  const out = tmpDir('disari');
  const ex = await A.exportOriginal(app, o1.id, out);
  assert.equal(ex.match, true);
  assert.equal(await sha256File(ex.file), srcSha);
  assert.deepEqual(fs.readFileSync(ex.file), fs.readFileSync(f1));
  // ikinci kez: üzerine yazmaz, yeni ad
  const ex2 = await A.exportOriginal(app, o1.id, out);
  assert.notEqual(ex2.file, ex.file);

  // arama: Türkçe katlama
  assert.equal(A.searchArchive(app, { q: 'MAC' }).length, 2);
  assert.equal(A.searchArchive(app, { q: 'test maçı' }).length, 2);

  // koleksiyon: çıkar + geri al, dosya silinmez
  const c = A.createCollection(app, 'Seçkin');
  A.addToCollection(app, c.id, [o1.id]);
  A.removeFromCollection(app, c.id, [o1.id]);
  assert.equal(app.db.collections[c.id].items.length, 0);
  A.undoCollectionRemove(app, c.id);
  assert.deepEqual(app.db.collections[c.id].items, [o1.id]);
  assert.ok(fs.existsSync(A.objectAbs(app, o1)));

  // disk yer değiştirdi → bağlı değil → yeniden bağla
  const moved = root + '_tasindi';
  fs.renameSync(root, moved);
  const st = await A.archiveStatus(app);
  assert.equal(st.connected, false);
  await assert.rejects(A.exportOriginal(app, o1.id, out));
  const rc = await A.reconnectArchive(app, moved);
  assert.equal(rc.ok, true);
  assert.equal(Object.values(app.db.archive).length, 2, 'kayıt çoğaltılmadı');
  const ex3 = await A.exportOriginal(app, o1.id, tmpDir('disari2'));
  assert.equal(await sha256File(ex3.file), srcSha);

  // yanlış disk (farklı kök kimliği) reddedilir
  const other = tmpDir('baska');
  fs.writeFileSync(path.join(other, A.MARKER), JSON.stringify({ app: 'CEKIM ALANI', rootId: 'baska-kok' }));
  await assert.rejects(A.reconnectArchive(app, other));

  // bozulmuş arşiv nesnesi doğrulamada yakalanır
  const objFile = A.objectAbs(app, o1);
  fs.chmodSync(objFile, 0o644);
  fs.appendFileSync(objFile, Buffer.from('x'));
  const v = (await A.verifyArchive(app)._promise).result;
  assert.equal(v.bad.length, 1, 'bozulan nesne yakalandı');
  assert.equal(app.db.archive[o1.id].status, 'corrupt');

  // referans modu: kopyalanmaz
  const refSrc = tmpDir('ref');
  await bigJpeg(path.join(refSrc, 'REF1.JPG'), { w: 600, h: 400, seed: 5 });
  const rr = (await A.addToArchive(app, [{ path: path.join(refSrc, 'REF1.JPG') }], { mode: 'reference' })._promise).result;
  assert.equal(rr.referenced, 1);
  const ref = Object.values(app.db.archive).find((o) => o.mode === 'reference');
  assert.equal(A.objectAbs(app, ref), path.join(refSrc, 'REF1.JPG'));
  app.close();
});

test('arşiv: kopya yarıda kesilirse yarım kalır, yeniden deneme tamamlar', { timeout: 60000 }, async () => {
  const app = newApp();
  const src = tmpDir('kart');
  const f = await bigJpeg(path.join(src, 'A.JPG'), { w: 800, h: 600 });
  const root = tmpDir('arsiv');
  await A.setArchiveRoot(app, root);
  // kaynak kopyalama sırasında kaybolursa (kart çıkarıldı) kayıt “complete” olmamalı
  const moved = f + '.gizli';
  const job = A.addToArchive(app, [{ path: f }], { mode: 'copy' });
  fs.renameSync(f, moved);
  const r = (await job._promise).result;
  assert.equal(r.copied, 0);
  assert.ok(Object.values(app.db.archive).every((o) => o.status !== 'complete'));
  fs.renameSync(moved, f);
  const r2 = (await A.addToArchive(app, [{ path: f }], { mode: 'copy' })._promise).result;
  assert.equal(r2.copied, 1);
  const done = Object.values(app.db.archive).filter((o) => o.status === 'complete');
  assert.equal(done.length, 1);
  assert.equal(await sha256File(A.objectAbs(app, done[0])), await sha256File(f));
  // geçici .part dosyası kalmadı
  const leftovers = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.part$/.test(e.name) && leftovers.push(e.name)));
  walk(root);
  assert.deepEqual(leftovers, []);
  app.close();
});

test('yedek: katalog yedeği doğrulanır, bozuk yedek reddedilir, yeni kütüphaneye geri yüklenir', { timeout: 60000 }, async () => {
  const app = newApp();
  T.createTask(app, { title: 'Yedekten dönecek görev' });
  const p = P.createProject(app, { name: 'Yedek projesi', templateId: 'mac-gunu' });
  const dest = tmpDir('yedekler');
  const r = (await B.catalogBackup(app, dest)._promise).result;
  const v = await B.validateBackup(r.dir);
  assert.equal(v.ok, true, v.problems.join(', '));
  // bozuk kopya
  const bad = tmpDir('bozuk');
  fs.cpSync(r.dir, path.join(bad, 'y'), { recursive: true });
  const cat = path.join(bad, 'y', 'catalog.json');
  fs.writeFileSync(cat, fs.readFileSync(cat, 'utf8').replace('Yedekten dönecek görev', 'Değiştirilmiş görev!!'));
  const vb = await B.validateBackup(path.join(bad, 'y'));
  assert.equal(vb.ok, false);
  await assert.rejects(B.restoreBackup(path.join(bad, 'y'), path.join(tmpDir('hedef'), 'yeni')));
  // dolu hedefe geri yükleme reddedilir
  const full = tmpDir('dolu');
  fs.writeFileSync(path.join(full, 'x.txt'), 'x');
  await assert.rejects(B.restoreBackup(r.dir, full));
  // yeni kütüphane
  const target = path.join(tmpDir('hedef'), 'GeriYuklenen');
  const res = await B.restoreBackup(r.dir, target);
  assert.equal(res.projects, 1);
  const app2 = new App(res.libraryDir);
  assert.ok(Object.values(app2.db.tasks).some((t) => t.title === 'Yedekten dönecek görev'));
  assert.ok(app2.db.projects[p.id]);
  // eski kütüphane değişmedi
  assert.ok(Object.values(app.db.tasks).some((t) => t.title === 'Yedekten dönecek görev'));
  app.close();
  app2.close();
});

test('görevler: haftalık tekrar bir kez üretilir, geri alma ikinci kopya üretmez, .ics', () => {
  const app = newApp();
  const t = T.createTask(app, { title: 'Haftalık arşiv yedeği', dueDate: '2026-12-07', recurrence: { type: 'weekly', weekdays: [1] } });
  assert.equal(T.nextDueDate(t, '2026-12-07'), '2026-12-14');
  assert.equal(T.nextDueDate({ dueDate: '2026-12-05', recurrence: { type: 'monthday', day: 15 } }, '2026-12-05'), '2026-12-15');
  assert.equal(T.nextDueDate({ dueDate: '2026-12-20', recurrence: { type: 'monthday', day: 15 } }, '2026-12-20'), '2027-01-15');
  assert.equal(T.nextDueDate({ dueDate: null, recurrence: { type: 'after', days: 3 } }, '2026-12-30'), '2027-01-02');
  const r1 = T.updateTask(app, t.id, { status: 'done' });
  assert.equal(r1.generated.dueDate, '2026-12-14');
  T.updateTask(app, t.id, { status: 'todo' });
  const r2 = T.updateTask(app, t.id, { status: 'done' });
  assert.equal(r2.generated, null, 'ikinci kez üretilmedi');
  assert.equal(Object.values(app.db.tasks).filter((x) => x.title === 'Haftalık arşiv yedeği').length, 2);
  const ics = T.tasksToIcs(T.listTasks(app));
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /Haftal/);
  assert.throws(() => T.createTask(app, { title: '   ' }));
  app.close();
});

test('XMP: ayrıştırma, sınıflandırma, yan dosya uyarısı, ENTITY reddi, renk odaklı kopya', () => {
  const app = newApp();
  const dir = path.join(ROOT, 'ornekler', 'xmp');
  const warm = X.addPreset(app, { fileName: 'DEMO_Mac_Gunu_Sicak.xmp', content: fs.readFileSync(path.join(dir, 'DEMO_Mac_Gunu_Sicak.xmp')) });
  assert.equal(warm.docType, 'preset');
  assert.equal(warm.usable, true);
  assert.ok(warm.colorKeys.includes('Exposure2012'));
  assert.equal(Object.keys(warm.structural).length, 0);
  const crop = X.addPreset(app, { fileName: 'DEMO_Kirpmali_Preset.xmp', content: fs.readFileSync(path.join(dir, 'DEMO_Kirpmali_Preset.xmp')) });
  assert.ok(crop.structural.kirpma, 'kırpma yapısal ayar olarak işaretlendi');
  assert.ok(crop.warnings.length > 0);
  const only = X.colorOnlyVariant(app, crop.id);
  assert.equal(Object.keys(only.structural).length, 0);
  assert.notEqual(only.sha256, crop.sha256);
  const side = X.addPreset(app, { fileName: 'DEMO_Yan_Dosya_DSC01001.xmp', content: fs.readFileSync(path.join(dir, 'DEMO_Yan_Dosya_DSC01001.xmp')) });
  assert.equal(side.docType, 'sidecar');
  assert.equal(side.usable, false);
  const evil = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><x:xmpmeta xmlns:x="adobe:ns:meta/"></x:xmpmeta>';
  assert.throws(() => X.addPreset(app, { fileName: 'kotu.xmp', content: Buffer.from(evil) }));
  app.close();
});

test('Adobe köprüsü: iş klasörü, eşleme, yanlış ad/çerçeve uyuşmazlığı, preset değişince eski onay düşer', { timeout: 60000 }, async () => {
  const app = newApp();
  const src = tmpDir('kart');
  await bigJpeg(path.join(src, 'K1.JPG'), { w: 1200, h: 800, seed: 3 });
  await bigJpeg(path.join(src, 'K2.JPG'), { w: 1200, h: 800, seed: 4 });
  const p = P.createProject(app, { name: 'Adobe testi' });
  await P.importPaths(app, p.id, [src])._promise;
  const assets = P.projectAssets(app, p.id);
  const preset = X.addPreset(app, { fileName: 'DEMO_Mac_Gunu_Sicak.xmp', content: fs.readFileSync(path.join(ROOT, 'ornekler', 'xmp', 'DEMO_Mac_Gunu_Sicak.xmp')) });
  AD.setProjectPreset(app, p.id, preset.id);
  const job = await AD.createAdobeJob(app, p.id, assets.map((a) => a.id));
  assert.equal(job.items.length, 2);
  assert.ok(fs.existsSync(path.join(job.dir, 'NASIL_YAPILIR.txt')));
  assert.ok(fs.readdirSync(job.sendDir).every((f) => /^CA-[a-z0-9]{10}__/.test(f)));
  // biri doğru, biri yeniden adlandırılmış, biri kırpılmış
  const it0 = job.items[0];
  await sharp(path.join(job.sendDir, it0.sentName)).jpeg().toFile(path.join(job.receiveDir, it0.sentName.replace(/\.JPG$/i, '.jpg')));
  await sharp(path.join(job.sendDir, job.items[1].sentName)).extract({ left: 0, top: 0, width: 800, height: 800 }).jpeg().toFile(path.join(job.receiveDir, job.items[1].sentName.replace(/\.JPG$/i, '_kirp.jpg')));
  await sharp(path.join(job.sendDir, it0.sentName)).jpeg().toFile(path.join(job.receiveDir, 'adi_degismis.jpg'));
  const rep = await AD.scanAdobeJob(app, job.id);
  assert.equal(rep.matched.length, 1);
  assert.equal(rep.frameMismatch.length, 1);
  assert.equal(rep.unknown.length, 1);
  const a0 = app.db.assets[it0.assetId];
  assert.equal(AD.colorStatus(app, a0, app.db.projects[p.id]).code, 'applied');
  // preset değişince eski ara dosya geçersiz
  const other = X.addPreset(app, { fileName: 'DEMO_Konser_Mor.xmp', content: fs.readFileSync(path.join(ROOT, 'ornekler', 'xmp', 'DEMO_Konser_Mor.xmp')) });
  AD.setProjectPreset(app, p.id, other.id);
  assert.equal(AD.colorStatus(app, a0, app.db.projects[p.id]).code, 'stale');
  // DEMO taklidi açıkça işaretli
  const job2 = await AD.createAdobeJob(app, p.id, assets.map((a) => a.id));
  const sim = await simulateAdobe(app, job2.id);
  assert.equal(sim.simulated, true);
  assert.match(sim.note, /DEMO/);
  app.close();
});

test('adlandırma: Türkçe karakter, ayrılmış adlar, çakışma etiketi', () => {
  const tr = sanitizeName('Fenerbahçe: Şampiyon?');
  assert.ok(!tr.includes(':') && !tr.includes('?'));
  assert.ok(tr.includes('Fenerbahçe') && tr.includes('Şampiyon'), tr);
  assert.equal(sanitizeName('İğdır Şöleni', { ascii: true }), 'Igdir_Soleni');
  assert.equal(sanitizeName('CON'), 'CON_');
  assert.ok(!/[<>:"/\\|?*]/.test(sanitizeName('a<b>c:d"e/f\\g|h?i*j')));
  const plan = planNames(
    [
      { assetId: 'ast_aaaaaaaa1', originalName: 'DSC0001.JPG', format: 'feed' },
      { assetId: 'ast_bbbbbbbb2', originalName: 'DSC0001.JPG', format: 'feed' },
    ],
    { pattern: 'original', eventCode: 'MAÇ' },
  );
  const names = plan.items.map((x) => x.name);
  assert.equal(new Set(names).size, 2, 'çakışma çözüldü: ' + names.join(', '));
  const seq = planNames([{ assetId: 'a', originalName: 'x.jpg', format: 'feed', suffix: 'FEED' }, { assetId: 'b', originalName: 'y.jpg', format: 'feed', suffix: 'FEED' }], { pattern: 'event_seq', eventCode: 'FB_MAC', seqPad: 2 });
  assert.deepEqual(seq.items.map((x) => x.name), ['FB_MAC_01_FEED.jpg', 'FB_MAC_02_FEED.jpg']);
});

test('arama: Türkçe I/İ/ı/i ve aksan katlama', () => {
  assert.equal(foldTr('IŞIK'), foldTr('ışık'));
  assert.equal(foldTr('İstanbul'), foldTr('istanbul'));
  assert.ok(matchesQuery('Konser — Işıklar', 'isik'));
  assert.ok(matchesQuery('Alçak Tekme röportaj', 'ALCAK'));
  assert.ok(!matchesQuery('Basketbol', 'futbol'));
});

test('video zamanı: drop-frame zaman kodu, VFR’de kare numarası yok, sınır doğrulaması', () => {
  const df = { timecode: '01:00:00;00', fps: { num: 30000, den: 1001, value: 29.97 }, vfr: false };
  assert.equal(timecodeAt(0, df), '01:00:00;00');
  const us = (frames) => Math.round((frames * 1001 * 1e6) / 30000) + 1;
  assert.equal(timecodeAt(us(1799), df), '01:00:59;29');
  assert.equal(timecodeAt(us(1800), df), '01:01:00;02', 'dakika başında ;00 ve ;01 atlanır');
  assert.equal(timecodeAt(us(17982), df), '01:10:00;00', '10. dakikada atlama yok');
  const nd = { timecode: '10:00:00:00', fps: { num: 25, den: 1, value: 25 }, vfr: false };
  assert.equal(timecodeAt(2_000_000, nd), '10:00:02:00');
  assert.equal(frameAt(1_000_000, { num: 25, den: 1 }, true), null);
  assert.equal(timecodeAt(1_000_000, { ...nd, vfr: true }), null);
  assert.throws(() => validateMarker({ durationUs: 5e6 }, { inUs: 3e6, outUs: 2e6 }), /Çıkış noktası girişten önce/);
  assert.throws(() => validateMarker({ durationUs: 5e6 }, { inUs: 6e6 }), /süresinin dışında/);
  assert.equal(formatTime(61_500_000).startsWith('00:01:01'), true);
});

test('katalog geçişi: eski şema yeni sürüme yükseltilir, daha yeni şema reddedilir', () => {
  const v1 = { projects: {}, assets: {}, tasks: [{ id: 't1', title: 'Eski görev', done: false }, { id: 't2', title: 'Biten', done: true }], settings: { timezone: 'Europe/Istanbul' } };
  const m = migrate(structuredClone(v1));
  assert.equal(m.schemaVersion, SCHEMA_VERSION);
  assert.ok(m.archive && m.collections && m.deliveries && m.templates);
  assert.equal(m.tasks.t1.title, 'Eski görev');
  assert.equal(m.tasks.t2.status, 'done');
  assert.deepEqual(m.taskOrder, ['t1', 't2']);
  assert.throws(() => migrate({ schemaVersion: SCHEMA_VERSION + 1 }));
});

test('HTTP: yalnız 127.0.0.1, Host denetimi, oturum çerezi, Origin denetimi', { timeout: 30000 }, async () => {
  const srv = await start({ port: 45000 + Math.floor(Math.random() * 1000), libraryDir: tmpDir('http-kutuphane'), open: false, quiet: true });
  try {
    const base = `http://127.0.0.1:${srv.port}`;
    assert.equal(srv.server.address().address, '127.0.0.1');
    const noCookie = await fetch(base + '/api/today');
    assert.equal(noCookie.status, 401);
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    const cookie = page.headers.get('set-cookie').split(';')[0];
    assert.match(page.headers.get('set-cookie'), /HttpOnly/i);
    assert.match(page.headers.get('content-security-policy') || '', /script-src 'self'/);
    const ok = await fetch(base + '/api/today', { headers: { cookie } });
    assert.equal(ok.status, 200);
    const badHost = await new Promise((res, rej) => {
      const rq = http.request({ host: '127.0.0.1', port: srv.port, path: '/api/today', headers: { cookie, host: 'kotu.example:80' } }, (r) => (r.resume(), res(r.statusCode)));
      rq.on('error', rej);
      rq.end();
    });
    assert.equal(badHost, 403, 'DNS yeniden bağlama: yabancı Host reddedilir');
    const badOrigin = await fetch(base + '/api/tasks', { method: 'POST', headers: { cookie, origin: 'http://kotu.example', 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x' }) });
    assert.equal(badOrigin.status, 403);
    const created = await fetch(base + '/api/tasks', { method: 'POST', headers: { cookie, origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Görev ğüşıöç' }) });
    assert.equal(created.status, 200);
    assert.equal((await created.json()).title, 'Görev ğüşıöç');
    const trav = await fetch(base + '/../../etc/passwd', { headers: { cookie } });
    assert.ok(!(await trav.text()).includes('root:'));
  } finally {
    srv.server.close();
    srv.ctl.app.close();
  }
});

test('ertesi gün: uygulama yeniden açılır, görev eklenir, 6000×4000 orijinal bayt-birebir çıkar, aynı ayarlarla yeni maç', { timeout: 120000 }, async () => {
  const dir = tmpDir('kutuphane-ertesi');
  const src = tmpDir('kart');
  const f = await bigJpeg(path.join(src, 'MAC_0001.JPG'), { seed: 9 });
  const sha = await sha256File(f);
  let app = new App(dir);
  ensureTemplates(app.db);
  const p = P.createProject(app, { name: 'FB – Efes', templateId: 'mac-gunu' });
  p.naming = { ...p.naming, eventCode: 'FB_EFES', pattern: 'event_seq' };
  p.jpegQuality = 88;
  await P.importPaths(app, p.id, [src])._promise;
  const root = tmpDir('arsiv');
  await A.setArchiveRoot(app, root);
  await A.addToArchive(app, P.projectAssets(app, p.id).map((a) => ({ path: a.sourcePath, assetId: a.id, sha256: a.sha256 })), { projectId: p.id })._promise;
  app.store.flush();
  app.close();

  // ertesi gün
  app = new App(dir);
  assert.ok(app.db.projects[p.id], 'proje yeniden açıldı');
  const t = T.createTask(app, { title: 'Dünkü maçın teslimini kontrol et', projectId: p.id });
  assert.ok(T.listTasks(app).some((x) => x.id === t.id));
  const obj = Object.values(app.db.archive).find((o) => o.sha256 === sha);
  assert.equal(obj.meta.width, 6000);
  assert.equal(obj.meta.height, 4000);
  const ex = await A.exportOriginal(app, obj.id, tmpDir('cikti'));
  assert.deepEqual(fs.readFileSync(ex.file), fs.readFileSync(f), 'bayt-birebir');
  // aynı ayarlarla yeni maç: medya ve onaylar taşınmaz
  const tpl = (await import('../server/templates.js')).templateFromProject(app.db.projects[p.id], 'FB ayarları');
  app.db.templates[tpl.id] = tpl;
  const p2 = P.createProject(app, { name: 'FB – Galatasaray', templateId: tpl.id });
  assert.equal(p2.naming.eventCode, 'FB_EFES');
  assert.equal(p2.jpegQuality, 88);
  assert.equal(P.projectAssets(app, p2.id).length, 0);
  app.close();
});
