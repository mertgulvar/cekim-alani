// Projeler, içe alma, seri grupları, seçim, kadraj ve çıktı üretimi.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { newId, nowIso, sha256File, statOrNull, UserError, pLimit, exists, foldTr, stemOf } from './util.js';
import { classifyExt, sniffType, probePhoto, makeThumb, analyze, qualityFlags, hamming, RAW_EXT } from './imaging.js';
import { prepareInput, renderOutput, verifyJpeg } from './render.js';
import { FORMATS, suggestCrop, evaluateCrop, cropKeyFor, toPixelCrop, pixelsToNorm } from './crop.js';
import { DEFAULT_VIDEO_CATEGORIES } from './templates.js';
import { probeVideo, videoThumb } from './video.js';
import sharp from 'sharp';

export const PICK = { undecided: 'Kararsız', picked: 'Seçildi', rejected: 'Elendi' };
export const CROP_FORMATS = ['feed', 'story', 'cover'];

// ---------------------------------------------------------------------------
// Projeler
// ---------------------------------------------------------------------------
export function createProject(app, { name, type, templateId = null, eventDate = null, dueDate = null, brand = '', brief = '', isDemo = false }) {
  if (!name || !String(name).trim()) throw new UserError('Proje adı gerekli');
  const db = app.db;
  const tpl = templateId ? db.templates[templateId] : null;
  const id = newId('prj_');
  const p = {
    id,
    name: String(name).trim(),
    type: type || tpl?.type || 'Genel',
    templateId: tpl?.id || null,
    templateName: tpl?.name || null,
    brand,
    eventDate,
    dueDate,
    brief,
    notes: '',
    status: 'active',
    isDemo,
    targets: structuredClone(tpl?.targets || { feed: 20, carousel: 0, story: 3, cover: 1 }),
    naming: structuredClone(tpl?.naming || { pattern: 'original', eventCode: 'PROJE', separator: '_', ascii: false, seqPad: 2, carouselPrefix: true, customTemplate: '' }),
    jpegQuality: tpl?.jpegQuality || 92,
    colorMode: tpl?.colorMode || 'crop_only',
    presetId: tpl?.defaultPresetId && db.presets[tpl.defaultPresetId] ? tpl.defaultPresetId : null,
    guides: structuredClone(tpl?.guides || { safeArea: true, profileGrid: true, center45: true, center34: false }),
    videoCategories: [...(tpl?.videoCategories || DEFAULT_VIDEO_CATEGORIES)],
    sourcePaths: tpl?.sourcePath ? [tpl.sourcePath] : [],
    burst: { gapSec: 2, similarity: 22, splits: [], merges: [] },
    carousels: [{ id: newId('car_'), name: 'Carousel 1', items: [], coverFirst: true }],
    activeCarouselId: null,
    edl: [], // kurgu taslağı sırası: marker id listesi
    undo: [],
    redo: [],
    importSeq: 0,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    lastOpenedAt: nowIso(),
  };
  p.activeCarouselId = p.carousels[0].id;
  db.projects[id] = p;
  // şablon görevleri: yeni projeye açık olarak gider, önceki projenin özel bilgisi taşınmaz
  if (tpl?.tasks?.length) {
    for (const title of tpl.tasks) {
      const tid = newId('tsk_');
      db.tasks[tid] = baseTask({ id: tid, title, projectId: id });
      db.taskOrder.push(tid);
    }
  }
  db.settings.lastProjectId = id;
  app.save();
  return p;
}

export function baseTask(o) {
  return {
    id: o.id,
    title: o.title,
    status: 'todo',
    priority: o.priority || 'normal',
    dueDate: o.dueDate || null,
    dueTime: o.dueTime || null,
    tags: o.tags || [],
    projectId: o.projectId || null,
    note: o.note || '',
    checklist: o.checklist || [],
    url: o.url || '',
    waitingReason: '',
    recurrence: o.recurrence || null,
    links: o.links || [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    completedAt: null,
    nextGeneratedId: null,
    seriesId: o.seriesId || null,
  };
}

export function projectAssets(app, projectId) {
  return Object.values(app.db.assets).filter((a) => a.projectId === projectId);
}

export function sortAssets(list, mode = 'time') {
  const byName = (a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true });
  const byImport = (a, b) => (a.importIndex ?? 0) - (b.importIndex ?? 0);
  const arr = [...list];
  switch (mode) {
    case 'name':
      return arr.sort((a, b) => byName(a, b) || byImport(a, b));
    case 'import':
      return arr.sort(byImport);
    case 'manual':
      return arr.sort((a, b) => (a.manualOrder ?? a.importIndex ?? 0) - (b.manualOrder ?? b.importIndex ?? 0) || byImport(a, b));
    case 'time':
    default:
      // zamanı bilinmeyenler sona — sessizce zaman uydurulmaz
      return arr.sort((a, b) => {
        const ta = a.meta?.takenAt;
        const tb = b.meta?.takenAt;
        if (ta && tb && ta !== tb) return ta < tb ? -1 : 1;
        if (ta && !tb) return -1;
        if (!ta && tb) return 1;
        return byName(a, b) || byImport(a, b);
      });
  }
}

