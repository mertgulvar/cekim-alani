// Orijinal arşiv: doğrulanmış kopya (staging → SHA-256 → tamamlanmış konum), referans modu,
// orijinali dışa çıkarma, koleksiyonlar, disk yeniden bağlama, arama.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { newId, nowIso, sha256File, exists, statOrNull, UserError, diskFree, uniqueTarget, matchesQuery } from './util.js';
import { classifyExt, probePhoto, makeThumb } from './imaging.js';
import { prepareInput } from './render.js';
import { probeVideo, videoThumb } from './video.js';

export const MARKER = '.cekim-alani-arsiv.json';

export function archiveRootPath(app) {
  return app.settings.archiveRoot?.path || null;
}

/** Arşiv kökü seçimi: yazılabilirlik, boş alan ve kök kimliği kontrolü. */
export async function setArchiveRoot(app, dir, { label = '' } = {}) {
  const abs = path.resolve(dir);
  await fsp.mkdir(abs, { recursive: true });
  const probe = path.join(abs, `.yazma-testi-${Date.now()}`);
  try {
    await fsp.writeFile(probe, 'ok');
    await fsp.rm(probe);
  } catch (e) {
    throw new UserError('Bu klasöre yazılamıyor. Başka bir klasör veya disk seçin.');
  }
  const markerFile = path.join(abs, MARKER);
  let marker = null;
  try {
    marker = JSON.parse(await fsp.readFile(markerFile, 'utf8'));
  } catch {
    /* yeni kök */
  }
  const current = app.settings.archiveRoot;
  const hasObjects = Object.values(app.db.archive).some((o) => o.mode === 'copy');
  if (marker && current && marker.rootId !== current.rootId && hasObjects) {
    throw new UserError('Bu klasör başka bir arşiv köküne ait (kök kimliği farklı). Aynı adlı farklı diskler karıştırılmaz.');
  }
  if (!marker) {
    if (current && hasObjects && current.path !== abs) {
      throw new UserError('Kayıtlı arşivde nesneler var. Taşınmış arşivi bağlamak için "Diski yeniden bağla" kullanın.');
    }
    marker = { rootId: current?.rootId || newId('kok_'), createdAt: nowIso(), app: 'CEKIM ALANI' };
    await fsp.writeFile(markerFile, JSON.stringify(marker, null, 2));
  }
  await fsp.mkdir(path.join(abs, 'nesneler'), { recursive: true });
  await fsp.mkdir(path.join(abs, '.staging'), { recursive: true });
  app.settings.archiveRoot = { path: abs, rootId: marker.rootId, label: label || path.basename(abs) };
  app.save();
  return archiveStatus(app);
}

export async function archiveStatus(app) {
  const r = app.settings.archiveRoot;
  if (!r) return { configured: false, connected: false, text: 'Arşiv klasörü seçilmedi' };
  let connected = false;
  let reason = '';
  try {
    const m = JSON.parse(await fsp.readFile(path.join(r.path, MARKER), 'utf8'));
    connected = m.rootId === r.rootId;
    if (!connected) reason = 'Klasördeki kök kimliği farklı';
  } catch {
    reason = 'Arşiv diski bağlı değil';
  }
  const objs = Object.values(app.db.archive);
  const copy = objs.filter((o) => o.mode === 'copy');
  const bytes = copy.filter((o) => o.status === 'complete').reduce((n, o) => n + o.size, 0);
  const free = connected ? await diskFree(r.path) : { free: null, total: null };
  return {
    configured: true,
    connected,
    reason,
    path: r.path,
    label: r.label,
    rootId: r.rootId,
    objects: objs.length,
    complete: copy.filter((o) => o.status === 'complete').length,
    incomplete: copy.filter((o) => o.status === 'incomplete').length,
    references: objs.filter((o) => o.mode === 'reference').length,
    bytes,
    free: free.free,
    total: free.total,
    text: connected ? 'Arşiv bağlı' : reason,
  };
}

