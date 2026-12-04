// Kabul senaryosu (arka uç): maç klasörü → seri → 20 seçim → 4:5 öneri → zor kareleri düzelt
// → Story/kapak → gerçek 1080×1350 / 1080×1920 JPG → ZIP → dosyadan yeniden doğrulama.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { App } from '../server/app.js';
import { ensureTemplates } from '../server/templates.js';
import { createDemo } from '../server/demo.js';
import * as P from '../server/projects.js';
import * as D from '../server/delivery.js';
import { readZip } from '../server/zip.js';
import { verifyJpeg } from '../server/render.js';
import { sha256File } from '../server/util.js';
import { tmpDir } from './helpers.js';

test('maç günü: 20 feed + 3 Story + 1 kapak gerçek JPG ve doğrulanmış ZIP', { timeout: 240000 }, async () => {
  const lib = tmpDir('kutuphane');
  const app = new App(lib);
  ensureTemplates(app.db);
  const demo = await createDemo(app, { which: 'mac', count: 30, wait: true });
  const pid = demo.projects[0];
  const p = app.db.projects[pid];
  const job = Object.values(app.db.jobs).find((j) => j.type === 'import' && j.projectId === pid);
  assert.equal(job.status, 'done', job.error);
  const c = job.result.counts;
  assert.ok(c.valid >= 30, 'geçerli: ' + JSON.stringify(c));
  assert.equal(c.duplicate, 1, 'birebir kopya işaretlendi');
  assert.ok(c.error >= 1, 'bozuk dosya hatalı sayıldı');
  assert.ok(c.unsupported >= 1, 'txt desteklenmiyor');
  // kaynak özetleri (işlem öncesi)
  const srcDir = path.join(lib, 'demo-kaynak', 'mac-gunu');
  const before = {};
  for (const f of fs.readdirSync(srcDir)) before[f] = await sha256File(path.join(srcDir, f));
  // RAW+JPEG çifti
  const raw = Object.values(app.db.assets).find((a) => a.name === 'DSC01001.ARW');
  const jpg = Object.values(app.db.assets).find((a) => a.name === 'DSC01001.JPG');
  assert.ok(raw && raw.pairId && raw.pairId === jpg.pairId, 'RAW+JPEG eşlendi');
  assert.ok(raw.meta.rawPreview, 'RAW önizlemesi işaretli');
  // yanlış uzantı tespiti
  const wrong = Object.values(app.db.assets).find((a) => a.name === 'yanlis_uzanti.jpg');
  assert.match(wrong.wrongExt, /PNG/);
  // seri grupları
  assert.ok(p.bursts.length >= 6 && p.bursts.length <= 12, 'seri sayısı ' + p.bursts.length);
  const again = JSON.stringify(P.computeBursts(app, pid));
  assert.equal(again, JSON.stringify(P.computeBursts(app, pid)), 'deterministik');
  // 20 kare seç (kopya ve bozuk hariç)
  const photos = P.sortAssets(P.projectAssets(app, pid).filter((a) => a.kind === 'photo' && !a.dupOf && !a.hiddenInPair && a.name.startsWith('DSC')), 'time');
  const pick = photos.slice(0, 20).map((a) => a.id);
  P.applySelection(app, pid, pick, { pick: 'picked' });
  // geri al / yinele
  P.undoSelection(app, pid, 'undo');
  assert.equal(P.projectAssets(app, pid).filter((a) => a.pick === 'picked').length, 0);
  P.undoSelection(app, pid, 'redo');
  assert.equal(P.projectAssets(app, pid).filter((a) => a.pick === 'picked').length, 20);
  // Story (3) ve kapak (1)
  for (const id of pick.slice(0, 3)) app.db.assets[id].storyPick = true;
  app.db.assets[pick[4]].coverPick = true;
  let check = await D.deliveryCheck(app, pid);
  assert.equal(check.per.feed.total, 20);
  const waiting = check.rows.filter((r) => r.state === 'crop');
  // zor kareleri düzelt: karar bekleyenleri düz kenarla sığdır, diğerlerini onayla (büyütme/ihlal bilinçli)
  for (const r of waiting) {
    const a = app.db.assets[r.assetId];
    const cr = P.ensureCrop(app, a, r.format);
    if (cr.status === 'needs_decision') P.updateCrop(app, a, r.format, { mode: 'pad', padColor: '#101010' });
    P.approveCrop(app, a, r.format, { acceptViolations: true, acceptUpscale: true });
  }
  check = await D.deliveryCheck(app, pid);
  assert.ok(check.allReady, check.summaryText);
  assert.match(check.summaryText, /20 feed hazır, 3 Story hazır, 1 kapak hazır/);
  // paket
  const pj = D.buildPackage(app, pid, { includePdf: true });
  const done = await pj._promise;
  assert.equal(done.status, 'done', done.error);
  const d = app.db.deliveries[done.result.deliveryId];
  const entries = await readZip(d.file, { withData: true });
  const jpgs = entries.filter((e) => /\.jpg$/.test(e.name));
  assert.equal(jpgs.filter((e) => e.name.startsWith('FEED_4x5/')).length, 20);
  assert.equal(jpgs.filter((e) => e.name.startsWith('STORY_9x16/')).length, 3);
  assert.equal(jpgs.filter((e) => e.name.startsWith('REELS_KAPAK_9x16/')).length, 1);
  assert.ok(entries.some((e) => e.name.startsWith('SECKI/') && e.name.endsWith('.pdf')));
  assert.ok(!entries.some((e) => e.name.startsWith('CAROUSEL')), 'boş klasör eklenmedi');
  for (const e of jpgs) {
    const fmt = e.name.startsWith('FEED') ? [1080, 1350] : [1080, 1920];
    const v = await verifyJpeg(e.buffer, ...fmt);
    assert.ok(v.ok, e.name + ' ' + v.problems);
  }
  assert.equal(d.counts.members, entries.filter((e) => !e.isDir).length, 'bildirim sayısı ZIP üyelerinden');
  assert.match(d.message, /20 feed fotoğrafı, 3 Story, 1 Reels kapağı ve seçki PDF’i var/);
  assert.ok(d.zipName.includes('_DEMO'), 'demo etiketli');
  assert.ok(!fs.readFileSync(d.file).includes(Buffer.from(srcDir)), 'özgün konum ZIP içinde değil');
  // kaynaklar değişmedi
  for (const f of fs.readdirSync(srcDir)) assert.equal(await sha256File(path.join(srcDir, f)), before[f], f + ' değişmemeli');
  // ikinci paket: değişmeyenler yeniden kullanılır, yeni sürüm
  const pj2 = D.buildPackage(app, pid, {});
  const d2 = await pj2._promise;
  assert.equal(d2.status, 'done', d2.error);
  const rec2 = app.db.deliveries[d2.result.deliveryId];
  assert.equal(rec2.version, 2);
  assert.equal(rec2.reused, 24);
  assert.equal(rec2.changed.changed.length, 0);
  app.close();
  fs.rmSync(lib, { recursive: true, force: true });
});
