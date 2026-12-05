#!/usr/bin/env node
// Performans ölçümü: 50 / 200 / 500 sentetik 6000×4000 JPEG ile içe alma, seri gruplama,
// seçim, teslim denetimi ve 20 karelik paket. Geçici klasörde çalışır; kullanıcı verisine dokunmaz.
//   node scripts/perf.js [50,200,500]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { App } from '../server/app.js';
import { ensureTemplates } from '../server/templates.js';
import * as P from '../server/projects.js';
import * as D from '../server/delivery.js';

const sizes = (process.argv[2] || '50,200,500').split(',').map(Number);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-perf-'));
const ms = (t) => Math.round(performance.now() - t);

async function makeFiles(dir, n) {
  fs.mkdirSync(dir, { recursive: true });
  const base = Date.UTC(2026, 11, 4, 19, 0, 0);
  for (let i = 0; i < n; i++) {
    // gerçekçi dosya boyu için ince doku (gerçek 24 MP JPEG’e yakın: birkaç MB)
    const burst = Math.floor(i / 6);
    const raw = Buffer.alloc(1500 * 1000 * 3);
    let x = (burst * 2654435761 + 1) >>> 0;
    for (let j = 0; j < raw.length; j++) {
      x = (x * 1664525 + 1013904223) >>> 0;
      raw[j] = ((j % 4500) / 18 + ((j / 4500) | 0) / 4 + (x >>> 26) + (i % 6) * 2) & 255;
    }
    const t = new Date(base + burst * 20000 + (i % 6) * 250);
    const dt = `${t.getUTCFullYear()}:${String(t.getUTCMonth() + 1).padStart(2, '0')}:${String(t.getUTCDate()).padStart(2, '0')} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}:${String(t.getUTCSeconds()).padStart(2, '0')}`;
    await sharp(raw, { raw: { width: 1500, height: 1000, channels: 3 } })
      .resize(6000, 4000, { kernel: 'cubic' })
      .jpeg({ quality: 85 })
      .withExif({ IFD0: { Make: 'PERF', Model: 'CAM' }, IFD2: { DateTimeOriginal: dt } })
      .toFile(path.join(dir, `P${String(i + 1).padStart(5, '0')}.JPG`));
  }
}

const results = [];
for (const n of sizes) {
  const src = path.join(root, `kaynak-${n}`);
  let t = performance.now();
  await makeFiles(src, n);
  const genMs = ms(t);
  const app = new App(path.join(root, `kutuphane-${n}`));
  ensureTemplates(app.db);
  const p = P.createProject(app, { name: `Perf ${n}`, templateId: 'mac-gunu' });
  t = performance.now();
  let firstThumbMs = null;
  const job = P.importPaths(app, p.id, [src]);
  const poll = setInterval(() => {
    if (firstThumbMs == null && P.projectAssets(app, p.id).some((a) => a.thumb)) firstThumbMs = ms(t);
  }, 20);
  const done = await job._promise;
  clearInterval(poll);
  const importMs = ms(t);
  if (done.status !== 'done') throw new Error(done.error);
  t = performance.now();
  const groups = P.computeBursts(app, p.id);
  const burstMs = ms(t);
  const assets = P.sortAssets(P.projectAssets(app, p.id), 'time');
  t = performance.now();
  P.applySelection(app, p.id, assets.slice(0, 20).map((a) => a.id), { pick: 'picked' });
  const selectMs = ms(t);
  // gerçek kişi algılayıcı yok → merkez önizlemesi onay ister; ölçüm için 20 kadraj onaylanır
  for (const a of assets.slice(0, 20)) P.approveCrop(app, a, 'feed', { acceptViolations: true, acceptUpscale: true });
  t = performance.now();
  await D.deliveryCheck(app, p.id);
  const checkMs = ms(t);
  t = performance.now();
  const pk = await D.buildPackage(app, p.id, { partial: true })._promise;
  const packageMs = ms(t);
  const srcBytes = fs.readdirSync(src).reduce((s2, f) => s2 + fs.statSync(path.join(src, f)).size, 0);
  results.push({ n, srcMB: Math.round(srcBytes / 1e6), genMs, firstThumbMs, importMs, perFileMs: Math.round(importMs / n), groups: groups.length, burstMs, selectMs, checkMs, packageMs, members: pk.result?.members, status: pk.status });
  console.log(JSON.stringify(results.at(-1)), pk.error || '');
  app.close();
}

const hw = { os: `${os.type()} ${os.release()}`, arch: os.arch(), cpu: os.cpus()[0]?.model, cores: os.cpus().length, memGB: Math.round(os.totalmem() / 1e9), node: process.version };
const lines = [
  '# Performans ölçümü',
  '',
  `Tarih: ${new Date().toISOString()}  `,
  `Donanım: ${hw.os} · ${hw.arch} · ${hw.cpu} · ${hw.cores} çekirdek · ${hw.memGB} GB · Node ${hw.node}`,
  '',
  'Sentetik 6000×4000 JPEG (6 karelik seriler, EXIF zamanı). Süreler milisaniye.',
  '',
  '| Dosya | Toplam boyut | İlk küçük resim | İçe alma (SHA-256 + EXIF + önizleme + analiz) | Dosya başı | Seri grup | Gruplama | 20 seçim | Teslim denetimi | 20 karelik ZIP (üret + doğrula) |',
  '|---|---|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.n} | ${r.srcMB} MB | ${r.firstThumbMs ?? '—'} | ${r.importMs} | ${r.perFileMs} | ${r.groups} | ${r.burstMs} | ${r.selectMs} | ${r.checkMs} | ${r.packageMs} (${r.members} dosya) |`),
  '',
  'Not: Bu ölçüm bulut kapsayıcısında yapıldı; masaüstü SSD ve daha çok çekirdekle süreler farklı olur. Disk/kart okuma hızı dahildir (tmpfs/yerel disk).',
  '',
];
const outFile = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'PERFORMANS.md');
fs.writeFileSync(outFile, lines.join('\n'));
fs.rmSync(root, { recursive: true, force: true });
console.log('Yazıldı:', outFile);
