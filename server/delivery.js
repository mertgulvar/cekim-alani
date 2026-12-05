// Teslim kontrolü, paketleme, ZIP doğrulaması, geçmiş, yeni sürüm ve revizyon kuyruğu.
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { newId, nowIso, UserError, exists, sha256File } from './util.js';
import { FORMATS, cropKeyFor } from './crop.js';
import { planNames, sanitizeName, dateInTz } from './naming.js';
import { writeZip, readZip } from './zip.js';
import { verifyJpeg } from './render.js';
import { projectAssets, sortAssets, ensureCrop, outputDescriptor, renderAsset, processingAsset, currentIntermediate } from './projects.js';
import { contactSheetPdf } from './pdf.js';
import { edlRows, edlCsv, edlMarkdown } from './video.js';

export const FORMAT_ORDER = ['feed', 'carousel', 'story', 'cover'];
const FORMAT_WORD = { feed: 'feed fotoğrafı', carousel: 'carousel slaytı', story: 'Story', cover: 'Reels kapağı' };

/** Teslim sırası: feed = seçki sırası; carousel = masadaki sıra; story/kapak = işaretlenenler. */
export function deliveryItems(app, projectId) {
  const p = app.db.projects[projectId];
  const all = projectAssets(app, projectId).filter((a) => a.kind !== 'video' && !a.dupOf && !a.hiddenInPair);
  const order = p.selectionOrder?.length ? p.selectionOrder : null;
  let picked = all.filter((a) => a.pick === 'picked');
  if (order) {
    const pos = new Map(order.map((id, i) => [id, i]));
    picked.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || (a.importIndex - b.importIndex));
  } else picked = sortAssets(picked, p.sortMode || 'time');
  const car = (p.carousels || []).find((c) => c.id === p.activeCarouselId) || p.carousels?.[0];
  const carIds = (car?.items || []).filter((id) => app.db.assets[id]);
  const rows = [];
  picked.forEach((a) => rows.push({ asset: a, format: 'feed' }));
  carIds.forEach((id) => rows.push({ asset: app.db.assets[id], format: 'carousel' }));
  sortAssets(all.filter((a) => a.storyPick), 'time').forEach((a) => rows.push({ asset: a, format: 'story' }));
  sortAssets(all.filter((a) => a.coverPick), 'time').forEach((a) => rows.push({ asset: a, format: 'cover' }));
  return { rows, picked, carousel: car };
}