function objectAbs(app, o) {
  if (o.mode === 'reference') return o.refPath;
  const root = archiveRootPath(app);
  return root ? path.join(root, o.relPath) : null;
}
export { objectAbs };

/** Kopya öncesi tahmin: gereken alan, tekrar olarak düşebilecek alan, boş alan. */
export async function preflight(app, files) {
  let need = 0;
  let maybeDup = 0;
  const known = new Map(Object.values(app.db.archive).map((o) => [`${o.origName.toLowerCase()}|${o.size}`, o]));
  const bySha = new Set(Object.values(app.db.archive).filter((o) => o.status === 'complete').map((o) => o.sha256));
  for (const f of files) {
    if (f.sha256 && bySha.has(f.sha256)) maybeDup += f.size;
    else if (known.has(`${path.basename(f.path).toLowerCase()}|${f.size}`)) maybeDup += f.size;
    else need += f.size;
  }
  const root = archiveRootPath(app);
  const free = root ? await diskFree(root) : { free: null };
  return { files: files.length, needBytes: need, maybeDuplicateBytes: maybeDup, freeBytes: free.free, enough: free.free == null ? null : free.free > need * 1.02 + 50e6 };
}

async function listFiles(paths) {
  const out = [];
  async function walk(p) {
    const st = await statOrNull(p);
    if (!st) return;
    if (st.isFile()) out.push({ path: p, size: st.size });
    else if (st.isDirectory()) {
      const es = await fsp.readdir(p, { withFileTypes: true });
      es.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
      for (const e of es) if (!e.name.startsWith('.')) await walk(path.join(p, e.name));
    }
  }
  for (const p of paths) await walk(path.resolve(p));
  return out;
}
export { listFiles };

function linkObject(app, objectId, kind, targetId, extra = {}) {
  const exists_ = Object.values(app.db.archiveLinks).find((l) => l.objectId === objectId && l.kind === kind && l.targetId === targetId);
  if (exists_) return exists_;
  const id = newId('lnk_');
  app.db.archiveLinks[id] = { id, objectId, kind, targetId, createdAt: nowIso(), label: '', note: '', ...extra };
  return app.db.archiveLinks[id];
}
export { linkObject };

async function hashingCopy(src, dst) {
  const h = crypto.createHash('sha256');
  let size = 0;
  const tap = new Transform({
    transform(chunk, _e, cb) {
      h.update(chunk);
      size += chunk.length;
      cb(null, chunk);
    },
  });
  await pipeline(fs.createReadStream(src, { highWaterMark: 1 << 20 }), tap, fs.createWriteStream(dst, { flags: 'wx' }));
  const fh = await fsp.open(dst, 'r+');
  await fh.sync();
  await fh.close();
  return { sha256: h.digest('hex'), size };
}

async function objectThumb(app, o, file) {
  const out = path.join(app.paths.cache, 'arsiv', `${o.id}.jpg`);
  try {
    if (o.kind === 'video') await videoThumb(file, out, o.meta);
    else if (o.kind === 'photo' || o.kind === 'raw') {
      const { input } = await prepareInput({ file, kind: o.kind === 'raw' ? 'raw' : 'photo', orientation: o.meta?.orientation });
      await makeThumb(input, out, 360);
    } else return false;
    return true;
  } catch {
    return false;
  }
}

export function archiveThumbPath(app, id) {
  return path.join(app.paths.cache, 'arsiv', `${id}.jpg`);
}

/**
 * Arşive kopyala (varsayılan) veya referans olarak ekle.
 * items: [{ path, projectId?, assetId?, sha256? }]
 */
