// Adobe klasör köprüsü.
// 1) Seçilen kaynaklar orijinaller bozulmadan iş klasörüne KOPYALANIR (adın başında kararlı belirteç).
// 2) Lightroom Classic / Camera Raw'da aynı preset bir defada uygulanır, tam boy TIFF/JPEG "gelen/" klasörüne verilir.
// 3) Uygulama çıktıları belirteç + iş bildirimi + çerçeve kontrolüyle eşler. Sadece ad gövdesi veya adetle eşleme yapılmaz.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { newId, nowIso, sha256File, exists, UserError } from './util.js';
import { processingAsset } from './projects.js';
import { compatibilityFor } from './xmp.js';
import { invalidateStaleDeliveries } from './delivery.js';

const TOKEN_RE = /CA-([a-z0-9]{10})__/i;

function instructions(job, preset) {
  return `ÇEKİM ALANI — Adobe klasör köprüsü işi ${job.id}
Preset: ${preset.name}  (dosya: ${preset.fileName}, kimlik ${preset.shortId})

Lightroom Classic
1. Dosya → Profilleri ve Ön Ayarları İçe Aktar… ile bu klasördeki "${preset.fileName}" dosyasını içe aktarın (bir kez yeterli).
2. Dosya → Fotoğraf İçe Aktar: "gonder" klasörünü EKLE (Ekle/Add) seçeneğiyle alın.
3. Hepsini seçin; Geliştir modülünde ön ayarı bir defada uygulayın (ya da İçe Aktarma penceresinde "Geliştirme Ayarları" olarak seçin).
4. Dışa Aktar: Konum = bu işin "gelen" klasörü; Dosya Adlandırma = "Dosya Adı" (ADLARI DEĞİŞTİRMEYİN — başlarındaki CA-… belirteci eşleme içindir);
   Dosya Ayarları = TIFF 16 bit (veya JPEG kalite 100), Renk Alanı = sRGB; Görüntü Boyutlandırma = KAPALI (tam boy);
   Çıktı Keskinleştirme = KAPALI; Meta veri = Tümü; Filigran = KAPALI.
5. ÇEKİM ALANI'nda "Gelen çıktıları tara" düğmesine basın.

Camera Raw (Photoshop / Bridge)
1. Bridge'de "gonder" klasöründeki dosyaları seçin → Camera Raw'da Aç.
2. Ön Ayarlar panelinden preseti uygulayın (hepsini seç → uygula).
3. "Görüntüleri Kaydet": Hedef = "gelen" klasörü, Dosya Adlandırma = Belge Adı, Biçim = TIFF veya JPEG (kalite 12), Renk Alanı sRGB, Boyutlandırma kapalı.

Not: Presetteki kırpma/perspektif ayarları çerçeveyi değiştirir; ÇEKİM ALANI bu durumda eşlemeyi reddeder.
Orijinal kaynaklar bu klasöre KOPYALANDI; asıl dosyalarınız değiştirilmedi.
`;
}

export async function createAdobeJob(app, projectId, assetIds) {
  const p = app.db.projects[projectId];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  const preset = p.presetId ? app.db.presets[p.presetId] : null;
  if (!preset) throw new UserError('Önce projeye bir XMP preseti seçin');
  if (!preset.usable) throw new UserError('Bu XMP Adobe’nin tanıyacağı bir Develop preset değil');
  const id = newId('adb_');
  const dir = path.join(app.paths.adobe, id);
  await fsp.mkdir(path.join(dir, 'gonder'), { recursive: true });
  await fsp.mkdir(path.join(dir, 'gelen'), { recursive: true });
  const items = [];
  const skipped = [];
  for (const aid of assetIds) {
    const a = app.db.assets[aid];
    if (!a || a.projectId !== projectId) continue;
    const src = processingAsset(app, a);
    const comp = compatibilityFor(preset, src);
    if (!comp.ok) {
      skipped.push({ assetId: aid, name: a.name, reason: comp.problems.join('; ') });
      continue;
    }
    if (!(await exists(src.sourcePath))) {
      skipped.push({ assetId: aid, name: a.name, reason: 'Kaynak bulunamadı' });
      continue;
    }
    const token = 'CA-' + a.id.replace(/^ast_/, '').slice(0, 10).toLowerCase();
    const sentName = `${token}__${src.name}`;
    await fsp.copyFile(src.sourcePath, path.join(dir, 'gonder', sentName), fs.constants.COPYFILE_EXCL);
    items.push({
      token,
      assetId: a.id,
      processingAssetId: src.id,
      originalName: src.name,
      originalExt: src.ext,
      sentName,
      sourceSha: src.sha256,
      expected: { width: a.meta.width, height: a.meta.height, aspect: a.meta.width / a.meta.height },
      status: 'waiting',
    });
  }
  if (!items.length) {
    await fsp.rm(dir, { recursive: true, force: true });
    throw new UserError('Gönderilecek uyumlu kaynak yok: ' + skipped.map((s) => `${s.name}: ${s.reason}`).slice(0, 3).join('; '));
  }
  await fsp.writeFile(path.join(dir, preset.fileName), preset.content);
  const job = {
    id,
    projectId,
    presetId: preset.id,
    presetSha: preset.sha256,
    presetName: preset.name,
    dir,
    sendDir: path.join(dir, 'gonder'),
    receiveDir: path.join(dir, 'gelen'),
    items,
    skipped,
    createdAt: nowIso(),
    lastScanAt: null,
    status: 'waiting',
  };
  await fsp.writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ ...job, app: 'CEKIM ALANI', note: 'Bu bildirim eşleme içindir; düzenlemeyin.' }, null, 2));
  await fsp.writeFile(path.join(dir, 'NASIL_YAPILIR.txt'), instructions(job, preset));
  app.db.adobeJobs[id] = job;
  app.save();
  return job;
}