// ---------------------------------------------------------------------------
// İçe alma
// ---------------------------------------------------------------------------
async function walk(p, out, { recursive = true, cancel }) {
  const st = await statOrNull(p);
  if (!st) {
    out.push({ path: p, error: 'Bulunamadı' });
    return;
  }
  if (st.isFile()) {
    out.push({ path: p, size: st.size, mtimeMs: st.mtimeMs });
    return;
  }
  if (!st.isDirectory()) return;
  let entries;
  try {
    entries = await fsp.readdir(p, { withFileTypes: true });
  } catch (e) {
    out.push({ path: p, error: 'Klasör okunamadı' });
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
  for (const e of entries) {
    if (cancel?.()) return;
    if (e.name.startsWith('.')) continue;
    const full = path.join(p, e.name);
    if (e.isDirectory()) {
      if (recursive) await walk(full, out, { recursive, cancel });
    } else if (e.isFile()) {
      const s = await statOrNull(full);
      if (s) out.push({ path: full, size: s.size, mtimeMs: s.mtimeMs });
    }
  }
}

function thumbPath(app, id) {
  return path.join(app.paths.thumbs, id.slice(-2), `${id}.jpg`);
}
export function previewPath(app, id) {
  return path.join(app.paths.previews, id.slice(-2), `${id}.jpg`);
}
export function fullPath(app, id) {
  return path.join(app.paths.full, id.slice(-2), `${id}.jpg`);
}

/**
 * Kaynakları projeye alır. Dosyalar silinmez, taşınmaz, yeniden adlandırılmaz.
 * Döner: iş kaydı. Sayaçlar: bulunan, geçerli, tekrar, zaten içeride, desteklenmeyen, hatalı.
 */
export function importPaths(app, projectId, paths, { recursive = true, demoTruth = null } = {}) {
  const p = app.db.projects[projectId];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  if (!Array.isArray(paths) || !paths.length) throw new UserError('İçe alınacak yol seçilmedi');
  for (const root of paths) {
    const abs = path.resolve(root);
    if (!p.sourcePaths.includes(abs)) p.sourcePaths.push(abs);
    const rootRec = Object.values(app.db.sourceRoots).find((r) => r.path === abs);
    if (!rootRec) {
      const id = newId('src_');
      app.db.sourceRoots[id] = { id, path: abs, label: path.basename(abs), projectIds: [projectId], createdAt: nowIso() };
    } else if (!rootRec.projectIds.includes(projectId)) rootRec.projectIds.push(projectId);
  }
  return app.startJob({ type: 'import', title: `İçe alma: ${p.name}`, projectId, params: { paths, recursive } }, async (ctx) => {
    const counts = { found: 0, valid: 0, duplicate: 0, already: 0, unsupported: 0, error: 0, sidecar: 0, video: 0, raw: 0 };
    const errors = [];
    const files = [];
    ctx.progress(0, 0, 'Dosyalar listeleniyor…');
    for (const root of paths) await walk(path.resolve(root), files, { recursive, cancel: ctx.isCancelled });
    counts.found = files.length;
    ctx.progress(0, files.length, `${files.length} dosya bulundu`);
    const existing = projectAssets(app, projectId);
    const byPathSig = new Map(existing.map((a) => [`${a.sourcePath}|${a.size}|${Math.round(a.mtimeMs)}`, a]));
    const byPath = new Map(existing.map((a) => [a.sourcePath, a]));
    const byHash = new Map();
    for (const a of existing) if (a.sha256 && !a.dupOf) byHash.set(a.sha256, a);
    const sidecars = [];
    const limit = pLimit(3);
    let done = 0;
    const newAssets = [];
    await Promise.all(
      files.map((f) =>
        limit(async () => {
          if (ctx.isCancelled()) return;
          try {
            if (f.error) {
              counts.error++;
              errors.push({ name: path.basename(f.path), error: f.error });
              return;
            }
            const kindByExt = classifyExt(f.path);
            if (kindByExt === 'sidecar') {
              counts.sidecar++;
              sidecars.push(f.path);
              return;
            }
            if (kindByExt === 'unsupported') {
              counts.unsupported++;
              return;
            }
            const sig = `${f.path}|${f.size}|${Math.round(f.mtimeMs)}`;
            if (byPathSig.has(sig)) {
              counts.already++;
              return;
            }
            if (f.size === 0) {
              counts.error++;
              errors.push({ name: path.basename(f.path), error: 'Sıfır baytlık dosya' });
              return;
            }
            const sniff = await sniffType(f.path);
            let kind = kindByExt;
            let wrongExt = null;
            if (kindByExt === 'photo') {
              const ext = path.extname(f.path).toLowerCase();
              const expected = ext === '.png' ? 'png' : ext === '.jpg' || ext === '.jpeg' ? 'jpeg' : ext.startsWith('.tif') ? 'tiff' : ext.startsWith('.hei') ? 'heif' : null;
              if (expected && sniff !== expected) {
                if (['jpeg', 'png', 'tiff', 'heif'].includes(sniff)) wrongExt = `Uzantı ${ext}, içerik ${sniff.toUpperCase()}`;
                else {
                  counts.error++;
                  errors.push({ name: path.basename(f.path), error: `Bozuk veya tanınmayan içerik (${ext})` });
                  return;
                }
              }
            }
            const sha = await sha256File(f.path);
            const prev = byPath.get(f.path);
            if (prev && prev.sha256 === sha) {
              counts.already++;
              return;
            }
            const dupOfAsset = byHash.get(sha);
            const id = prev?.id || newId('ast_');
            const name = path.basename(f.path);
            const a = {
              id,
              projectId,
              kind,
              name,
              ext: path.extname(name).toLowerCase(),
              sourcePath: f.path,
              size: f.size,
              mtimeMs: f.mtimeMs,
              sha256: sha,
              status: 'ok',
              wrongExt,
              importedAt: nowIso(),
              importIndex: ++p.importSeq,
              meta: {},
              dupOf: dupOfAsset ? dupOfAsset.id : null,
              pairId: null,
              pairRole: null,
              hiddenInPair: false,
              processRole: null,
              quality: null,
              flags: [],
              burstId: null,
              pick: 'undecided',
              favorite: false,
              coverCandidate: false,
              storyPick: false,
              label: '',
              note: '',
              manualOrder: null,
              subjects: [],
              detection: { ran: false, method: null, count: 0 },
              protects: [],
              direction: null,
              crops: {},
              outputs: {},
              archiveObjectId: null,
              sidecarPath: null,
              markers: [],
            };
            if (!dupOfAsset) byHash.set(sha, a);
            if (kind === 'video') {
              counts.video++;
              a.meta = await probeVideo(f.path);
              try {
                await videoThumb(f.path, thumbPath(app, id), a.meta);
                a.thumb = true;
              } catch {
                a.thumb = false;
              }
            } else {
              if (kind === 'raw') counts.raw++;
              const meta = await probePhoto(f.path, kind);
              if (meta.error) {
                if (kind === 'raw') {
                  a.meta = { ...meta, width: null, height: null };
                  a.thumb = false;
                } else {
                  counts.error++;
                  errors.push({ name, error: meta.error });
                  return;
                }
              } else {
                a.meta = meta;
                const { input, autoOrient } = await prepareInput({ file: f.path, kind, orientation: meta.orientation });
                const tp = thumbPath(app, id);
                if (autoOrient) await makeThumb(input, tp);
                else await makeThumb(input, tp);
                a.thumb = true;
                a.quality = await analyze(tp);
                a.flags = qualityFlags(a.quality);
              }
            }
            if (demoTruth && demoTruth[name]) a.demoTruth = demoTruth[name];
            app.db.assets[id] = a;
            newAssets.push(a);
            if (a.dupOf) counts.duplicate++;
            else counts.valid++;
          } catch (err) {
            counts.error++;
            errors.push({ name: path.basename(f.path), error: err.userMessage || err.message });
          } finally {
            done++;
            ctx.progress(done, files.length, `${done}/${files.length}`);
            if (done % 25 === 0) app.save();
          }
        }),
      ),
    );
    // XMP yan dosyaları: fotoğraf dosyasının üzerine işlenmez, ayrı kaydedilir
    for (const sc of sidecars) {
      const stem = path.basename(sc, path.extname(sc)).toLowerCase();
      const dir = path.dirname(sc);
      const target = projectAssets(app, projectId).find((a) => path.dirname(a.sourcePath) === dir && stemOf(a.name).toLowerCase() === stem && a.kind === 'raw');
      if (target) target.sidecarPath = sc;
    }
    pairRawJpeg(app, projectId);
    computeBursts(app, projectId);
    if (demoTruth) applyDemoSubjects(app, projectId);
    p.updatedAt = nowIso();
    app.save();
    return { counts, errors: errors.slice(0, 200), cancelled: ctx.isCancelled() };
  });
}

/** RAW+JPEG eşleri: aynı klasör, aynı gövde, (biliniyorsa) aynı kamera ve ±2 sn çekim zamanı. */
export function pairRawJpeg(app, projectId) {
  const list = projectAssets(app, projectId).filter((a) => a.kind === 'photo' || a.kind === 'raw');
  const groups = new Map();
  for (const a of list) {
    const key = `${path.dirname(a.sourcePath)}|${stemOf(a.name).toLocaleLowerCase('tr-TR')}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  }
  for (const g of groups.values()) {
    const raw = g.find((a) => a.kind === 'raw');
    const jpg = g.find((a) => a.kind === 'photo' && /\.(jpe?g)$/i.test(a.name));
    if (!raw || !jpg || raw.pairId) continue;
    const camOk = !raw.meta.camera || !jpg.meta.camera || raw.meta.camera === jpg.meta.camera;
    const tOk = !raw.meta.takenAt || !jpg.meta.takenAt || Math.abs(new Date(raw.meta.takenAt) - new Date(jpg.meta.takenAt)) <= 2000;
    if (!camOk || !tOk) continue;
    const pairId = 'pair_' + jpg.id;
    raw.pairId = pairId;
    jpg.pairId = pairId;
    raw.pairRole = 'raw';
    jpg.pairRole = 'jpeg';
    // seçim için JPEG görünür; işleme varsayılanı RAW (Adobe) — kullanıcı değiştirebilir
    raw.hiddenInPair = true;
    jpg.hiddenInPair = false;
    jpg.processRole = 'raw';
    raw.processRole = 'raw';
  }
}

export function pairOf(app, a) {
  if (!a.pairId) return null;
  return Object.values(app.db.assets).find((x) => x.pairId === a.pairId && x.id !== a.id) || null;
}

/** Işleme kaynağı: çiftlerde kullanıcı seçimine göre RAW veya JPEG. */
export function processingAsset(app, a) {
  const pair = pairOf(app, a);
  if (!pair) return a;
  const wantRole = a.processRole || 'raw';
  return a.pairRole === wantRole ? a : pair.pairRole === wantRole ? pair : a;
}

// ---------------------------------------------------------------------------
// Seri grupları — deterministik
// ---------------------------------------------------------------------------
export function computeBursts(app, projectId) {
  const p = app.db.projects[projectId];
  const { gapSec, similarity, splits, merges } = p.burst;
  const photos = sortAssets(
    projectAssets(app, projectId).filter((a) => (a.kind === 'photo' || a.kind === 'raw') && !a.dupOf && !a.hiddenInPair),
    'time',
  );
  const camKey = (a) => `${a.meta?.camera || '?'}|${a.meta?.cameraSerial || ''}`;
  const byCam = new Map();
  for (const a of photos) {
    const k = camKey(a);
    if (!byCam.has(k)) byCam.set(k, []);
    byCam.get(k).push(a);
  }
  const groups = [];
  const splitSet = new Set(splits);
  for (const [cam, arr] of [...byCam.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    let cur = null;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      const prev = arr[i - 1];
      let link = false;
      let confidence = 'yüksek';
      if (prev && !splitSet.has(a.id)) {
        const ham = hamming(prev.quality?.dhash, a.quality?.dhash);
        if (prev.meta?.takenAt && a.meta?.takenAt) {
          const dt = Math.abs(new Date(a.meta.takenAt) - new Date(prev.meta.takenAt)) / 1000;
          link = dt <= gapSec && ham <= similarity + 10;
        } else {
          link = ham <= Math.round(similarity * 0.6);
          confidence = 'düşük (zaman yok, yalnız görsel benzerlik)';
        }
      }
      if (link && cur) {
        cur.ids.push(a.id);
        if (confidence !== 'yüksek') cur.confidence = confidence;
      } else {
        cur = { id: 'brs_' + a.id, ids: [a.id], camera: cam, confidence: 'yüksek' };
        groups.push(cur);
      }
    }
  }
  // kullanıcı birleştirmeleri
  for (const [ga, gb] of merges) {
    const A = groups.find((g) => g.ids.includes(ga));
    const B = groups.find((g) => g.ids.includes(gb));
    if (A && B && A !== B) {
      A.ids.push(...B.ids);
      A.merged = true;
      groups.splice(groups.indexOf(B), 1);
    }
  }
  // farklı kameradan aynı zaman aralığı → kullanıcı onayı önerisi
  const span = (g) => {
    const ts = g.ids.map((id) => app.db.assets[id].meta?.takenAt).filter(Boolean).sort();
    return ts.length ? [ts[0], ts[ts.length - 1]] : null;
  };
  for (const g of groups) g.span = span(g);
  for (const g of groups) {
    g.overlaps = groups.filter((o) => o !== g && o.camera !== g.camera && g.span && o.span && o.span[0] <= g.span[1] && g.span[0] <= o.span[1]).map((o) => o.id);
  }
  for (const g of groups) for (const id of g.ids) app.db.assets[id].burstId = g.id;
  p.bursts = groups.map((g) => ({ id: g.id, ids: g.ids, camera: g.camera, confidence: g.confidence, span: g.span, overlaps: g.overlaps }));
  return p.bursts;
}

// ---------------------------------------------------------------------------
// Seçim + geri al / yinele
// ---------------------------------------------------------------------------
const SEL_FIELDS = ['pick', 'favorite', 'coverCandidate', 'storyPick', 'label'];

export function applySelection(app, projectId, ids, patch, { record = true } = {}) {
  const p = app.db.projects[projectId];
  const changes = [];
  for (const id of ids) {
    const a = app.db.assets[id];
    if (!a || a.projectId !== projectId) continue;
    const before = {};
    const after = {};
    for (const k of SEL_FIELDS) {
      if (patch[k] === undefined) continue;
      if (k === 'pick' && !PICK[patch[k]]) continue;
      if (a[k] === patch[k]) continue;
      before[k] = a[k];
      after[k] = patch[k];
      a[k] = patch[k];
    }
    if (Object.keys(after).length) changes.push({ id, before, after });
  }
  if (record && changes.length) {
    p.undo.push({ at: nowIso(), changes });
    if (p.undo.length > 300) p.undo.shift();
    p.redo = [];
  }
  p.updatedAt = nowIso();
  app.save();
  return { affected: changes.length };
}

export function undoSelection(app, projectId, dir = 'undo') {
  const p = app.db.projects[projectId];
  const from = dir === 'undo' ? p.undo : p.redo;
  const to = dir === 'undo' ? p.redo : p.undo;
  const op = from.pop();
  if (!op) return { affected: 0 };
  for (const c of op.changes) {
    const a = app.db.assets[c.id];
    if (!a) continue;
    Object.assign(a, dir === 'undo' ? c.before : c.after);
  }
  to.push(op);
  app.save();
  return { affected: op.changes.length, ids: op.changes.map((c) => c.id) };
}

// ---------------------------------------------------------------------------
// Kadraj
// ---------------------------------------------------------------------------
function geometryOf(app, a) {
  const src = processingAsset(app, a);
  const W = a.meta?.width;
  const H = a.meta?.height;
  return { W, H, src };
}

function subjectsFor(a) {
  // Elle işaretlenmiş hedef önceliklidir, sonra algılayıcı, sonra demo işaretleri.
  const manual = (a.subjects || []).filter((s) => s.source === 'manual');
  if (manual.length) return { subjects: manual, detection: { ran: true, method: 'elle', count: manual.length } };
  const det = (a.subjects || []).filter((s) => s.source === 'detector');
  if (a.detection?.ran && det.length) {
    const target = a.targetSubjectId ? det.find((s) => s.id === a.targetSubjectId) : null;
    const ordered = target ? [target, ...det.filter((s) => s !== target)] : det;
    return { subjects: ordered, detection: { ...a.detection, count: det.length } };
  }
  if (a.demoTruth?.subjects?.length) {
    return {
      subjects: a.demoTruth.subjects.map((r, i) => ({ id: 'demo' + i, rect: r, score: 0.85, source: 'demo' })),
      detection: { ran: true, method: 'demo-isaret', count: a.demoTruth.subjects.length },
    };
  }
  return { subjects: [], detection: a.detection || { ran: false } };
}

function allProtects(a) {
  const list = [...(a.protects || [])];
  if (!list.length && a.demoTruth?.protects?.length && !a.protectsTouched) {
    a.demoTruth.protects.forEach((r, i) => list.push({ id: 'demo_p' + i, rect: r, label: 'Demo: top/el', demo: true }));
  }
  return list;
}

export function sourceSignature(app, a) {
  const src = processingAsset(app, a);
  return `${src.sha256}|${a.meta?.width}x${a.meta?.height}`;
}

/** Kadraj kaydını hazırlar. Kullanıcının onayladığı kadraj yeniden algılamayla değiştirilmez. */
export function ensureCrop(app, a, formatKey, { force = false } = {}) {
  const key = cropKeyFor(formatKey);
  const { W, H } = geometryOf(app, a);
  if (!W || !H) return null;
  const sig = sourceSignature(app, a);
  let c = a.crops[key];
  if (c && c.sourceSig !== sig) {
    // kaynak değişti → eski onay geçersiz
    c.approved = false;
    c.status = 'needs_review';
    c.reasons = ['Kaynak görüntü değişti — eski onay geçersiz, yeniden kontrol edin'];
    c.sourceSig = sig;
    c.version = (c.version || 0) + 1;
  }
  if (c && (c.approved || c.source === 'manual') && !force) return refreshEval(a, c, W, H);
  if (c && !force) return refreshEval(a, c, W, H);
  const { subjects, detection } = subjectsFor(a);
  const protects = allProtects(a);
  const s = suggestCrop({ W, H, formatKey: key, subjects, protects, direction: a.direction, detection });
  let method = s.method;
  if (detection.method === 'demo-isaret' && subjects.length) method = 'demo-isaret';
  const conf = detection.method === 'elle' ? Math.max(s.confidence, s.status === 'suggested' ? 0.8 : 0) : s.confidence;
  c = {
    format: key,
    mode: 'crop',
    rect: s.rect,
    padColor: c?.padColor || '#000000',
    status: s.status,
    method,
    confidence: conf,
    reasons: s.reasons,
    candidates: s.candidates,
    source: 'suggested',
    approved: false,
    approvedAt: null,
    version: (a.crops[key]?.version || 0) + 1,
    sourceSig: sig,
    updatedAt: nowIso(),
  };
  a.crops[key] = c;
  return refreshEval(a, c, W, H);
}

function refreshEval(a, c, W, H) {
  const ev = evaluateCrop({ rect: c.rect, mode: c.mode }, W, H, c.format, allProtects(a));
  c.eval = { px: ev.px, violations: ev.violations, upscale: ev.upscale, effective: ev.effective };
  c.ready = isCropReady(c);
  return c;
}

export function isCropReady(c) {
  if (!c) return false;
  if (c.approved) return true;
  if (c.status !== 'suggested') return false;
  if (c.eval?.violations?.length) return false;
  if (c.eval?.upscale) return false;
  return (c.confidence || 0) >= 0.7;
}

/** Kullanıcı kadraj güncellemesi (taşıma, yakınlaştırma, mod, kenar rengi). */
export function updateCrop(app, a, formatKey, patch) {
  const key = cropKeyFor(formatKey);
  const c = ensureCrop(app, a, key);
  if (!c) throw new UserError('Görüntü ölçüsü bilinmiyor; kadraj yapılamaz');
  const { W, H } = geometryOf(app, a);
  if (patch.rect) {
    const px = toPixelCrop(patch.rect, W, H, FORMATS[key].aspect);
    c.rect = pixelsToNorm(px, W, H);
    c.mode = 'crop';
    c.source = 'manual';
    c.status = 'manual';
  }
  if (patch.mode === 'pad') {
    c.mode = 'pad';
    c.source = 'manual';
    c.status = 'manual';
  }
  if (patch.mode === 'crop' && !patch.rect) c.mode = 'crop';
  if (patch.padColor) c.padColor = patch.padColor;
  if (patch.candidate != null && c.candidates?.[patch.candidate]) {
    c.rect = c.candidates[patch.candidate].rect;
    c.mode = 'crop';
    c.source = 'manual';
    c.status = 'manual';
  }
  c.approved = false;
  c.approvedAt = null;
  c.version = (c.version || 0) + 1;
  c.updatedAt = nowIso();
  refreshEval(a, c, W, H);
  app.save();
  return c;
}

export function approveCrop(app, a, formatKey, { acceptViolations = false, acceptUpscale = false } = {}) {
  const key = cropKeyFor(formatKey);
  const c = ensureCrop(app, a, key);
  if (!c) throw new UserError('Kadraj yok');
  if (c.eval.violations.length && !acceptViolations) {
    throw new UserError('Bu kadraj korunan bir bölgeyi kesiyor. Kesilmeyi bilerek onaylamak için "Yine de onayla" seçin.', 409, { violations: c.eval.violations });
  }
  if (c.eval.upscale && !acceptUpscale) {
    throw new UserError(`Kaynak kırpımı ${c.eval.effective.join('×')} px; hedef için büyütme gerekir. Kaliteyi kabul ediyorsanız onaylayın.`, 409, { upscale: c.eval.upscale });
  }
  c.approved = true;
  c.approvedAt = nowIso();
  c.approvedViolations = c.eval.violations.length ? c.eval.violations : null;
  c.approvedUpscale = c.eval.upscale || null;
  c.status = 'approved';
  c.ready = true;
  app.save();
  return c;
}

export function resetCrop(app, a, formatKey) {
  const key = cropKeyFor(formatKey);
  delete a.crops[key];
  const c = ensureCrop(app, a, key, { force: true });
  app.save();
  return c;
}

/** Aynı seri grubundaki karelere ve aynı formatta yaklaşımı uygular; onaylı kareleri değiştirmez. */
export function propagateCrop(app, a, formatKey) {
  const key = cropKeyFor(formatKey);
  const src = a.crops[key];
  if (!src) throw new UserError('Önce bu karede kadraj belirleyin');
  const group = (app.db.projects[a.projectId].bursts || []).find((g) => g.ids.includes(a.id));
  if (!group) throw new UserError('Bu kare bir seri grubunda değil');
  const results = { applied: [], skippedApproved: [], review: [] };
  for (const id of group.ids) {
    if (id === a.id) continue;
    const b = app.db.assets[id];
    if (!b?.meta?.width) continue;
    const bc = b.crops[key];
    if (bc && (bc.approved || bc.source === 'manual')) {
      results.skippedApproved.push(id);
      continue;
    }
    const { W, H } = geometryOf(app, b);
    const px = toPixelCrop(src.rect, W, H, FORMATS[key].aspect);
    const c = {
      format: key,
      mode: src.mode,
      rect: pixelsToNorm(px, W, H),
      padColor: src.padColor,
      status: 'needs_review',
      method: 'yakin-kare',
      confidence: 0.5,
      reasons: ['Yakın kareden uygulandı — kutuları kontrol edin'],
      candidates: [],
      source: 'propagated',
      propagatedFrom: a.id,
      approved: false,
      version: (bc?.version || 0) + 1,
      sourceSig: sourceSignature(app, b),
      updatedAt: nowIso(),
    };
    b.crops[key] = c;
    refreshEval(b, c, W, H);
    // koruma alanı hâlâ içerideyse hazır sayılabilir, değilse onay listesine
    if (!c.eval.violations.length && !c.eval.upscale && (b.protects?.length || 0) > 0) {
      c.status = 'suggested';
      c.confidence = 0.7;
      c.reasons = ['Yakın kareden uygulandı; korunan alanlar içeride'];
      c.ready = isCropReady(c);
      results.applied.push(id);
    } else results.review.push(id);
  }
  app.save();
  return results;
}

// ---------------------------------------------------------------------------
// Çıktı üretimi (önbellekli, tekrarlı isteği tanır)
// ---------------------------------------------------------------------------
export function outputDescriptor(app, a, formatKey) {
  const p = app.db.projects[a.projectId];
  const key = cropKeyFor(formatKey);
  const c = a.crops[key];
  const procAsset = processingAsset(app, a);
  let source;
  let color = { mode: 'none' };
  let colorLabel = 'Renk uygulanmadı';
  let intermediate = null;
  const preset = p.presetId ? app.db.presets[p.presetId] : null;
  if (p.colorMode === 'adobe') {
    intermediate = currentIntermediate(app, a, preset);
    if (!intermediate) return { error: preset ? 'Adobe ara dosyası bekleniyor' : 'Preset seçilmedi', blocking: 'adobe' };
    source = { file: intermediate.file, kind: 'intermediate' };
    color = { mode: 'adobe' };
    colorLabel = `XMP uygulandı (Adobe): ${preset.name}`;
  } else if (p.colorMode === 'demo') {
    source = { file: procAsset.sourcePath, kind: procAsset.kind === 'raw' ? 'raw' : 'photo', orientation: procAsset.meta?.orientation };
    color = { mode: 'demo', params: preset?.settings || {} };
    colorLabel = `Demo renk yaklaşımı${preset ? ` (${preset.name})` : ''} — Adobe değil`;
  } else {
    // yalnız kadraj: RAW çiftinde işlenebilir JPEG kullanılır
    let use = procAsset;
    if (use.kind === 'raw') {
      const pair = pairOf(app, a);
      if (pair && pair.kind === 'photo') use = pair;
      else if (a.kind === 'photo') use = a;
    }
    source = { file: use.sourcePath, kind: use.kind === 'raw' ? 'raw' : 'photo', orientation: use.meta?.orientation };
  }
  const sig = {
    v: 2,
    src: source.kind === 'intermediate' ? intermediate.sha256 : processingAsset(app, a).sha256,
    file: source.file,
    rect: c?.rect,
    mode: c?.mode,
    pad: c?.padColor,
    fmt: formatKey,
    q: p.jpegQuality,
    color: color.mode,
    preset: color.mode !== 'none' ? preset?.sha256 || null : null,
    cr: app.settings.keepCopyright ? app.settings.copyrightText : null,
  };
  const outKey = crypto.createHash('sha1').update(JSON.stringify(sig)).digest('hex').slice(0, 20);
  return { source, color, colorLabel, intermediate, outKey, crop: c, preset, file: path.join(app.paths.outputs, a.projectId, `${outKey}.jpg`) };
}

export function currentIntermediate(app, a, preset) {
  if (!preset) return null;
  const list = a.intermediates || [];
  return list.find((i) => i.presetSha === preset.sha256 && i.status === 'matched') || null;
}

export async function renderAsset(app, a, formatKey) {
  const fmt = FORMATS[formatKey];
  const c = ensureCrop(app, a, formatKey);
  if (!c) throw new UserError('Kadraj yok');
  const d = outputDescriptor(app, a, formatKey);
  if (d.error) throw new UserError(d.error);
  const prev = a.outputs[formatKey];
  if (prev && prev.outKey === d.outKey && prev.verified?.ok && (await exists(prev.file))) {
    prev.reused = true;
    return prev;
  }
  await fsp.mkdir(path.dirname(d.file), { recursive: true });
  const p = app.db.projects[a.projectId];
  const out = await renderOutput({
    source: d.source,
    crop: { mode: c.mode, rect: c.rect, padColor: c.padColor },
    formatKey: cropKeyFor(formatKey) === 'feed' ? formatKey : formatKey,
    quality: p.jpegQuality,
    color: d.color,
    copyright: app.settings.keepCopyright && app.settings.copyrightText ? app.settings.copyrightText : null,
  });
  // Adobe ara dosyası kullanılıyorsa geometri eşleşmesini doğrula
  if (d.source.kind === 'intermediate') {
    const ratioSrc = a.meta.width / a.meta.height;
    const ratioInt = out.W / out.H;
    if (Math.abs(ratioSrc - ratioInt) / ratioSrc > 0.005) throw new UserError('Adobe ara dosyasının çerçevesi kaynakla uyuşmuyor — kırpma durduruldu');
  }
  const verified = await verifyJpeg(out.buffer, fmt.w, fmt.h);
  const tmp = d.file + '.tmp';
  await fsp.writeFile(tmp, out.buffer);
  await fsp.rename(tmp, d.file);
  const rec = {
    format: formatKey,
    outKey: d.outKey,
    file: d.file,
    bytes: out.buffer.length,
    width: verified.width,
    height: verified.height,
    verified,
    cropVersion: c.version,
    cropApproved: c.approved,
    colorMode: d.color.mode,
    colorLabel: d.colorLabel,
    presetId: d.preset?.id || null,
    presetSha: d.preset?.sha256 || null,
    intermediateId: d.intermediate?.id || null,
    sourceAssetId: a.id,
    sourceSha: processingAsset(app, a).sha256,
    effective: out.px ? [out.px.width, out.px.height] : null,
    createdAt: nowIso(),
    reused: false,
  };
  a.outputs[formatKey] = rec;
  app.save();
  return rec;
}

/** Hızlı önizleme (ekranda) — tam boy çıktı ile aynı kırpma hesabı, küçük ölçek. */
export async function renderPreview(app, a, formatKey, { scale = 0.4, rect = null, mode = null, padColor = null, color = null } = {}) {
  const c = ensureCrop(app, a, formatKey);
  const d = outputDescriptor(app, a, formatKey);
  let source = d.source;
  let colorOpt = d.color;
  if (d.error) {
    // ara dosya yokken önizleme: orijinalden, renk uygulanmadan
    const pa = processingAsset(app, a);
    source = { file: pa.sourcePath, kind: pa.kind === 'raw' ? 'raw' : 'photo', orientation: pa.meta?.orientation };
    colorOpt = { mode: 'none' };
  }
  if (color === 'none') colorOpt = { mode: 'none' };
  if (color === 'demo') colorOpt = { mode: 'demo', params: d.preset?.settings || {} };
  const out = await renderOutput({
    source,
    crop: { mode: mode || c.mode, rect: rect || c.rect, padColor: padColor || c.padColor },
    formatKey,
    quality: 80,
    color: colorOpt,
    preview: scale,
  });
  return out.buffer;
}

/** Küçük ve orta önizleme dosyaları — tam boy kod çözme yalnız ihtiyaç oldukça. */
export async function ensurePreview(app, a, size = 'preview') {
  const file = size === 'full' ? fullPath(app, a.id) : size === 'thumb' ? thumbPath(app, a.id) : previewPath(app, a.id);
  if (await exists(file)) return file;
  if (a.kind === 'video') {
    if (size === 'thumb') {
      await videoThumb(a.sourcePath, file, a.meta);
      return file;
    }
    throw new UserError('Video için büyük önizleme yok');
  }
  const src = a;
  if (!(await exists(src.sourcePath))) throw new UserError('Kaynak bulunamadı', 404);
  const { input, autoOrient } = await prepareInput({ file: src.sourcePath, kind: src.kind === 'raw' ? 'raw' : 'photo', orientation: src.meta?.orientation });
  await fsp.mkdir(path.dirname(file), { recursive: true });
  let img = sharp(input, { failOn: 'none' });
  if (autoOrient) img = img.rotate();
  if (size === 'thumb') img = img.resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true });
  else if (size === 'preview') img = img.resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true });
  await img.toColorspace('srgb').jpeg({ quality: size === 'full' ? 92 : 84 }).toFile(file + '.tmp');
  await fsp.rename(file + '.tmp', file);
  return file;
}

/** Kaynak erişilebilirliğini kontrol eder (disk çıkarıldıysa "Kaynak bulunamadı"). */
export async function checkSources(app, projectId) {
  let missing = 0;
  for (const a of projectAssets(app, projectId)) {
    const ok = await exists(a.sourcePath);
    const before = a.status;
    a.status = ok ? 'ok' : 'missing';
    if (!ok) missing++;
    if (before !== a.status) app.save();
  }
  return { missing };
}

/**
 * Kaynak klasörü yeniden bağlama. Kadrajlar, seçim ve notlar korunur.
 * Eşleme: eski kök altındaki göreli yol + boyut + SHA-256 (yanlış dosyayı bağlamamak için).
 */
export async function relinkSources(app, projectId, oldRoot, newRoot) {
  const list = projectAssets(app, projectId);
  const res = { relinked: 0, mismatched: 0, notFound: 0 };
  const oldAbs = path.resolve(oldRoot);
  const newAbs = path.resolve(newRoot);
  // yedek eşleme: yeni kökte ad+boyut dizini
  const index = new Map();
  const files = [];
  await walk(newAbs, files, { recursive: true });
  for (const f of files) if (!f.error) index.set(`${path.basename(f.path).toLowerCase()}|${f.size}`, f.path);
  for (const a of list) {
    if (a.status === 'ok' && (await exists(a.sourcePath))) continue;
    let cand = null;
    if (a.sourcePath.startsWith(oldAbs + path.sep)) {
      const rel = path.relative(oldAbs, a.sourcePath);
      const c = path.join(newAbs, rel);
      if (await exists(c)) cand = c;
    }
    if (!cand) cand = index.get(`${a.name.toLowerCase()}|${a.size}`) || null;
    if (!cand) {
      res.notFound++;
      continue;
    }
    const sha = await sha256File(cand);
    if (sha !== a.sha256) {
      res.mismatched++;
      continue;
    }
    a.sourcePath = cand;
    a.status = 'ok';
    res.relinked++;
  }
  const p = app.db.projects[projectId];
  p.sourcePaths = p.sourcePaths.map((s) => (s === oldAbs ? newAbs : s));
  for (const r of Object.values(app.db.sourceRoots)) if (r.path === oldAbs) r.path = newAbs;
  app.save();
  return res;
}

export function applyDemoSubjects(app, projectId) {
  for (const a of projectAssets(app, projectId)) {
    if (a.demoTruth?.direction) a.direction = a.demoTruth.direction;
  }
}

export function projectSearchText(p) {
  return foldTr([p.name, p.type, p.brand, p.brief, p.notes].join(' '));
}

export { RAW_EXT };