export function addToArchive(app, items, { mode = 'copy', projectId = null, collectionId = null, tags = [], event = '' } = {}) {
  if (mode === 'copy' && !archiveRootPath(app)) throw new UserError('Önce arşiv klasörünü seçin (Ayarlar → Arşiv)');
  return app.startJob({ type: 'archive', title: mode === 'copy' ? 'Arşive kopyalama' : 'Referans olarak ekleme', projectId, params: { count: items.length, mode } }, async (ctx) => {
    const status = await archiveStatus(app);
    if (mode === 'copy' && !status.connected) throw new UserError('Arşiv diski bağlı değil');
    const res = { copied: 0, deduped: 0, referenced: 0, failed: 0, incomplete: 0, errors: [] };
    let i = 0;
    ctx.progress(0, items.length, 'Başlıyor…');
    for (const it of items) {
      if (ctx.isCancelled()) break;
      try {
        const r = await archiveOne(app, it, { mode, projectId, collectionId, tags, event });
        res[r]++;
      } catch (e) {
        res.failed++;
        res.errors.push({ name: path.basename(it.path), error: e.userMessage || e.message });
      }
      ctx.progress(++i, items.length, `${i}/${items.length}`);
    }
    res.incomplete = Object.values(app.db.archive).filter((o) => o.status === 'incomplete').length;
    app.save();
    return res;
  });
}

async function archiveOne(app, it, { mode, projectId, collectionId, tags, event }) {
  const src = path.resolve(it.path);
  const st = await statOrNull(src);
  if (!st || !st.isFile()) throw new UserError('Kaynak bulunamadı');
  const name = path.basename(src);
  const kind = classifyExt(name);
  const sha = it.sha256 || (await sha256File(src));
  const existing = Object.values(app.db.archive).find((o) => o.sha256 === sha && (o.status === 'complete' || (mode === 'reference' && o.mode === 'reference')));
  if (existing) {
    // aynı bayt içeriği: tek fiziksel kopya, birden çok bağ
    if (projectId) linkObject(app, existing.id, 'project', projectId, { assetId: it.assetId || null, displayName: name });
    if (collectionId) addToCollection(app, collectionId, [existing.id]);
    if (it.assetId && app.db.assets[it.assetId]) app.db.assets[it.assetId].archiveObjectId = existing.id;
    return 'deduped';
  }
  let meta = {};
  if (kind === 'photo' || kind === 'raw') {
    const m = await probePhoto(src, kind);
    meta = m.error ? { previewError: m.error } : { width: m.width, height: m.height, orientation: m.orientation, takenAt: m.takenAt, camera: m.camera, rawPreview: m.rawPreview, rawSize: m.rawSize };
  } else if (kind === 'video') {
    const v = await probeVideo(src);
    meta = { width: v.displayWidth, height: v.displayHeight, durationUs: v.durationUs, takenAt: null, fps: v.fps };
  }
  const prevIncomplete = Object.values(app.db.archive).find((o) => o.sha256 === sha && o.status === 'incomplete');
  const o = prevIncomplete || {
    id: newId('obj_'),
    sha256: sha,
    size: st.size,
    origName: name,
    ext: path.extname(name).toLowerCase(),
    kind: kind === 'unsupported' ? 'diger' : kind,
    mode,
    relPath: null,
    refPath: null,
    status: 'incomplete',
    meta,
    tags: [...tags],
    favorite: false,
    event: event || '',
    note: '',
    createdAt: nowIso(),
    importedAt: nowIso(),
    verifiedAt: null,
    pendingSource: src,
  };
  app.db.archive[o.id] = o;
  if (mode === 'reference') {
    o.mode = 'reference';
    o.refPath = src;
    o.status = 'reference';
    o.pendingSource = null;
  } else {
    // 1) yarım kaydı diske yaz (yeniden açılışta "Tamamlanmadı" görünür)
    app.store.saveNow();
    const root = archiveRootPath(app);
    const rel = path.join('nesneler', sha.slice(0, 2), `${sha}${o.ext}`);
    const final = path.join(root, rel);
    const staging = path.join(root, '.staging', `${o.id}.part`);
    await fsp.rm(staging, { force: true });
    // 2) staging'e akış halinde kopyala + özet
    const copied = await hashingCopy(src, staging);
    // 3) boyut ve içerik özetini kaynakla karşılaştır, staging'i yeniden oku
    const reread = await sha256File(staging);
    if (copied.size !== st.size || copied.sha256 !== sha || reread !== sha) {
      await fsp.rm(staging, { force: true });
      throw new UserError('Kopya doğrulanamadı (boyut/özet uyuşmuyor) — kaynak değişmiş veya disk hatalı');
    }
    await fsp.mkdir(path.dirname(final), { recursive: true });
    if (await exists(final)) {
      // aynı özetli dosya zaten var (önceki yarım işten) — içeriği doğrula
      const h = await sha256File(final);
      if (h !== sha) await fsp.rename(staging, final);
      else await fsp.rm(staging, { force: true });
    } else await fsp.rename(staging, final);
    // 4) kayıt tutarlı biçimde hazır
    o.relPath = rel;
    o.status = 'complete';
    o.verifiedAt = nowIso();
    o.pendingSource = null;
  }
  o.thumb = await objectThumb(app, o, src);
  if (projectId) linkObject(app, o.id, 'project', projectId, { assetId: it.assetId || null, displayName: name });
  if (collectionId) addToCollection(app, collectionId, [o.id]);
  if (it.assetId && app.db.assets[it.assetId]) app.db.assets[it.assetId].archiveObjectId = o.id;
  app.save();
  return mode === 'reference' ? 'referenced' : 'copied';
}