/** Her satır için gerçek durum. Sayılar dosya kayıtlarından türetilir. */
export async function deliveryCheck(app, projectId, { deep = false } = {}) {
  const p = app.db.projects[projectId];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  const { rows, picked, carousel } = deliveryItems(app, projectId);
  const preset = p.presetId ? app.db.presets[p.presetId] : null;
  const out = [];
  for (const { asset: a, format } of rows) {
    const issues = [];
    let state = 'ready';
    const src = processingAsset(app, a);
    if (a.status === 'missing' || !(await exists(a.sourcePath))) {
      a.status = 'missing';
      issues.push({ code: 'source', text: 'Kaynak bulunamadı — diski bağlayın veya klasörü yeniden bağlayın', link: 'kaynak' });
      state = 'blocked';
    }
    if (src !== a && !(await exists(src.sourcePath))) {
      issues.push({ code: 'source', text: `İşleme kaynağı (${src.name}) bulunamadı`, link: 'kaynak' });
      state = 'blocked';
    }
    const c = a.meta?.width ? ensureCrop(app, a, format) : null;
    if (!c) {
      issues.push({ code: 'crop', text: 'Görüntü ölçüsü okunamadı', link: 'kadraj' });
      state = 'blocked';
    } else if (!c.ready) {
      const why = c.status === 'needs_decision' ? 'Kadraj kararı bekliyor' : c.eval?.violations?.length ? 'Korunan bölge kesiliyor — onay gerekli' : c.eval?.upscale ? 'Büyütme onayı gerekli' : 'Kadraj onayı bekliyor';
      issues.push({ code: 'crop', text: why, link: 'kadraj' });
      if (state === 'ready') state = 'crop';
    }
    if (p.colorMode === 'adobe') {
      if (!preset) {
        issues.push({ code: 'adobe', text: 'Renk preseti seçilmedi', link: 'renk' });
        if (state === 'ready') state = 'adobe';
      } else if (!currentIntermediate(app, a, preset)) {
        const stale = (a.intermediates || []).some((i) => i.status === 'matched' && i.presetSha !== preset.sha256);
        issues.push({ code: 'adobe', text: stale ? 'Ara dosya eski preset sürümünden — yeniden işleyin' : 'Adobe ara dosyası bekleniyor', link: 'renk' });
        if (state === 'ready') state = 'adobe';
      }
    }
    let output = a.outputs?.[format] || null;
    let outputState = 'none';
    if (state === 'ready') {
      const d = outputDescriptor(app, a, format);
      if (output && output.outKey === d.outKey && output.verified?.ok && (await exists(output.file))) {
        outputState = 'ok';
        if (deep) {
          const v = await verifyJpeg(await fsp.readFile(output.file), FORMATS[format].w, FORMATS[format].h);
          output.verified = v;
          if (!v.ok) {
            outputState = 'bad';
            issues.push({ code: 'file', text: 'Dosya doğrulaması başarısız: ' + v.problems.join(', '), link: 'teslim' });
          }
        }
      } else outputState = output ? 'stale' : 'none';
    }
    out.push({
      assetId: a.id,
      name: a.name,
      format,
      state,
      outputState,
      issues,
      crop: c ? { status: c.status, approved: c.approved, ready: c.ready, version: c.version, method: c.method, mode: c.mode } : null,
      output: output ? { file: !!output.file, width: output.width, height: output.height, ok: output.verified?.ok, colorLabel: output.colorLabel } : null,
    });
  }
  const per = {};
  for (const f of FORMAT_ORDER) {
    const rs = out.filter((r) => r.format === f);
    per[f] = {
      total: rs.length,
      ready: rs.filter((r) => r.state === 'ready').length,
      verified: rs.filter((r) => r.state === 'ready' && r.outputState === 'ok').length,
      waitingCrop: rs.filter((r) => r.state === 'crop').length,
      waitingAdobe: rs.filter((r) => r.state === 'adobe').length,
      blocked: rs.filter((r) => r.state === 'blocked').length,
      target: p.targets?.[f] || 0,
    };
  }
  const videoMarkers = projectAssets(app, projectId)
    .filter((a) => a.kind === 'video')
    .reduce((n, a) => n + (a.markers?.length || 0), 0);
  // tekrar eden aynı oyuncu uyarısı yerine: aynı seri grubundan art arda carousel kareleri
  const carouselWarnings = [];
  if (carousel?.items?.length) {
    for (let i = 1; i < carousel.items.length; i++) {
      const a = app.db.assets[carousel.items[i]];
      const b = app.db.assets[carousel.items[i - 1]];
      if (a && b && a.burstId && a.burstId === b.burstId) carouselWarnings.push(`Slayt ${i} ve ${i + 1} aynı seriden — benzer kareler art arda`);
    }
  }
  return {
    projectId,
    projectName: p.name,
    pickedCount: picked.length,
    rows: out,
    per,
    videoMarkers,
    colorMode: p.colorMode,
    preset: preset ? { id: preset.id, name: preset.name } : null,
    summaryText: summaryText(per),
    carouselWarnings,
    allReady: out.length > 0 && out.every((r) => r.state === 'ready'),
  };
}

export function summaryText(per) {
  const parts = [];
  if (per.feed.total) parts.push(`${per.feed.ready} feed hazır`);
  if (per.carousel.total) parts.push(`${per.carousel.ready} carousel slaytı hazır`);
  if (per.story.total) parts.push(`${per.story.ready} Story hazır`);
  if (per.cover.total) parts.push(`${per.cover.ready} kapak hazır`);
  const crop = FORMAT_ORDER.reduce((n, f) => n + per[f].waitingCrop, 0);
  const adobe = FORMAT_ORDER.reduce((n, f) => n + per[f].waitingAdobe, 0);
  const blocked = FORMAT_ORDER.reduce((n, f) => n + per[f].blocked, 0);
  if (crop) parts.push(`${crop} kare kadraj onayı bekliyor`);
  if (adobe) parts.push(`${adobe} kare Adobe ara dosyası bekliyor`);
  if (blocked) parts.push(`${blocked} kare kaynak sorunu`);
  return parts.length ? parts.join(', ') : 'Henüz teslim için seçilmiş kare yok';
}

