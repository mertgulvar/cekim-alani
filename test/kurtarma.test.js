// Hata ve kurtarma turu: kopan disk / taşınan klasör, bozulan katalog, yarıda kalan iş.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { App } from '../server/app.js';
import { ensureTemplates } from '../server/templates.js';
import * as P from '../server/projects.js';
import * as D from '../server/delivery.js';
import { tmpDir } from './helpers.js';

async function jpeg(file, w = 1600, h = 1200, seed = 1) {
  const raw = Buffer.alloc(64 * 48 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7 + seed * 41) & 255;
  await sharp(raw, { raw: { width: 64, height: 48, channels: 3 } }).resize(w, h).jpeg().toFile(file);
}

test('kaynak klasör taşındı: eksik olarak işaretlenir, paket engellenir, yeniden bağlanınca devam eder', { timeout: 60000 }, async () => {
  const app = new App(tmpDir('kutuphane'));
  ensureTemplates(app.db);
  const card = path.join(tmpDir('disk'), 'KART');
  fs.mkdirSync(card);
  for (let i = 1; i <= 3; i++) await jpeg(path.join(card, `IMG_000${i}.JPG`), 1600, 1200, i);
  const p = P.createProject(app, { name: 'Kopan disk' });
  await P.importPaths(app, p.id, [card])._promise;
  const assets = P.projectAssets(app, p.id);
  P.applySelection(app, p.id, assets.map((a) => a.id), { pick: 'picked' });
  for (const a of assets) P.approveCrop(app, a, 'feed', { acceptViolations: true, acceptUpscale: true });

  const moved = card + '_YENI';
  fs.renameSync(card, moved);
  const r = await P.checkSources(app, p.id);
  assert.equal(r.missing, 3);
  const ck = await D.deliveryCheck(app, p.id);
  assert.ok(ck.rows.every((x) => x.state === 'blocked'));
  assert.match(ck.summaryText, /kaynak sorunu/);
  const job = await D.buildPackage(app, p.id, {})._promise;
  assert.equal(job.status, 'failed', 'eksik kaynakla tam paket oluşmaz');

  const rel = await P.relinkSources(app, p.id, card, moved);
  assert.equal(rel.relinked, 3, JSON.stringify(rel));
  const ck2 = await D.deliveryCheck(app, p.id);
  assert.ok(ck2.rows.every((x) => x.state === 'ready'), ck2.summaryText);
  const ok = await D.buildPackage(app, p.id, {})._promise;
  assert.equal(ok.status, 'done', ok.error);
  app.close();
});

test('yeniden bağlamada aynı ad ama farklı içerik reddedilir', { timeout: 60000 }, async () => {
  const app = new App(tmpDir('kutuphane'));
  ensureTemplates(app.db);
  const card = tmpDir('kart');
  await jpeg(path.join(card, 'A.JPG'), 800, 600, 1);
  const p = P.createProject(app, { name: 'Farklı içerik' });
  await P.importPaths(app, p.id, [card])._promise;
  const other = tmpDir('baska');
  await jpeg(path.join(other, 'A.JPG'), 800, 600, 99);
  fs.rmSync(path.join(card, 'A.JPG'));
  await P.checkSources(app, p.id);
  const rel = await P.relinkSources(app, p.id, card, other);
  assert.equal(rel.relinked, 0);
  assert.ok(rel.mismatched + rel.notFound >= 1);
  assert.equal(P.projectAssets(app, p.id)[0].status, 'missing');
  app.close();
});

test('bozulan katalog önceki kopyadan açılır; yarıda kalan iş “kesildi” olarak görünür', () => {
  const dir = tmpDir('kutuphane');
  let app = new App(dir);
  ensureTemplates(app.db);
  P.createProject(app, { name: 'Korunan proje' });
  app.store.flush();
  // ikinci kayıt: önceki kopya oluşur
  app.db.jobs.j1 = { id: 'j1', type: 'import', title: 'İçe alma', status: 'running', createdAt: new Date().toISOString() };
  app.save();
  app.store.flush();
  app.close();
  const cat = path.join(dir, 'katalog', 'catalog.json');
  fs.writeFileSync(cat, '{"yarım yazılmış', 'utf8');
  app = new App(dir);
  assert.equal(app.store.loadedFrom, 'onceki');
  assert.ok(Object.values(app.db.projects).some((p) => p.name === 'Korunan proje'));
  app.close();
  // yarıda kalan iş
  const dir2 = tmpDir('kutuphane2');
  let a2 = new App(dir2);
  a2.db.jobs.j9 = { id: 'j9', type: 'package', title: 'Paketleme', status: 'running', createdAt: new Date().toISOString() };
  a2.save();
  a2.store.flush();
  a2.close();
  a2 = new App(dir2);
  assert.equal(a2.db.jobs.j9.status, 'interrupted');
  a2.close();
});