/** Yarım kalan arşiv kopyalarını kaynak hâlâ duruyorsa yeniden dener. */
export function retryIncomplete(app) {
  const items = Object.values(app.db.archive)
    .filter((o) => o.status === 'incomplete' && o.pendingSource)
    .map((o) => ({ path: o.pendingSource, sha256: o.sha256 }));
  if (!items.length) throw new UserError('Tamamlanmamış arşiv işi yok');
  return addToArchive(app, items, { mode: 'copy' });
}

/** Orijinali dışa çıkar: baytlar ve boyut korunur, SHA-256 ile doğrulanır, çakışmada "(2)" eklenir. */
export async function exportOriginal(app, objectId, destDir) {
  const o = app.db.archive[objectId];
  if (!o) throw new UserError('Arşiv öğesi bulunamadı', 404);
  const src = objectAbs(app, o);
  if (!src || !(await exists(src))) throw new UserError(o.mode === 'reference' ? 'Referans kaynağı erişilemiyor (Arşiv kopyası yok)' : 'Arşiv diski bağlı değil');
  if (o.mode === 'copy' && o.status !== 'complete') throw new UserError('Bu arşiv kopyası tamamlanmadı');
  await fsp.mkdir(destDir, { recursive: true });
  const target = await uniqueTarget(destDir, o.origName);
  const part = target + '.part';
  const r = await hashingCopy(src, part);
  if (r.sha256 !== o.sha256 || r.size !== o.size) {
    await fsp.rm(part, { force: true });
    throw new UserError('Dışa çıkarılan dosya doğrulanamadı');
  }
  await fsp.rename(part, target);
  return { file: target, sha256: r.sha256, size: r.size, match: true };
}

export function exportCollection(app, collectionId, destDir) {
  const c = app.db.collections[collectionId];
  if (!c) throw new UserError('Koleksiyon bulunamadı', 404);
  return app.startJob({ type: 'archive-export', title: `Koleksiyon dışa çıkarma: ${c.name}`, params: { collectionId, destDir } }, async (ctx) => {
    const out = { ok: 0, failed: 0, files: [], errors: [] };
    let i = 0;
    for (const id of c.items) {
      if (ctx.isCancelled()) break;
      try {
        const r = await exportOriginal(app, id, destDir);
        out.ok++;
        out.files.push({ name: path.basename(r.file), sha256: r.sha256 });
      } catch (e) {
        out.failed++;
        out.errors.push({ id, error: e.userMessage || e.message });
      }
      ctx.progress(++i, c.items.length);
    }
    return out;
  });
}