export function deliveryMessage(project, counts) {
  const kind = project.type ? `${project.type} paketi` : 'Teslim paketi';
  const parts = [];
  if (counts.feed) parts.push(`${counts.feed} ${FORMAT_WORD.feed}`);
  if (counts.carousel) parts.push(`${counts.carousel} ${FORMAT_WORD.carousel}`);
  if (counts.story) parts.push(`${counts.story} ${FORMAT_WORD.story}`);
  if (counts.cover) parts.push(`${counts.cover} ${FORMAT_WORD.cover}`);
  if (counts.kurgu) parts.push('kurgu listesi');
  if (counts.secki) parts.push('seçki PDF’i');
  const list = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' ve ' + parts[parts.length - 1] : parts[0] || 'dosyalar';
  return `${capitalize(kind)} hazır. ${list} var.`;
}

function capitalize(s) {
  return s ? s[0].toLocaleUpperCase('tr-TR') + s.slice(1) : s;
}

function projectSlug(p) {
  return sanitizeName(p.naming?.eventCode || p.name, { ascii: true, separator: '_' }).toUpperCase();
}

/**
 * Paketleme işi. partial=true ise bekleyenler bilinçli olarak dışarıda bırakılır.
 * Başarı yalnız ZIP yeniden açılıp üyeler doğrulandıktan sonra bildirilir.
 */
