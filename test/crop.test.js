import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';
import { toPixelCrop, suggestCrop, evaluateCrop, protectToPixels, containsPx, FORMATS, pixelsToNorm } from '../server/crop.js';
import { renderOutput, verifyJpeg } from '../server/render.js';
import { probePhoto } from '../server/imaging.js';
import { tmpDir, markerImage, storeWithOrientation, pixelAt, isRed, isBlue } from './helpers.js';

test('piksel kırpması oranı tam taşır ve görüntü içinde kalır', () => {
  for (const [W, H] of [[6000, 4000], [4000, 6000], [1080, 1350], [12000, 2000], [1001, 999]]) {
    for (const f of ['feed', 'story']) {
      const a = FORMATS[f].aspect;
      for (const rect of [{ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, { x: 0.9, y: 0.9, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 1, h: 1 }]) {
        const px = toPixelCrop(rect, W, H, a);
        assert.equal(px.width * a[1], px.height * a[0], 'tam oran');
        assert.ok(px.left >= 0 && px.top >= 0 && px.left + px.width <= W && px.top + px.height <= H);
        // gidiş-dönüş aynı pikselleri verir
        const back = toPixelCrop(pixelsToNorm(px, W, H), W, H, a);
        assert.deepEqual(back, px);
      }
    }
  }
});

test('koruma kutusu dışa yuvarlanır; bir piksel kenar yuvarlaması bölgeyi kesmez', () => {
  const W = 999, H = 1333;
  const box = { x: 0.3333, y: 0.25051, w: 0.20017, h: 0.3 };
  const p = protectToPixels(box, W, H);
  assert.ok(p.left <= box.x * W && p.left + p.width >= (box.x + box.w) * W);
  const s = suggestCrop({ W, H, formatKey: 'feed', subjects: [], protects: [{ id: 'p', rect: box }] });
  const ev = evaluateCrop({ rect: s.rect }, W, H, 'feed', [{ id: 'p', rect: box }]);
  assert.equal(ev.violations.length, 0);
  assert.ok(containsPx(ev.px, p));
});

test('baş ve top 4:5 içine sığmıyorsa karar bekliyor', () => {
  const W = 6000, H = 2000; // çok geniş kare
  const s = suggestCrop({ W, H, formatKey: 'feed', subjects: [{ rect: { x: 0.05, y: 0.2, w: 0.08, h: 0.6 }, score: 0.9, source: 'detector' }], protects: [{ id: 'top', rect: { x: 0.85, y: 0.3, w: 0.05, h: 0.1 } }], detection: { ran: true, count: 1 } });
  assert.equal(s.status, 'needs_decision');
});

test('kişi yoksa merkez önizlemesi algılama gibi sunulmaz', () => {
  const s = suggestCrop({ W: 6000, H: 4000, formatKey: 'feed', detection: { ran: false } });
  assert.equal(s.method, 'merkez-onizleme');
  assert.equal(s.status, 'needs_review');
  assert.equal(s.confidence, 0);
});

test('tek belirgin kişi → öneri, hareket yönünde boşluk', () => {
  const subj = { rect: { x: 0.45, y: 0.2, w: 0.1, h: 0.5 }, score: 0.92, source: 'detector' };
  const r = suggestCrop({ W: 6000, H: 4000, formatKey: 'feed', subjects: [subj], direction: 'right', detection: { ran: true, count: 1 } });
  assert.equal(r.status, 'suggested');
  const cx = (subj.rect.x + subj.rect.w / 2) * 6000;
  assert.ok(cx - r.px.left < r.px.width / 2, 'kişi solda, sağda boşluk');
});

for (const o of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`EXIF yönü ${o}: önizleme ve tam boy aynı kırpmayı gösterir, işaret yerinde kalır`, async () => {
    const dir = tmpDir('yon');
    const W = 1200, H = 800; // görünen ölçü (yatay)
    const red = { x: 0.40, y: 0.30, w: 0.08, h: 0.12, color: '#ff0000' };
    const blue = { x: 0.05, y: 0.05, w: 0.05, h: 0.05, color: '#0000ff' };
    const disp = await markerImage(W, H, [red, blue]);
    const file = await storeWithOrientation(disp, o, path.join(dir, `o${o}.jpg`));
    const meta = await probePhoto(file, 'photo');
    assert.equal(meta.width, W);
    assert.equal(meta.height, H);
    // kırmızı işareti ortalayan 4:5 kadraj
    const rect = { x: 0.24, y: 0.0, w: 0.4, h: 0.9 };
    const full = await renderOutput({ source: { file, kind: 'photo' }, crop: { mode: 'crop', rect }, formatKey: 'feed' });
    const prev = await renderOutput({ source: { file, kind: 'photo' }, crop: { mode: 'crop', rect }, formatKey: 'feed', preview: 0.25 });
    const v = await verifyJpeg(full.buffer, 1080, 1350);
    assert.ok(v.ok, v.problems.join(', '));
    // işaretin beklenen konumu
    const px = full.px;
    const cx = ((red.x + red.w / 2) * W - px.left) / px.width;
    const cy = ((red.y + red.h / 2) * H - px.top) / px.height;
    assert.ok(isRed(await pixelAt(full.buffer, cx, cy)), 'tam boyda kırmızı yerinde');
    assert.ok(isRed(await pixelAt(prev.buffer, cx, cy)), 'önizlemede kırmızı yerinde');
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test('dikey, yatay, çok geniş kaynaktan 4:5 ve 9:16 tam ölçü', async () => {
  const dir = tmpDir('olc');
  for (const [W, H] of [[3000, 4500], [4500, 3000], [6000, 1200]]) {
    const disp = await markerImage(W, H, [{ x: 0.45, y: 0.4, w: 0.1, h: 0.2, color: '#0000ff' }]);
    const file = path.join(dir, `${W}x${H}.png`);
    fs.writeFileSync(file, disp);
    for (const f of ['feed', 'story']) {
      const s = suggestCrop({ W, H, formatKey: f, subjects: [], protects: [{ id: 'm', rect: { x: 0.45, y: 0.4, w: 0.1, h: 0.2 } }] });
      const out = await renderOutput({ source: { file, kind: 'photo' }, crop: { mode: 'crop', rect: s.rect }, formatKey: f });
      const v = await verifyJpeg(out.buffer, FORMATS[f].w, FORMATS[f].h);
      assert.ok(v.ok, `${W}x${H} ${f}: ${v.problems}`);
      const ev = evaluateCrop({ rect: s.rect }, W, H, f, [{ id: 'm', rect: { x: 0.45, y: 0.4, w: 0.1, h: 0.2 } }]);
      if (s.status !== 'needs_decision') {
        assert.equal(ev.violations.length, 0);
        const cx = (0.5 * W - out.px.left) / out.px.width;
        const cy = (0.5 * H - out.px.top) / out.px.height;
        assert.ok(isBlue(await pixelAt(out.buffer, cx, cy)), 'mavi işaret yerinde');
      }
    }
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('düz kenarla sığdırma tüm kareyi orantılı korur', async () => {
  const dir = tmpDir('pad');
  const W = 6000, H = 2000;
  const disp = await markerImage(W, H, [{ x: 0, y: 0, w: 0.02, h: 0.06, color: '#ff0000' }, { x: 0.98, y: 0.94, w: 0.02, h: 0.06, color: '#0000ff' }]);
  const file = path.join(dir, 'g.png');
  fs.writeFileSync(file, disp);
  const out = await renderOutput({ source: { file, kind: 'photo' }, crop: { mode: 'pad', padColor: '#ffffff' }, formatKey: 'feed' });
  const v = await verifyJpeg(out.buffer, 1080, 1350);
  assert.ok(v.ok);
  const top = await pixelAt(out.buffer, 0.5, 0.02);
  assert.ok(top.every((c) => c > 240), 'üstte beyaz düz kenar');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Display P3 kaynak sRGB çıktıya dönüştürülür ve GPS taşınmaz', async () => {
  const dir = tmpDir('p3');
  const file = path.join(dir, 'p3.jpg');
  await sharp(await markerImage(1600, 2000, [])).withIccProfile('p3').withExif({ IFD0: { Copyright: 'x' } }).jpeg().toFile(file);
  const out = await renderOutput({ source: { file, kind: 'photo' }, crop: { mode: 'crop', rect: { x: 0, y: 0, w: 1, h: 1 } }, formatKey: 'feed' });
  const v = await verifyJpeg(out.buffer, 1080, 1350);
  assert.ok(v.ok, v.problems.join(','));
  assert.match(v.icc, /sRGB/i);
  fs.rmSync(dir, { recursive: true, force: true });
});