/** Disk yeniden bağlama: kök kimliği + örnek dosyaların boyut/özet kontrolü. Kayıt çoğaltılmaz. */
export async function reconnectArchive(app, newPath) {
  const r = app.settings.archiveRoot;
  if (!r) throw new UserError('Kayıtlı arşiv yok');
  const abs = path.resolve(newPath);
  let marker;
  try {
    marker = JSON.parse(await fsp.readFile(path.join(abs, MARKER), 'utf8'));
  } catch {
    throw new UserError('Bu klasörde ÇEKİM ALANI arşiv işareti yok');
  }
  if (marker.rootId !== r.rootId) throw new UserError('Kök kimliği farklı — bu başka bir arşiv');
  const sample = Object.values(app.db.archive).filter((o) => o.status === 'complete').slice(0, 6);
  const checks = [];
  for (const [i, o] of sample.entries()) {
    const f = path.join(abs, o.relPath);
    const st = await statOrNull(f);
    const ok = !!st && st.size === o.size && (i > 1 || (await sha256File(f)) === o.sha256);
    checks.push({ name: o.origName, ok });
  }
  if (checks.some((c) => !c.ok)) throw new UserError('Örnek dosyalar eşleşmedi; bağlama yapılmadı', 409, { checks });
  r.path = abs;
  app.save();
  return { ok: true, checks, status: await archiveStatus(app) };
}

/** Bütün tamamlanmış kopyaları SHA-256 ile denetler. */
export function verifyArchive(app) {
  return app.startJob({ type: 'archive-verify', title: 'Arşiv doğrulama' }, async (ctx) => {
    const list = Object.values(app.db.archive).filter((o) => o.mode === 'copy' && o.status === 'complete');
    const bad = [];
    const missing = [];
    let i = 0;
    for (const o of list) {
      if (ctx.isCancelled()) break;
      const f = objectAbs(app, o);
      if (!f || !(await exists(f))) missing.push(o.origName);
      else if ((await sha256File(f)) !== o.sha256) {
        bad.push(o.origName);
        o.status = 'corrupt';
      }
      ctx.progress(++i, list.length);
    }
    app.save();
    return { checked: i, bad, missing };
  });
}

// --- koleksiyonlar ---------------------------------------------------------
export function createCollection(app, name, note = '') {
  if (!name?.trim()) throw new UserError('Koleksiyon adı gerekli');
  const id = newId('col_');
  app.db.collections[id] = { id, name: name.trim(), note, items: [], removed: [], createdAt: nowIso() };
  app.save();
  return app.db.collections[id];
}

export function addToCollection(app, collectionId, objectIds) {
  const c = app.db.collections[collectionId];
  if (!c) throw new UserError('Koleksiyon bulunamadı', 404);
  for (const id of objectIds) if (app.db.archive[id] && !c.items.includes(id)) c.items.push(id);
  app.save();
  return c;
}

/** Bağlantı kaldırma: dosya silinmez, geri alınabilir. */
export function removeFromCollection(app, collectionId, objectIds) {
  const c = app.db.collections[collectionId];
  if (!c) throw new UserError('Koleksiyon bulunamadı', 404);
  const at = nowIso();
  for (const id of objectIds) {
    if (c.items.includes(id)) {
      c.items = c.items.filter((x) => x !== id);
      c.removed.push({ objectId: id, at });
    }
  }
  app.save();
  return { removed: objectIds.length, undoToken: at };
}

export function undoCollectionRemove(app, collectionId) {
  const c = app.db.collections[collectionId];
  if (!c?.removed.length) throw new UserError('Geri alınacak işlem yok');
  const lastAt = c.removed[c.removed.length - 1].at;
  const back = c.removed.filter((r) => r.at === lastAt);
  c.removed = c.removed.filter((r) => r.at !== lastAt);
  for (const r of back) if (!c.items.includes(r.objectId)) c.items.push(r.objectId);
  app.save();
  return c;
}