export function buildPackage(app, projectId, { partial = false, includePdf = false, includeKurgu = false, pdfOptions = {}, note = '' } = {}) {
  const p = app.db.projects[projectId];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  return app.startJob({ type: 'package', title: `Paketleme: ${p.name}`, projectId, params: { partial, includePdf, includeKurgu } }, async (ctx) => {
    const check = await deliveryCheck(app, projectId);
    const notReady = check.rows.filter((r) => r.state !== 'ready');
    if (notReady.length && !partial) {
      throw new UserError(`${notReady.length} çıktı hazır değil. Bekleyenleri dışarıda bırakmak için Kısmi teslim seçin.`);
    }
    const ready = check.rows.filter((r) => r.state === 'ready');
    if (!ready.length && !includeKurgu && !includePdf) throw new UserError('Pakete girecek hazır çıktı yok');
    ctx.progress(0, ready.length, 'Çıktılar üretiliyor…');
    const rendered = [];
    const failed = [];
    let i = 0;
    for (const r of ready) {
      if (ctx.isCancelled()) throw new UserError('Paketleme iptal edildi; yarım ZIP oluşturulmadı');
      const a = app.db.assets[r.assetId];
      try {
        const rec = await renderAsset(app, a, r.format);
        if (!rec.verified.ok) failed.push({ ...r, error: rec.verified.problems.join(', ') });
        else rendered.push({ ...r, rec, asset: a });
      } catch (e) {
        failed.push({ ...r, error: e.userMessage || e.message });
      }
      ctx.progress(++i, ready.length, `${i}/${ready.length} çıktı`);
    }
    if (failed.length && !partial) throw new UserError(`${failed.length} çıktı üretilemedi: ${failed[0].error}`);
    // adlandırma — önizleme ile aynı fonksiyon
    const plan = namePlan(app, p, rendered.map((x) => ({ assetId: x.asset.id, originalName: x.asset.name, format: x.format })));
    const version = Object.values(app.db.deliveries).filter((d) => d.projectId === projectId).length + 1;
    const date = dateInTz(null, app.settings.timezone);
    const colorTag = p.isDemo ? '_DEMO' : p.colorMode === 'adobe' ? '' : p.colorMode === 'demo' ? '_DEMO_RENK' : '_KADRAJ_RENKSIZ';
    const zipName = `${projectSlug(p)}_v${String(version).padStart(2, '0')}_${date}${colorTag}${partial && (notReady.length || failed.length) ? '_KISMI' : ''}.zip`;
    const dir = path.join(app.settings.outputDir && (await exists(app.settings.outputDir)) ? app.settings.outputDir : app.paths.deliveries, projectSlug(p) + '_' + p.id.slice(-6));
    await fsp.mkdir(dir, { recursive: true });
    const zipFile = path.join(dir, zipName);
    if (await exists(zipFile)) throw new UserError('Aynı adlı paket zaten var; önceki paketin üstüne yazılmaz');
    const entries = [];
    const members = [];
    rendered.forEach((x, idx) => {
      const name = `${FORMATS[x.format].folder}/${plan.items[idx].name}`;
      entries.push({ name, file: x.rec.file });
      const c = x.asset.crops[cropKeyFor(x.format)];
      members.push({
        name,
        assetId: x.asset.id,
        originalName: x.asset.name,
        format: x.format,
        outKey: x.rec.outKey,
        sourceSha: x.rec.sourceSha,
        cropVersion: x.rec.cropVersion,
        crop: c ? { rect: c.rect, mode: c.mode, padColor: c.padColor, approved: c.approved } : null,
        presetSha: x.rec.presetSha,
        colorLabel: x.rec.colorLabel,
        width: x.rec.width,
        height: x.rec.height,
        bytes: x.rec.bytes,
      });
    });
    const counts = { feed: 0, carousel: 0, story: 0, cover: 0, kurgu: 0, secki: 0 };
    for (const m of members) counts[m.format]++;
    if (includeKurgu) {
      const rows = edlRows(app, p);
      if (rows.length) {
        entries.push({ name: 'KURGU/Premiere_kurgu_referansi.csv', buffer: Buffer.from(edlCsv(rows.map((r) => ({ ...r, konum: '' }))), 'utf8') });
        entries.push({ name: 'KURGU/kurgu_listesi.md', buffer: Buffer.from(edlMarkdown(p, rows), 'utf8') });
        counts.kurgu = 1;
      }
    }
    if (includePdf) {
      const pdf = await contactSheetPdf(app, p, { ...pdfOptions, version });
      entries.push({ name: `SECKI/${projectSlug(p)}_secki_v${String(version).padStart(2, '0')}.pdf`, buffer: pdf });
      counts.secki = 1;
    }
    ctx.progress(i, ready.length, 'ZIP yazılıyor…');
    await writeZip(zipFile, entries);
    ctx.progress(i, ready.length, 'ZIP yeniden açılıp doğrulanıyor…');
    const verify = await verifyZip(zipFile, members);
    if (!verify.ok) {
      await fsp.rename(zipFile, zipFile + '.HATALI');
      throw new UserError('ZIP doğrulaması başarısız: ' + verify.problems.slice(0, 3).join('; '));
    }
    // iç eşleme tablosu — teslim ZIP'inin DIŞINDA, yalnız proje içinde
    const mapCsv = mappingCsv(app, members);
    await fsp.writeFile(zipFile.replace(/\.zip$/, '.eslesme.csv'), mapCsv);
    const prevDel = lastDelivery(app, projectId);
    const changed = prevDel ? diffMembers(prevDel.members, members) : null;
    const id = newId('dlv_');
    const rec = {
      id,
      projectId,
      version,
      file: zipFile,
      zipName,
      createdAt: nowIso(),
      partial: partial && (notReady.length > 0 || failed.length > 0),
      excluded: [...notReady.map((r) => ({ assetId: r.assetId, name: r.name, format: r.format, reason: r.issues.map((x) => x.text).join('; ') })), ...failed.map((f) => ({ assetId: f.assetId, name: f.name, format: f.format, reason: f.error }))],
      colorMode: p.colorMode,
      presetSha: p.presetId ? app.db.presets[p.presetId]?.sha256 : null,
      presetName: p.presetId ? app.db.presets[p.presetId]?.name : null,
      isDemo: !!p.isDemo,
      counts: { ...countsFromVerify(verify, counts), members: verify.memberCount },
      members,
      verify,
      reused: rendered.filter((x) => x.rec.reused).length,
      changed,
      note,
      selection: snapshotSelection(app, projectId),
      message: deliveryMessage(p, countsFromVerify(verify, counts)),
      stale: false,
    };
    app.db.deliveries[id] = rec;
    p.status = 'delivered';
    p.updatedAt = nowIso();
    app.save();
    return { deliveryId: id, zipName, members: verify.memberCount, message: rec.message, partial: rec.partial, reused: rec.reused };
  });
}