/** gelen/ klasörünü (veya kullanıcının gösterdiği klasörü) tarar ve kaynaklarla eşler. */
export async function scanAdobeJob(app, jobId, otherDir = null) {
  const job = app.db.adobeJobs[jobId];
  if (!job) throw new UserError('Adobe işi bulunamadı', 404);
  const dir = otherDir ? path.resolve(otherDir) : job.receiveDir;
  if (!(await exists(dir))) throw new UserError('Gelen klasörü bulunamadı');
  const files = (await fsp.readdir(dir)).filter((f) => !f.startsWith('.') && /\.(tiff?|jpe?g)$/i.test(f));
  const report = { matched: [], wrongJob: [], unknown: [], frameMismatch: [], unreadable: [], missing: [] };
  const allJobs = Object.values(app.db.adobeJobs);
  const preset = app.db.presets[job.presetId];
  for (const f of files) {
    const full = path.join(dir, f);
    const m = TOKEN_RE.exec(f);
    if (!m) {
      report.unknown.push({ file: f, reason: 'Belirteç yok — dosya adı değiştirilmiş olabilir' });
      continue;
    }
    const token = 'CA-' + m[1].toLowerCase();
    const item = job.items.find((i) => i.token === token);
    if (!item) {
      const other = allJobs.find((j) => j.id !== job.id && j.items.some((i) => i.token === token));
      report.wrongJob.push({ file: f, reason: other ? `Başka bir işe ait (${other.id})` : 'Bu işe ait değil' });
      continue;
    }
    let meta;
    try {
      meta = await sharp(full).metadata();
    } catch {
      report.unreadable.push({ file: f, reason: 'Çözülemedi' });
      continue;
    }
    const o = meta.orientation || 1;
    const w = o >= 5 ? meta.height : meta.width;
    const h = o >= 5 ? meta.width : meta.height;
    const aspect = w / h;
    const exp = item.expected;
    const aspectOk = Math.abs(aspect - exp.aspect) / exp.aspect < 0.01;
    const sizeOk = !exp.width || Math.max(w, h) >= 0.9 * Math.max(exp.width, exp.height) || app.db.assets[item.assetId]?.meta?.rawPreview;
    if (!aspectOk) {
      report.frameMismatch.push({ file: f, reason: `Çerçeve farklı (${w}×${h}); presette kırpma/perspektif olabilir` });
      item.status = 'frame_mismatch';
      continue;
    }
    if (!sizeOk) {
      report.frameMismatch.push({ file: f, reason: `Tam boy değil (${w}×${h})` });
      item.status = 'not_full_size';
      continue;
    }
    const sha = await sha256File(full);
    const a = app.db.assets[item.assetId];
    a.intermediates = (a.intermediates || []).filter((x) => !(x.jobId === job.id));
    a.intermediates.push({
      id: newId('ara_'),
      jobId: job.id,
      file: full,
      fileName: f,
      sha256: sha,
      presetSha: job.presetSha,
      presetName: job.presetName,
      width: w,
      height: h,
      orientationTag: o,
      status: 'matched',
      matchedAt: nowIso(),
      isDemo: !!preset?.isDemo,
    });
    item.status = 'matched';
    item.file = f;
    report.matched.push({ file: f, assetId: a.id, name: a.name });
  }
  for (const i of job.items) if (i.status === 'waiting') report.missing.push({ name: i.originalName, assetId: i.assetId });
  job.lastScanAt = nowIso();
  job.lastReport = report;
  job.status = report.missing.length || report.frameMismatch.length ? 'partial' : 'complete';
  app.save();
  return report;
}

/** Proje preseti değişince önceki çıktı sürümü ayrılır, eski paket denetimi geçersiz olur. */
export function setProjectPreset(app, projectId, presetId) {
  const p = app.db.projects[projectId];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  if (presetId && !app.db.presets[presetId]) throw new UserError('Preset bulunamadı', 404);
  const changed = p.presetId !== presetId;
  p.presetId = presetId || null;
  if (presetId && p.colorMode === 'crop_only') p.colorMode = 'adobe';
  if (changed) {
    p.colorApproval = null;
    invalidateStaleDeliveries(app, projectId);
  }
  app.save();
  return p;
}

export function colorStatus(app, a, project) {
  const preset = project.presetId ? app.db.presets[project.presetId] : null;
  if (!preset) return { code: 'none', text: 'Renk uygulanmadı' };
  const cur = (a.intermediates || []).find((i) => i.presetSha === preset.sha256 && i.status === 'matched');
  const approved = project.colorApproval?.presetSha === preset.sha256;
  if (cur) return { code: approved ? 'approved' : 'applied', text: approved ? 'XMP uygulandı · Kullanıcı onayladı' : 'XMP uygulandı', demo: cur.isDemo };
  const old = (a.intermediates || []).find((i) => i.status === 'matched');
  if (old) return { code: 'stale', text: 'Eski preset sürümü — yeniden işleyin' };
  return { code: 'waiting', text: 'Adobe ara dosyası bekleniyor' };
}