// --- kullanım ve arama ---------------------------------------------------
export function usageMap(app) {
  const shaToObj = new Map(Object.values(app.db.archive).map((o) => [o.sha256, o.id]));
  const usage = new Map();
  for (const d of Object.values(app.db.deliveries)) {
    for (const m of d.members || []) {
      const a = app.db.assets[m.assetId];
      if (!a) continue;
      const oid = a.archiveObjectId || shaToObj.get(a.sha256);
      if (!oid) continue;
      if (!usage.has(oid)) usage.set(oid, []);
      const p = app.db.projects[d.projectId];
      usage.get(oid).push({ deliveryId: d.id, projectId: d.projectId, projectName: p?.name, version: d.version, date: d.createdAt, format: m.format, name: m.name });
    }
  }
  return usage;
}

export function searchArchive(app, f = {}) {
  const usage = usageMap(app);
  const links = Object.values(app.db.archiveLinks);
  const projOf = (oid) => links.filter((l) => l.objectId === oid && l.kind === 'project').map((l) => app.db.projects[l.targetId]).filter(Boolean);
  let list = Object.values(app.db.archive);
  const out = [];
  for (const o of list) {
    const projects = projOf(o.id);
    const text = [o.origName, o.event, o.note, ...(o.tags || []), ...projects.map((p) => `${p.name} ${p.brand || ''} ${p.type || ''}`), ...links.filter((l) => l.objectId === o.id).map((l) => `${l.label} ${l.note} ${l.displayName || ''}`)].join(' ');
    if (f.q && !matchesQuery(text, f.q)) continue;
    if (f.kind && o.kind !== f.kind) continue;
    if (f.favorite && !o.favorite) continue;
    if (f.tag && !(o.tags || []).some((t) => matchesQuery(t, f.tag))) continue;
    if (f.vertical && !(o.meta?.height > o.meta?.width)) continue;
    if (f.minWidth && !(o.meta?.width >= Number(f.minWidth))) continue;
    if (f.from && !((o.meta?.takenAt || o.importedAt) >= f.from)) continue;
    if (f.to && !((o.meta?.takenAt || o.importedAt) <= f.to + 'T23:59:59')) continue;
    if (f.projectId && !projects.some((p) => p.id === f.projectId)) continue;
    if (f.collectionId && !app.db.collections[f.collectionId]?.items.includes(o.id)) continue;
    const used = usage.get(o.id) || [];
    if (f.used === 'yes' && !used.length) continue;
    if (f.used === 'no' && used.length) continue;
    out.push({ ...o, projects: projects.map((p) => ({ id: p.id, name: p.name })), usage: used });
  }
  out.sort((a, b) => ((b.meta?.takenAt || b.importedAt) > (a.meta?.takenAt || a.importedAt) ? 1 : -1));
  return out;
}

export function updateObject(app, id, patch) {
  const o = app.db.archive[id];
  if (!o) throw new UserError('Arşiv öğesi bulunamadı', 404);
  for (const k of ['tags', 'favorite', 'event', 'note']) if (patch[k] !== undefined) o[k] = patch[k];
  app.save();
  return o;
}

export function bulkTag(app, ids, tag, remove = false) {
  let n = 0;
  for (const id of ids) {
    const o = app.db.archive[id];
    if (!o) continue;
    o.tags = o.tags || [];
    if (remove) o.tags = o.tags.filter((t) => t !== tag);
    else if (!o.tags.includes(tag)) o.tags.push(tag);
    n++;
  }
  app.save();
  return { affected: n };
}

export async function referenceAvailability(app) {
  const out = [];
  for (const o of Object.values(app.db.archive)) if (o.mode === 'reference') out.push({ id: o.id, ok: await exists(o.refPath) });
  return out;
}