function countsFromVerify(verify, counts) {
  return {
    feed: verify.perFolder.FEED_4x5 || 0,
    carousel: verify.perFolder.CAROUSEL_4x5 || 0,
    story: verify.perFolder.STORY_9x16 || 0,
    cover: verify.perFolder.REELS_KAPAK_9x16 || 0,
    kurgu: counts.kurgu,
    secki: counts.secki,
  };
}

export function namePlan(app, p, items) {
  // her format kendi sırasını taşır
  const withSuffix = items.map((it) => ({ ...it, suffix: FORMATS[it.format].suffix }));
  return planNames(withSuffix, { ...p.naming, carouselPrefix: p.naming.carouselPrefix, date: p.eventDate || null, tz: app.settings.timezone });
}

/** Yazılmış ZIP'i dosyadan yeniden açar: üye adları, ölçüler, toplam adet. */
export async function verifyZip(zipFile, expectedMembers = null) {
  const problems = [];
  const entries = await readZip(zipFile, { withData: true, filter: (n) => /\.jpe?g$/i.test(n) });
  const files = entries.filter((e) => !e.isDir);
  const perFolder = {};
  for (const e of files) {
    if (e.unsafe) problems.push(`Güvensiz yol: ${e.name}`);
    const folder = e.name.split('/')[0];
    perFolder[folder] = (perFolder[folder] || 0) + 1;
    if (/\.jpe?g$/i.test(e.name)) {
      const fmt = Object.values(FORMATS).find((f) => f.folder === folder);
      if (!fmt) {
        problems.push(`Beklenmeyen klasör: ${e.name}`);
        continue;
      }
      const v = await verifyJpeg(e.buffer, fmt.w, fmt.h);
      if (!v.ok) problems.push(`${e.name}: ${v.problems.join(', ')}`);
      delete e.buffer;
    }
  }
  if (expectedMembers) {
    const names = new Set(files.map((f) => f.name));
    for (const m of expectedMembers) if (!names.has(m.name)) problems.push(`Eksik üye: ${m.name}`);
  }
  return { ok: problems.length === 0, problems, memberCount: files.length, perFolder, names: files.map((f) => f.name), checkedAt: nowIso() };
}

function mappingCsv(app, members) {
  const head = ['cikti_adi', 'format', 'kaynak_kimligi', 'ozgun_ad', 'ozgun_konum', 'kaynak_sha256', 'kadraj_surumu', 'preset_sha256', 'renk_durumu', 'olcu'];
  const cell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [head.join(',')];
  for (const m of members) {
    const a = app.db.assets[m.assetId];
    lines.push([m.name, m.format, m.assetId, m.originalName, a?.sourcePath || '', m.sourceSha, m.cropVersion, m.presetSha || '', m.colorLabel, `${m.width}x${m.height}`].map(cell).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export function lastDelivery(app, projectId) {
  return Object.values(app.db.deliveries)
    .filter((d) => d.projectId === projectId)
    .sort((a, b) => b.version - a.version)[0] || null;
}

function diffMembers(prev, next) {
  const key = (m) => `${m.assetId}|${m.format}`;
  const pm = new Map(prev.map((m) => [key(m), m]));
  const nm = new Map(next.map((m) => [key(m), m]));
  const added = [];
  const removed = [];
  const changed = [];
  const same = [];
  for (const [k, m] of nm) {
    const o = pm.get(k);
    if (!o) added.push(m.name);
    else if (o.outKey !== m.outKey) changed.push(m.name);
    else same.push(m.name);
  }
  for (const [k, m] of pm) if (!nm.has(k)) removed.push(m.name);
  return { added, removed, changed, same: same.length };
}

function snapshotSelection(app, projectId) {
  const snap = {};
  for (const a of projectAssets(app, projectId)) {
    if (a.pick === 'picked' || a.storyPick || a.coverPick) {
      snap[a.id] = { pick: a.pick, storyPick: !!a.storyPick, coverPick: !!a.coverPick, crops: structuredClone(a.crops || {}) };
      for (const c of Object.values(snap[a.id].crops)) {
        delete c.candidates;
        delete c.eval;
      }
    }
  }
  const p = app.db.projects[projectId];
  return { assets: snap, carousels: structuredClone(p.carousels), activeCarouselId: p.activeCarouselId, selectionOrder: p.selectionOrder || null };
}

/** Önceki teslimin seçki ve kadrajlarını projeye geri yükler (yeni sürüm için başlangıç). */
export function restoreFromDelivery(app, deliveryId) {
  const d = app.db.deliveries[deliveryId];
  if (!d) throw new UserError('Teslim bulunamadı', 404);
  const p = app.db.projects[d.projectId];
  const snap = d.selection;
  if (!snap) throw new UserError('Bu teslimde seçki anlık görüntüsü yok');
  for (const a of projectAssets(app, d.projectId)) {
    const s = snap.assets[a.id];
    if (s) {
      a.pick = s.pick;
      a.storyPick = s.storyPick;
      a.coverPick = s.coverPick;
      for (const [k, c] of Object.entries(s.crops)) a.crops[k] = { ...structuredClone(c), version: (a.crops[k]?.version || 0) + 1 };
    } else {
      if (a.pick === 'picked') a.pick = 'undecided';
      a.storyPick = false;
      a.coverPick = false;
    }
  }
  p.carousels = structuredClone(snap.carousels);
  p.activeCarouselId = snap.activeCarouselId;
  p.selectionOrder = snap.selectionOrder;
  p.basedOnDeliveryId = d.id;
  app.save();
  return { restored: Object.keys(snap.assets).length, version: d.version };
}

/** Preset değişince farklı preset sürümüyle alınmış paketlerin denetimi geçersiz olur. */
export function invalidateStaleDeliveries(app, projectId) {
  const p = app.db.projects[projectId];
  const sha = p.presetId ? app.db.presets[p.presetId]?.sha256 : null;
  let n = 0;
  for (const d of Object.values(app.db.deliveries)) {
    if (d.projectId !== projectId || d.colorMode !== 'adobe') continue;
    if (d.presetSha !== sha && !d.stale) {
      d.stale = true;
      d.staleReason = 'Preset değişti — bu sürümün teslim denetimi geçersiz';
      n++;
    }
  }
  app.save();
  return n;
}

export async function reverifyDelivery(app, deliveryId, newPath = null) {
  const d = app.db.deliveries[deliveryId];
  if (!d) throw new UserError('Teslim bulunamadı', 404);
  if (newPath) {
    if (!(await exists(newPath))) throw new UserError('Belirtilen konumda ZIP yok');
    d.file = path.resolve(newPath);
  }
  if (!(await exists(d.file))) return { ok: false, missing: true, problems: ['ZIP bu konumda değil — taşındıysa yeni konumu gösterin'] };
  const v = await verifyZip(d.file, d.members);
  d.verify = v;
  app.save();
  return v;
}

// --- revizyon kuyruğu ----------------------------------------------------
export function addRevision(app, { projectId, deliveryId = null, assetId, format, text }) {
  if (!text?.trim()) throw new UserError('Revizyon notu boş');
  const a = app.db.assets[assetId];
  if (!a) throw new UserError('Kare bulunamadı', 404);
  const id = newId('rev_');
  const c = a.crops[cropKeyFor(format)];
  app.db.revisions[id] = {
    id,
    projectId,
    deliveryId,
    assetId,
    format,
    text: text.trim(),
    status: 'waiting',
    before: c ? { rect: c.rect, mode: c.mode, version: c.version } : null,
    after: null,
    history: [{ status: 'waiting', at: nowIso() }],
    createdAt: nowIso(),
  };
  app.save();
  return app.db.revisions[id];
}

export function setRevisionStatus(app, id, status) {
  const r = app.db.revisions[id];
  if (!r) throw new UserError('Revizyon bulunamadı', 404);
  if (!['waiting', 'fixed', 'approved'].includes(status)) throw new UserError('Geçersiz durum');
  if (status === 'fixed') {
    const a = app.db.assets[r.assetId];
    const c = a?.crops[cropKeyFor(r.format)];
    r.after = c ? { rect: c.rect, mode: c.mode, version: c.version } : null;
  }
  r.status = status;
  r.history.push({ status, at: nowIso() });
  app.save();
  return r;
}

export async function zipSha(file) {
  return sha256File(file);
}

export { sharp };
