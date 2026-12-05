// Yerel HTTP sunucusu. Yalnız 127.0.0.1'e bağlanır; Host başlığı ve SameSite=Strict çerez belirteci denetlenir.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { UserError, friendlyError, exists, statOrNull, uniqueTarget, nowIso, newId, stemOf } from './util.js';
import * as P from './projects.js';
import * as D from './delivery.js';
import * as T from './tasks.js';
import * as A from './archive.js';
import * as B from './backup.js';
import * as X from './xmp.js';
import * as AD from './adobe.js';
import * as V from './video.js';
import * as O from './overview.js';
import { contactSheetPdf, edlPdf } from './pdf.js';
import { FORMATS, cropKeyFor } from './crop.js';
import { templateFromProject } from './templates.js';
import { NAMING_RULE_TEXT, PATTERNS } from './naming.js';
import { APP_VERSION } from './app.js';
import { createDemo, simulateAdobe } from './demo.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, '..', 'public');
const NM = path.join(here, '..', 'node_modules');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ics': 'text/calendar; charset=utf-8',
  '.xmp': 'application/rdf+xml',
  '.woff2': 'font/woff2',
};

const VENDOR = {
  'preact.js': path.join(NM, 'preact', 'dist', 'preact.mjs'),
  'hooks.js': path.join(NM, 'preact', 'hooks', 'dist', 'hooks.mjs'),
  'htm.js': path.join(NM, 'htm', 'dist', 'htm.mjs'),
};

// --- görünümler ------------------------------------------------------------
export function assetView(app, a) {
  const p = app.db.projects[a.projectId];
  const pair = P.pairOf(app, a);
  const crops = {};
  for (const [k, c] of Object.entries(a.crops || {})) {
    crops[k] = { status: c.status, approved: c.approved, ready: c.ready, method: c.method, mode: c.mode, confidence: c.confidence, reasons: c.reasons, version: c.version, violations: c.eval?.violations?.length || 0, upscale: !!c.eval?.upscale, source: c.source };
  }
  const outputs = {};
  for (const [k, o] of Object.entries(a.outputs || {})) outputs[k] = { ok: o.verified?.ok, width: o.width, height: o.height, colorLabel: o.colorLabel, createdAt: o.createdAt };
  return {
    id: a.id,
    kind: a.kind,
    name: a.name,
    ext: a.ext,
    size: a.size,
    status: a.status,
    wrongExt: a.wrongExt,
    importIndex: a.importIndex,
    meta: {
      width: a.meta?.width ?? null,
      height: a.meta?.height ?? null,
      takenAt: a.meta?.takenAt ?? null,
      camera: a.meta?.camera ?? null,
      lens: a.meta?.lens ?? null,
      orientation: a.meta?.orientation ?? null,
      icc: a.meta?.icc ?? null,
      rawPreview: !!a.meta?.rawPreview,
      rawSize: a.meta?.rawSize ?? null,
      error: a.meta?.error ?? null,
      durationUs: a.meta?.durationUs ?? null,
      fps: a.meta?.fps ?? null,
      vfr: a.meta?.vfr ?? null,
      codec: a.meta?.codec ?? null,
      audio: a.meta?.audio ?? null,
      rotation: a.meta?.rotation ?? null,
      timecode: a.meta?.timecode ?? null,
      hdr: a.meta?.hdr ?? null,
      browserPlayable: a.meta?.browserPlayable ?? null,
      displayWidth: a.meta?.displayWidth ?? null,
      displayHeight: a.meta?.displayHeight ?? null,
      colorTransfer: a.meta?.colorTransfer ?? null,
      exposure: a.meta?.exposure ?? null,
    },
    dupOf: a.dupOf,
    pairId: a.pairId,
    pairRole: a.pairRole,
    pairName: pair?.name || null,
    hiddenInPair: a.hiddenInPair,
    processRole: a.processRole,
    flags: a.flags,
    qualityMethod: a.quality ? 'Sezgisel: küçük önizlemede parlaklık + Laplace varyansı (düşük güven)' : null,
    burstId: a.burstId,
    pick: a.pick,
    favorite: a.favorite,
    coverCandidate: a.coverCandidate,
    storyPick: a.storyPick,
    coverPick: !!a.coverPick,
    label: a.label,
    note: a.note,
    manualOrder: a.manualOrder,
    crops,
    outputs,
    protects: a.protects,
    subjects: a.subjects,
    detection: a.detection,
    direction: a.direction,
    hasDemoTruth: !!a.demoTruth,
    archiveObjectId: a.archiveObjectId,
    markers: a.markers || [],
    proxy: !!a.proxyFile,
    derivedFrom: a.derivedFrom || null,
    color: p ? AD.colorStatus(app, a, p) : null,
    intermediates: (a.intermediates || []).map((i) => ({ id: i.id, presetName: i.presetName, presetSha: i.presetSha, fileName: i.fileName, width: i.width, height: i.height, matchedAt: i.matchedAt, isDemo: i.isDemo })),
  };
}

function projectView(app, p) {
  const { undo, redo, ...rest } = p;
  return { ...rest, undoCount: undo.length, redoCount: redo.length };
}

function presetView(x) {
  const { content, ...rest } = x;
  return rest;
}

// --- yardımcılar -----------------------------------------------------------
async function readBody(req, limit = 20 * 1024 * 1024) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw new UserError('İstek çok büyük', 413);
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new UserError('Geçersiz JSON');
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

async function sendFile(req, res, file, { type, download = null, cache = 'no-cache' } = {}) {
  const st = await statOrNull(file);
  if (!st || !st.isFile()) throw new UserError('Dosya bulunamadı', 404);
  const ct = type || MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': ct, 'Cache-Control': cache, 'Accept-Ranges': 'bytes', 'Last-Modified': st.mtime.toUTCString() };
  if (download) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(download)}`;
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? Number(m[1]) : 0;
    let end = m && m[2] ? Number(m[2]) : st.size - 1;
    if (m && !m[1] && m[2]) {
      start = st.size - Number(m[2]);
      end = st.size - 1;
    }
    if (start >= st.size || end >= st.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {});
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  return pipeline(fs.createReadStream(file), res).catch(() => {});
}

function sendBuffer(res, buf, type, download = null) {
  const h = { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'no-store' };
  if (download) h['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(download)}`;
  res.writeHead(200, h);
  res.end(buf);
}

function asset(app, id) {
  const a = app.db.assets[id];
  if (!a) throw new UserError('Kare bulunamadı', 404);
  return a;
}
function project(app, id) {
  const p = app.db.projects[id];
  if (!p) throw new UserError('Proje bulunamadı', 404);
  return p;
}

function jobView(j) {
  if (!j) return null;
  const { _promise, ...rest } = j;
  return rest;
}

// --- rotalar ---------------------------------------------------------------
function routes(ctl) {
  const R = [];
  const add = (method, pattern, fn) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
    R.push({ method, re, keys, fn });
  };

  // genel
  add('GET', '/api/bootstrap', async ({ app }) => ({
    version: APP_VERSION,
    libraryDir: app.dir,
    settings: app.settings,
    templates: Object.values(app.db.templates),
    presets: Object.values(app.db.presets).map(presetView),
    projects: Object.values(app.db.projects).map((p) => ({ id: p.id, name: p.name, type: p.type, isDemo: p.isDemo, status: p.status })),
    formats: FORMATS,
    naming: { rule: NAMING_RULE_TEXT, patterns: PATTERNS },
    taskStatus: T.TASK_STATUS,
    priority: T.PRIORITY,
    ffmpeg: await V.ffmpegAvailable(),
    platform: { os: process.platform, arch: process.arch, node: process.version, hostname: 'yerel' },
    loadedFrom: app.store.loadedFrom,
    savedAt: app.store.lastSavedAt || app.db.savedAt,
  }));
  add('PATCH', '/api/settings', async ({ app, body }) => {
    const allowed = ['timezone', 'outputDir', 'demoHidden', 'onboardingDone', 'personDetection', 'copyrightText', 'keepCopyright'];
    if (body.timezone) {
      try {
        new Intl.DateTimeFormat('tr-TR', { timeZone: body.timezone });
      } catch {
        throw new UserError('Geçersiz saat dilimi');
      }
    }
    for (const k of allowed) if (body[k] !== undefined) app.settings[k] = body[k];
    app.save();
    return app.settings;
  });
  add('GET', '/api/today', ({ app }) => O.today(app));
  add('GET', '/api/search', ({ app, query }) => O.globalSearch(app, query.q, query.tur || null));
  add('GET', '/api/storage', ({ app }) => O.storageSummary(app));
  add('POST', '/api/storage/clear-cache', async ({ app }) => {
    // yalnız yeniden üretilebilir önizleme önbelleği; orijinal, arşiv ve teslimlere dokunmaz
    for (const d of [app.paths.thumbs, app.paths.previews, app.paths.full, path.join(app.paths.cache, 'arsiv')]) {
      await fsp.rm(d, { recursive: true, force: true });
      await fsp.mkdir(d, { recursive: true });
    }
    await fsp.rm(app.paths.temp, { recursive: true, force: true });
    await fsp.mkdir(app.paths.temp, { recursive: true });
    return { ok: true };
  });
  add('POST', '/api/save', ({ app }) => {
    app.store.saveNow();
    return { savedAt: app.store.lastSavedAt };
  });

  // dosya sistemi gezgini (yalnız klasör adları ve medya sayıları — dosya içeriği okunmaz)
  add('GET', '/api/fs/list', async ({ query }) => {
    const home = os.homedir();
    let dir = query.path ? path.resolve(query.path) : home;
    const st = await statOrNull(dir);
    if (!st || !st.isDirectory()) throw new UserError('Klasör bulunamadı', 404);
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      throw new UserError('Klasör okunamadı (izin yok)', 403);
    }
    const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => ({ name: e.name, path: path.join(dir, e.name) }));
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
    const files = entries.filter((e) => e.isFile() && !e.name.startsWith('.'));
    const counts = { photo: 0, raw: 0, video: 0, other: 0, xmp: 0 };
    for (const f of files) {
      const ext = path.extname(f.name).toLowerCase();
      if (/\.(jpe?g|png|tiff?|heic|webp)$/.test(ext)) counts.photo++;
      else if (/\.(arw|cr2|cr3|nef|raf|dng|orf|rw2)$/.test(ext)) counts.raw++;
      else if (/\.(mp4|mov|m4v)$/.test(ext)) counts.video++;
      else if (ext === '.xmp') counts.xmp++;
      else counts.other++;
    }
    const roots = [{ name: 'Ev klasörü', path: home }];
    for (const r of ['/Volumes', '/media', '/mnt', path.join('/media', os.userInfo().username)]) if (await exists(r)) roots.push({ name: r, path: r });
    if (process.platform === 'win32') for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') if (await exists(`${l}:\\`)) roots.push({ name: `${l}:`, path: `${l}:\\` });
    const xmpFiles = files.filter((f) => /\.xmp$/i.test(f.name)).map((f) => ({ name: f.name, path: path.join(dir, f.name) }));
    return { path: dir, parent: path.dirname(dir) !== dir ? path.dirname(dir) : null, dirs, counts, roots, xmpFiles };
  });

  // iş kuyruğu
  add('GET', '/api/jobs', ({ app, query }) => Object.values(app.db.jobs).filter((j) => !query.projectId || j.projectId === query.projectId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 50).map(jobView));
  add('GET', '/api/jobs/:id', ({ app, params }) => jobView(app.db.jobs[params.id]) || Promise.reject(new UserError('İş bulunamadı', 404)));
  add('POST', '/api/jobs/:id/cancel', ({ app, params }) => ({ cancelled: app.cancelJob(params.id) }));
  add('POST', '/api/jobs/:id/retry', ({ app, params }) => {
    const j = app.db.jobs[params.id];
    if (!j) throw new UserError('İş bulunamadı', 404);
    if (j.type === 'import') return jobView(P.importPaths(app, j.projectId, j.params.paths, { recursive: j.params.recursive }));
    if (j.type === 'archive') return jobView(A.retryIncomplete(app));
    if (j.type === 'package') return jobView(D.buildPackage(app, j.projectId, j.params));
    throw new UserError('Bu iş türü yeniden çalıştırılamaz; işlemi ilgili ekrandan başlatın');
  });

  // şablonlar
  add('POST', '/api/templates', ({ app, body }) => {
    let t;
    if (body.fromProjectId) t = templateFromProject(project(app, body.fromProjectId), body.name || 'Yeni şablon');
    else if (body.fromTemplateId) {
      const src = app.db.templates[body.fromTemplateId];
      if (!src) throw new UserError('Şablon bulunamadı', 404);
      t = { ...structuredClone(src), id: newId('tpl_'), builtIn: false, builtinKey: null, name: body.name || `${src.name} (kopya)`, createdAt: nowIso() };
    } else throw new UserError('Kaynak şablon veya proje gerekli');
    app.db.templates[t.id] = t;
    app.save();
    return t;
  });
  add('PATCH', '/api/templates/:id', ({ app, params, body }) => {
    const t = app.db.templates[params.id];
    if (!t) throw new UserError('Şablon bulunamadı', 404);
    for (const k of ['name', 'type', 'naming', 'jpegQuality', 'targets', 'colorMode', 'defaultPresetId', 'guides', 'videoCategories', 'sourcePath', 'tasks']) if (body[k] !== undefined) t[k] = body[k];
    app.save();
    return t;
  });
  add('DELETE', '/api/templates/:id', ({ app, params }) => {
    const t = app.db.templates[params.id];
    if (!t) throw new UserError('Şablon bulunamadı', 404);
    if (t.builtIn) throw new UserError('Hazır şablon silinemez; kopyalayıp düzenleyin');
    delete app.db.templates[params.id];
    app.save();
    return { ok: true };
  });

  // projeler
  add('GET', '/api/projects', async ({ app }) => {
    const out = [];
    for (const p of Object.values(app.db.projects)) if (!(app.settings.demoHidden && p.isDemo)) out.push(await O.projectSummary(app, p));
    return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  });
  add('POST', '/api/projects', ({ app, body }) => projectView(app, P.createProject(app, body)));
  add('GET', '/api/projects/:id', async ({ app, params }) => {
    const p = project(app, params.id);
    p.lastOpenedAt = nowIso();
    app.settings.lastProjectId = p.id;
    app.save();
    const assets = P.sortAssets(P.projectAssets(app, p.id), p.sortMode || 'time').map((a) => assetView(app, a));
    return {
      project: projectView(app, p),
      assets,
      presets: Object.values(app.db.presets).map(presetView),
      deliveries: Object.values(app.db.deliveries).filter((d) => d.projectId === p.id).sort((a, b) => b.version - a.version).map((d) => ({ ...O.pickDelivery(d), members: d.members.map((m) => ({ name: m.name, assetId: m.assetId, format: m.format })), excluded: d.excluded, changed: d.changed, staleReason: d.staleReason, file: d.file, presetName: d.presetName, reused: d.reused })),
      tasks: T.listTasks(app).filter((t) => t.projectId === p.id),
      revisions: Object.values(app.db.revisions).filter((r) => r.projectId === p.id),
      adobeJobs: Object.values(app.db.adobeJobs).filter((j) => j.projectId === p.id),
      shotlist: Object.values(app.db.shotlist).filter((s) => s.projectId === p.id).sort((a, b) => a.order - b.order),
      archiveLinks: Object.values(app.db.archiveLinks).filter((l) => l.kind === 'project' && l.targetId === p.id).length,
    };
  });
  add('PATCH', '/api/projects/:id', ({ app, params, body }) => {
    const p = project(app, params.id);
    for (const k of ['name', 'type', 'brand', 'eventDate', 'dueDate', 'brief', 'notes', 'status', 'targets', 'naming', 'jpegQuality', 'guides', 'videoCategories', 'sortMode', 'selectionOrder', 'carousels', 'activeCarouselId', 'edl']) if (body[k] !== undefined) p[k] = body[k];
    if (body.colorMode && ['adobe', 'crop_only', 'demo'].includes(body.colorMode)) p.colorMode = body.colorMode;
    if (body.burst) {
      p.burst = { ...p.burst, ...body.burst };
      P.computeBursts(app, p.id);
    }
    if (body.name !== undefined && !String(body.name).trim()) throw new UserError('Proje adı boş olamaz');
    p.updatedAt = nowIso();
    app.save();
    return projectView(app, p);
  });
  add('POST', '/api/projects/:id/import', ({ app, params, body }) => jobView(P.importPaths(app, params.id, body.paths, { recursive: body.recursive !== false })));
  add('POST', '/api/projects/:id/upload', async ({ app, params, query, req }) => {
    const p = project(app, params.id);
    const name = path.basename(String(query.name || 'dosya'));
    if (!name || name.startsWith('.')) throw new UserError('Geçersiz dosya adı');
    const dir = path.join(app.paths.uploads, p.id, query.batch ? String(query.batch).replace(/[^a-z0-9_-]/gi, '') : 'genel');
    await fsp.mkdir(dir, { recursive: true });
    const target = await uniqueTarget(dir, name);
    await pipeline(req, fs.createWriteStream(target + '.part'));
    await fsp.rename(target + '.part', target);
    if (query.lastModified) {
      const t = new Date(Number(query.lastModified));
      if (!isNaN(t)) await fsp.utimes(target, t, t);
    }
    return { path: target, dir };
  });
  add('POST', '/api/projects/:id/check-sources', ({ app, params }) => P.checkSources(app, params.id));
  add('POST', '/api/projects/:id/relink', ({ app, params, body }) => P.relinkSources(app, params.id, body.oldRoot, body.newRoot));
  add('POST', '/api/projects/:id/selection', ({ app, params, body }) => P.applySelection(app, params.id, body.ids || [], body.patch || {}));
  add('POST', '/api/projects/:id/undo', ({ app, params }) => P.undoSelection(app, params.id, 'undo'));
  add('POST', '/api/projects/:id/redo', ({ app, params }) => P.undoSelection(app, params.id, 'redo'));
  add('POST', '/api/projects/:id/bursts', ({ app, params, body }) => {
    const p = project(app, params.id);
    if (body.split) p.burst.splits = [...new Set([...p.burst.splits, body.split])];
    if (body.unsplit) p.burst.splits = p.burst.splits.filter((x) => x !== body.unsplit);
    if (body.merge) p.burst.merges.push(body.merge);
    if (body.similarity != null) p.burst.similarity = Number(body.similarity);
    if (body.gapSec != null) p.burst.gapSec = Number(body.gapSec);
    if (body.reset) p.burst = { ...p.burst, splits: [], merges: [] };
    const g = P.computeBursts(app, p.id);
    app.save();
    return g;
  });
  add('POST', '/api/projects/:id/dedupe-preview', ({ app, params }) => {
    const list = P.projectAssets(app, params.id).filter((a) => a.dupOf);
    return list.map((a) => ({ id: a.id, name: a.name, dupOfName: app.db.assets[a.dupOf]?.name, pick: a.pick }));
  });
  add('POST', '/api/projects/:id/preset', ({ app, params, body }) => projectView(app, AD.setProjectPreset(app, params.id, body.presetId || null)));
  add('POST', '/api/projects/:id/color-approve', ({ app, params, body }) => {
    const p = project(app, params.id);
    const preset = p.presetId ? app.db.presets[p.presetId] : null;
    if (!preset) throw new UserError('Preset seçilmedi');
    if (body.revoke) p.colorApproval = null;
    else p.colorApproval = { presetSha: preset.sha256, at: nowIso(), sampleIds: body.sampleIds || [] };
    app.save();
    return projectView(app, p);
  });
  add('POST', '/api/projects/:id/adobe-job', async ({ app, params, body }) => AD.createAdobeJob(app, params.id, body.assetIds || []));
  add('POST', '/api/adobe-jobs/:id/scan', ({ app, params, body }) => AD.scanAdobeJob(app, params.id, body.dir || null));
  add('POST', '/api/adobe-jobs/:id/simulate', async ({ app, params }) => simulateAdobe(app, params.id));
  add('POST', '/api/projects/:id/template', ({ app, params, body }) => {
    const t = templateFromProject(project(app, params.id), body.name || 'Yeni şablon');
    app.db.templates[t.id] = t;
    app.save();
    return t;
  });
  add('POST', '/api/projects/:id/from-template', ({ app, params, body }) => {
    // aynı ayarlarla yeni teslim — medya, kişi onayı ve teslim notu taşınmaz
    const src = project(app, params.id);
    const t = templateFromProject(src, `${src.name} ayarları`);
    t.id = '__gecici__';
    app.db.templates[t.id] = t;
    try {
      const p = P.createProject(app, { name: body.name || `${src.name} (yeni)`, templateId: t.id, eventDate: body.eventDate || null });
      p.templateName = src.templateName || src.name;
      p.colorMode = src.colorMode;
      return projectView(app, p);
    } finally {
      delete app.db.templates['__gecici__'];
      app.save();
    }
  });
  add('DELETE', '/api/projects/:id', ({ app, params }) => {
    const p = project(app, params.id);
    // yalnız katalog kaydı; kaynak dosyalar ve arşiv silinmez
    for (const a of P.projectAssets(app, p.id)) delete app.db.assets[a.id];
    for (const t of Object.values(app.db.tasks)) if (t.projectId === p.id) t.projectId = null;
    delete app.db.projects[p.id];
    if (app.settings.lastProjectId === p.id) app.settings.lastProjectId = null;
    app.save();
    return { ok: true };
  });

  // kareler
  add('GET', '/api/assets/:id', ({ app, params }) => assetView(app, asset(app, params.id)));
  add('PATCH', '/api/assets/:id', ({ app, params, body }) => {
    const a = asset(app, params.id);
    for (const k of ['note', 'label', 'manualOrder', 'direction', 'coverPick', 'storyPick', 'coverCandidate', 'processRole']) if (body[k] !== undefined) a[k] = body[k];
    if (body.processRole) for (const c of Object.values(a.crops)) P.ensureCrop(app, a, c.format);
    if (body.protects !== undefined) {
      a.protects = body.protects;
      a.protectsTouched = true;
      for (const c of Object.values(a.crops)) P.ensureCrop(app, a, c.format);
    }
    if (body.subjects !== undefined) {
      a.subjects = [...(a.subjects || []).filter((s) => s.source !== 'manual'), ...body.subjects.map((s) => ({ ...s, source: 'manual', score: 0.9 }))];
      // kullanıcı onaylı kadrajlar korunur; diğerleri yeni hedefle önerilir
      for (const [k, c] of Object.entries(a.crops)) if (!c.approved && c.source !== 'manual') delete a.crops[k];
    }
    if (body.detection) {
      a.detection = body.detection.detection;
      a.subjects = [...(a.subjects || []).filter((s) => s.source !== 'detector'), ...(body.detection.subjects || []).map((s, i) => ({ id: 'det' + i, ...s, source: 'detector' }))];
      for (const [k, c] of Object.entries(a.crops)) if (!c.approved && c.source !== 'manual') delete a.crops[k];
    }
    if (body.targetSubjectId !== undefined) {
      a.targetSubjectId = body.targetSubjectId;
      for (const [k, c] of Object.entries(a.crops)) if (!c.approved && c.source !== 'manual') delete a.crops[k];
    }
    app.save();
    return assetView(app, a);
  });
  add('GET', '/api/assets/:id/thumb', async ({ app, params, req, res }) => sendFile(req, res, await P.ensurePreview(app, asset(app, params.id), 'thumb'), { cache: 'private, max-age=3600' }));
  add('GET', '/api/assets/:id/preview', async ({ app, params, req, res }) => sendFile(req, res, await P.ensurePreview(app, asset(app, params.id), 'preview'), { cache: 'private, max-age=3600' }));
  add('GET', '/api/assets/:id/full', async ({ app, params, req, res }) => sendFile(req, res, await P.ensurePreview(app, asset(app, params.id), 'full'), { cache: 'private, max-age=3600' }));
  add('GET', '/api/assets/:id/original', async ({ app, params, req, res, query }) => {
    const a = asset(app, params.id);
    if (!(await exists(a.sourcePath))) throw new UserError('Kaynak bulunamadı — disk bağlı mı?', 404);
    return sendFile(req, res, a.sourcePath, { download: query.indir ? a.name : null });
  });
  add('GET', '/api/assets/:id/video', async ({ app, params, req, res }) => {
    const a = asset(app, params.id);
    const f = a.proxyFile && (await exists(a.proxyFile)) ? a.proxyFile : a.sourcePath;
    return sendFile(req, res, f, { type: a.proxyFile ? 'video/mp4' : MIME[a.ext] || 'video/mp4' });
  });
  add('GET', '/api/assets/:id/location', ({ app, params }) => {
    const a = asset(app, params.id);
    return { path: a.sourcePath, dir: path.dirname(a.sourcePath), status: a.status };
  });
  add('POST', '/api/assets/:id/reveal', async ({ app, params }) => {
    const a = asset(app, params.id);
    return revealInOs(a.sourcePath);
  });
  add('GET', '/api/assets/:id/crop/:format', ({ app, params }) => {
    const a = asset(app, params.id);
    const c = P.ensureCrop(app, a, params.format);
    app.save();
    return { crop: c, W: a.meta.width, H: a.meta.height, format: FORMATS[params.format], protects: a.protects, subjects: a.subjects, demoProtects: (a.demoTruth?.protects || []).length && !a.protectsTouched ? a.demoTruth.protects : [], demoSubjects: a.demoTruth?.subjects || [] };
  });
  add('PUT', '/api/assets/:id/crop/:format', ({ app, params, body }) => P.updateCrop(app, asset(app, params.id), params.format, body));
  add('POST', '/api/assets/:id/crop/:format/approve', ({ app, params, body }) => P.approveCrop(app, asset(app, params.id), params.format, body));
  add('POST', '/api/assets/:id/crop/:format/reset', ({ app, params }) => P.resetCrop(app, asset(app, params.id), params.format));
  add('POST', '/api/assets/:id/crop/:format/propagate', ({ app, params }) => P.propagateCrop(app, asset(app, params.id), params.format));
  add('GET', '/api/assets/:id/render/:format', async ({ app, params, query, res }) => {
    const a = asset(app, params.id);
    const scale = Math.min(1, Math.max(0.1, Number(query.olcek) || 0.4));
    const buf = await P.renderPreview(app, a, params.format, { scale, color: query.renk || null });
    sendBuffer(res, buf, 'image/jpeg');
  });
  add('POST', '/api/assets/:id/output/:format', async ({ app, params }) => P.renderAsset(app, asset(app, params.id), params.format));
  add('GET', '/api/assets/:id/output/:format', async ({ app, params, req, res }) => {
    const o = asset(app, params.id).outputs?.[params.format];
    if (!o) throw new UserError('Çıktı yok', 404);
    return sendFile(req, res, o.file);
  });
  add('GET', '/api/assets/:id/before-after', async ({ app, params, query, res }) => {
    // önce: orijinal (renk yok) · sonra: Adobe ara dosyası (varsa) yoksa Demo yaklaşımı — aynı kadraj
    const a = asset(app, params.id);
    const side = query.taraf === 'sonra' ? 'sonra' : 'once';
    const p = app.db.projects[a.projectId];
    const preset = p.presetId ? app.db.presets[p.presetId] : null;
    let buf;
    if (side === 'once') buf = await P.renderPreview(app, a, query.format || 'feed', { scale: 0.5, color: 'none' });
    else {
      const inter = P.currentIntermediate(app, a, preset);
      if (inter) {
        const saved = p.colorMode;
        p.colorMode = 'adobe';
        try {
          buf = await P.renderPreview(app, a, query.format || 'feed', { scale: 0.5 });
        } finally {
          p.colorMode = saved;
        }
        res.setHeader('X-Renk-Durumu', 'adobe');
      } else {
        buf = await P.renderPreview(app, a, query.format || 'feed', { scale: 0.5, color: 'demo' });
        res.setHeader('X-Renk-Durumu', 'demo');
      }
    }
    sendBuffer(res, buf, 'image/jpeg');
  });
  add('POST', '/api/assets/:id/markers', ({ app, params, body }) => {
    const a = asset(app, params.id);
    if (a.kind !== 'video') throw new UserError('İşaret yalnız videoda');
    const m = V.newMarker(a, body);
    a.markers = [...(a.markers || []), m];
    app.save();
    return m;
  });
  add('PATCH', '/api/assets/:id/markers/:mid', ({ app, params, body }) => {
    const a = asset(app, params.id);
    const m = (a.markers || []).find((x) => x.id === params.mid);
    if (!m) throw new UserError('İşaret bulunamadı', 404);
    const next = { ...m, ...body };
    const v = V.validateMarker(a.meta, next);
    Object.assign(m, body, v, { kind: v.outUs == null ? 'an' : 'aralik' });
    app.save();
    return m;
  });
  add('DELETE', '/api/assets/:id/markers/:mid', ({ app, params }) => {
    const a = asset(app, params.id);
    a.markers = (a.markers || []).filter((x) => x.id !== params.mid);
    const p = app.db.projects[a.projectId];
    p.edl = (p.edl || []).filter((x) => x !== params.mid);
    app.save();
    return { ok: true };
  });
  add('POST', '/api/assets/:id/proxy', async ({ app, params }) => {
    const a = asset(app, params.id);
    const out = path.join(app.paths.proxies, `${a.id}_${a.sha256.slice(0, 8)}.mp4`);
    await V.makeProxy(a.sourcePath, out);
    a.proxyFile = out;
    a.proxyFor = a.sha256;
    app.save();
    return { ok: true };
  });
  add('POST', '/api/assets/:id/grab-frame', async ({ app, params, body }) => {
    // videoda durulan gerçek kare → kapak adayı (yeni proje karesi, videoya bağlı)
    const a = asset(app, params.id);
    const us = Math.round(Number(body.us));
    V.validateMarker(a.meta, { inUs: us });
    const out = path.join(app.paths.uploads, a.projectId, 'kareler', `${stemOf(a.name)}_${V.formatTime(us).replace(/[:.]/g, '-')}.jpg`);
    await V.grabFrame(a.sourcePath, us, out);
    const job = P.importPaths(app, a.projectId, [out], { recursive: false });
    await job._promise;
    const created = Object.values(app.db.assets).find((x) => x.sourcePath === out);
    if (created) {
      created.derivedFrom = { assetId: a.id, us, name: a.name };
      created.coverCandidate = true;
      app.save();
    }
    return created ? assetView(app, created) : null;
  });
  add('POST', '/api/assets/:id/export-vertical', async ({ app, params, body }) => {
    const a = asset(app, params.id);
    const m = (a.markers || []).find((x) => x.id === body.markerId);
    if (!m) throw new UserError('İşaret bulunamadı');
    const out = path.join(app.paths.exports, 'dikey', `${stemOf(a.name)}_${m.id.slice(-6)}_1080x1920.mp4`);
    const r = await V.exportVertical(a.sourcePath, out, { inUs: m.inUs, outUs: m.outUs, centerX: body.centerX ?? 0.5 }, a.meta);
    return { ...r, file: out };
  });

  // teslim
  add('GET', '/api/projects/:id/check', ({ app, params, query }) => D.deliveryCheck(app, params.id, { deep: !!query.derin }));
  add('POST', '/api/projects/:id/names', ({ app, params, body }) => {
    const p = project(app, params.id);
    const { rows } = D.deliveryItems(app, p.id);
    const naming = body.naming ? { ...p.naming, ...body.naming } : p.naming;
    const plan = D.namePlan(app, { ...p, naming }, rows.map((r) => ({ assetId: r.asset.id, originalName: r.asset.name, format: r.format })));
    return { items: plan.items.map((it) => ({ ...it, folder: FORMATS[it.format].folder })), conflicts: plan.conflicts, rule: NAMING_RULE_TEXT };
  });
  add('POST', '/api/projects/:id/package', ({ app, params, body }) => jobView(D.buildPackage(app, params.id, body)));
  add('GET', '/api/deliveries/:id/download', async ({ app, params, req, res }) => {
    const d = app.db.deliveries[params.id];
    if (!d) throw new UserError('Teslim bulunamadı', 404);
    if (!(await exists(d.file))) throw new UserError('ZIP bu konumda yok — taşındıysa yeni konumu gösterin', 404);
    return sendFile(req, res, d.file, { download: d.zipName });
  });
  add('GET', '/api/deliveries/:id/mapping', async ({ app, params, req, res }) => {
    const d = app.db.deliveries[params.id];
    if (!d) throw new UserError('Teslim bulunamadı', 404);
    return sendFile(req, res, d.file.replace(/\.zip$/, '.eslesme.csv'), { download: d.zipName.replace(/\.zip$/, '_IC_ESLESME.csv') });
  });
  add('POST', '/api/deliveries/:id/verify', ({ app, params, body }) => D.reverifyDelivery(app, params.id, body.path || null));
  add('POST', '/api/deliveries/:id/restore', ({ app, params }) => D.restoreFromDelivery(app, params.id));
  add('POST', '/api/projects/:id/contact-sheet', async ({ app, params, body, res }) => {
    const p = project(app, params.id);
    const buf = await contactSheetPdf(app, p, body);
    sendBuffer(res, buf, 'application/pdf', `${(p.naming.eventCode || 'SECKI').replace(/[^\w-]/g, '_')}_secki.pdf`);
  });
  add('GET', '/api/projects/:id/edl.csv', ({ app, params, res }) => {
    const p = project(app, params.id);
    sendBuffer(res, Buffer.from(V.edlCsv(V.edlRows(app, p)), 'utf8'), 'text/csv; charset=utf-8', 'Premiere_kurgu_referansi.csv');
  });
  add('GET', '/api/projects/:id/edl.md', ({ app, params, res }) => {
    const p = project(app, params.id);
    sendBuffer(res, Buffer.from(V.edlMarkdown(p, V.edlRows(app, p)), 'utf8'), 'text/markdown; charset=utf-8', 'kurgu_listesi.md');
  });
  add('GET', '/api/projects/:id/edl.pdf', async ({ app, params, res }) => {
    const p = project(app, params.id);
    sendBuffer(res, await edlPdf(app, p), 'application/pdf', 'kurgu_listesi.pdf');
  });
  add('GET', '/api/projects/:id/settings.json', ({ app, params, res }) => {
    const p = project(app, params.id);
    const out = { app: 'CEKIM ALANI', kind: 'proje-ayarlari', exportedAt: nowIso(), name: p.name, type: p.type, naming: p.naming, jpegQuality: p.jpegQuality, targets: p.targets, colorMode: p.colorMode, preset: p.presetId ? presetView(app.db.presets[p.presetId]) : null, guides: p.guides, videoCategories: p.videoCategories };
    sendBuffer(res, Buffer.from(JSON.stringify(out, null, 2)), 'application/json', `${p.naming.eventCode || 'proje'}_ayarlar.json`);
  });
  add('GET', '/api/projects/:id/archive.zip', async ({ app, params, res }) => {
    // proje arşivi (iç kullanım): katalog kaydı + eşleme tabloları. Orijinaller teslim ZIP'ine girmez.
    const p = project(app, params.id);
    const { writeZip } = await import('./zip.js');
    const tmp = path.join(app.paths.temp, `proje_${p.id}_${Date.now()}.zip`);
    const assets = P.projectAssets(app, p.id);
    const entries = [{ name: 'proje.json', buffer: Buffer.from(JSON.stringify({ project: projectView(app, p), assets, tasks: T.listTasks(app).filter((t) => t.projectId === p.id), deliveries: Object.values(app.db.deliveries).filter((d) => d.projectId === p.id) }, null, 2)) }];
    for (const d of Object.values(app.db.deliveries).filter((d) => d.projectId === p.id)) {
      const csv = d.file.replace(/\.zip$/, '.eslesme.csv');
      if (await exists(csv)) entries.push({ name: `eslesme/${path.basename(csv)}`, file: csv });
    }
    await writeZip(tmp, entries);
    const buf = await fsp.readFile(tmp);
    await fsp.rm(tmp, { force: true });
    sendBuffer(res, buf, 'application/zip', `${p.naming.eventCode || 'proje'}_PROJE_ARSIVI_ic.zip`);
  });
  add('POST', '/api/revisions', ({ app, body }) => D.addRevision(app, body));
  add('PATCH', '/api/revisions/:id', ({ app, params, body }) => D.setRevisionStatus(app, params.id, body.status));

  // saha planı
  add('POST', '/api/projects/:id/shotlist', ({ app, params, body }) => {
    project(app, params.id);
    if (!body.title?.trim()) throw new UserError('Çekim kartı başlığı boş');
    const id = newId('sht_');
    const order = Object.values(app.db.shotlist).filter((s) => s.projectId === params.id).length;
    app.db.shotlist[id] = { id, projectId: params.id, title: body.title.trim(), priority: body.priority || 'normal', kind: body.kind || 'foto', location: body.location || '', done: false, assetIds: [], order };
    app.save();
    return app.db.shotlist[id];
  });
  add('PATCH', '/api/shotlist/:id', ({ app, params, body }) => {
    const s = app.db.shotlist[params.id];
    if (!s) throw new UserError('Kart bulunamadı', 404);
    for (const k of ['title', 'priority', 'kind', 'location', 'done', 'assetIds', 'order']) if (body[k] !== undefined) s[k] = body[k];
    app.save();
    return s;
  });
  add('DELETE', '/api/shotlist/:id', ({ app, params }) => {
    delete app.db.shotlist[params.id];
    app.save();
    return { ok: true };
  });

  // görevler
  add('GET', '/api/tasks', ({ app }) => T.listTasks(app));
  add('POST', '/api/tasks', ({ app, body }) => T.createTask(app, body));
  add('PATCH', '/api/tasks/:id', ({ app, params, body }) => T.updateTask(app, params.id, body));
  add('DELETE', '/api/tasks/:id', ({ app, params }) => T.deleteTask(app, params.id));
  add('POST', '/api/tasks/reorder', ({ app, body }) => T.reorderTasks(app, body.ids || []));
  add('POST', '/api/tasks/bulk', ({ app, body }) => T.bulkTasks(app, body.ids || [], body.patch || {}));
  add('GET', '/api/tasks.ics', ({ app, query, res }) => {
    let list = T.listTasks(app).filter((t) => t.dueDate);
    if (query.id) list = list.filter((t) => t.id === query.id);
    if (query.hafta) {
      const start = query.hafta;
      const end = T.addDays(start, 6);
      list = list.filter((t) => t.dueDate >= start && t.dueDate <= end);
    }
    sendBuffer(res, Buffer.from(T.tasksToIcs(list, app.settings.timezone)), 'text/calendar; charset=utf-8', 'cekim-alani.ics');
  });

  // XMP preset kütüphanesi
  add('GET', '/api/presets', ({ app }) => Object.values(app.db.presets).map(presetView));
  add('POST', '/api/presets', async ({ app, body }) => {
    let content = body.content;
    let fileName = body.fileName;
    if (body.path) {
      const st = await statOrNull(body.path);
      if (!st?.isFile()) throw new UserError('XMP dosyası bulunamadı');
      if (st.size > 5e6) throw new UserError('XMP dosyası çok büyük');
      content = await fsp.readFile(body.path);
      fileName = path.basename(body.path);
    }
    return presetView(X.addPreset(app, { fileName, content }));
  });
  add('POST', '/api/presets/:id/color-only', ({ app, params }) => presetView(X.colorOnlyVariant(app, params.id)));
  add('DELETE', '/api/presets/:id', ({ app, params }) => {
    if (Object.values(app.db.projects).some((p) => p.presetId === params.id)) throw new UserError('Bu preset bir projede kullanılıyor');
    delete app.db.presets[params.id];
    app.save();
    return { ok: true };
  });

  // arşiv
  add('GET', '/api/archive/status', ({ app }) => A.archiveStatus(app));
  add('POST', '/api/archive/root', ({ app, body }) => A.setArchiveRoot(app, body.path, { label: body.label }));
  add('POST', '/api/archive/reconnect', ({ app, body }) => A.reconnectArchive(app, body.path));
  add('POST', '/api/archive/preflight', async ({ app, body }) => {
    let files = [];
    if (body.assetIds) files = body.assetIds.map((id) => app.db.assets[id]).filter(Boolean).map((a) => ({ path: a.sourcePath, size: a.size, sha256: a.sha256 }));
    if (body.paths) files = files.concat(await A.listFiles(body.paths));
    return A.preflight(app, files);
  });
  add('POST', '/api/archive/add', async ({ app, body }) => {
    let items = [];
    if (body.assetIds) items = body.assetIds.map((id) => app.db.assets[id]).filter(Boolean).map((a) => ({ path: a.sourcePath, assetId: a.id, sha256: a.sha256 }));
    if (body.paths) items = items.concat((await A.listFiles(body.paths)).map((f) => ({ path: f.path })));
    if (!items.length) throw new UserError('Arşive eklenecek dosya yok');
    return jobView(A.addToArchive(app, items, { mode: body.mode === 'reference' ? 'reference' : 'copy', projectId: body.projectId || null, collectionId: body.collectionId || null, tags: body.tags || [], event: body.event || '' }));
  });
  add('POST', '/api/archive/retry', ({ app }) => jobView(A.retryIncomplete(app)));
  add('POST', '/api/archive/verify', ({ app }) => jobView(A.verifyArchive(app)));
  add('GET', '/api/archive/search', ({ app, query }) => {
    const list = A.searchArchive(app, query);
    const limit = Math.min(1000, Number(query.limit) || 400);
    return { total: list.length, items: list.slice(0, limit) };
  });
  add('GET', '/api/archive/:id', ({ app, params }) => {
    const o = app.db.archive[params.id];
    if (!o) throw new UserError('Arşiv öğesi bulunamadı', 404);
    const usage = A.usageMap(app).get(o.id) || [];
    const links = Object.values(app.db.archiveLinks).filter((l) => l.objectId === o.id).map((l) => ({ ...l, targetName: l.kind === 'project' ? app.db.projects[l.targetId]?.name : app.db.collections[l.targetId]?.name }));
    const collections = Object.values(app.db.collections).filter((c) => c.items.includes(o.id)).map((c) => ({ id: c.id, name: c.name }));
    const assets = Object.values(app.db.assets).filter((a) => a.archiveObjectId === o.id || a.sha256 === o.sha256).map((a) => ({ id: a.id, projectId: a.projectId, projectName: app.db.projects[a.projectId]?.name, outputs: Object.keys(a.outputs || {}) }));
    return { ...o, usage, links, collections, assets, absPath: A.objectAbs(app, o) };
  });
  add('PATCH', '/api/archive/:id', ({ app, params, body }) => A.updateObject(app, params.id, body));
  add('POST', '/api/archive/bulk-tag', ({ app, body }) => A.bulkTag(app, body.ids || [], body.tag, !!body.remove));
  add('GET', '/api/archive/:id/thumb', async ({ app, params, req, res }) => sendFile(req, res, A.archiveThumbPath(app, params.id), { cache: 'private, max-age=3600' }));
  add('GET', '/api/archive/:id/original', async ({ app, params, req, res, query }) => {
    const o = app.db.archive[params.id];
    if (!o) throw new UserError('Arşiv öğesi bulunamadı', 404);
    const f = A.objectAbs(app, o);
    if (!f || !(await exists(f))) throw new UserError(o.mode === 'reference' ? 'Referans kaynağı erişilemiyor' : 'Arşiv diski bağlı değil', 404);
    return sendFile(req, res, f, { download: query.indir ? o.origName : null, type: MIME[o.ext] || 'application/octet-stream' });
  });
  add('POST', '/api/archive/:id/export', ({ app, params, body }) => A.exportOriginal(app, params.id, body.dir || path.join(app.paths.exports, 'orijinaller')));
  add('POST', '/api/archive/use-in-project', async ({ app, body }) => {
    // arşivdeki orijinal kaynak olarak bağlanır; seçim ve kadraj yeni işte bağımsız başlar
    const p = project(app, body.projectId);
    const files = [];
    for (const id of body.ids || []) {
      const o = app.db.archive[id];
      if (!o) continue;
      const f = A.objectAbs(app, o);
      if (f && (await exists(f))) {
        files.push(f);
        A.linkObject(app, o.id, 'project', p.id, { displayName: o.origName });
      }
    }
    if (!files.length) throw new UserError('Erişilebilir arşiv orijinali yok');
    const job = P.importPaths(app, p.id, files, { recursive: false });
    return jobView(job);
  });
  add('GET', '/api/collections', ({ app }) => Object.values(app.db.collections));
  add('POST', '/api/collections', ({ app, body }) => A.createCollection(app, body.name, body.note));
  add('PATCH', '/api/collections/:id', ({ app, params, body }) => {
    const c = app.db.collections[params.id];
    if (!c) throw new UserError('Koleksiyon bulunamadı', 404);
    if (body.name) c.name = body.name;
    if (body.note !== undefined) c.note = body.note;
    app.save();
    return c;
  });
  add('POST', '/api/collections/:id/add', ({ app, params, body }) => A.addToCollection(app, params.id, body.ids || []));
  add('POST', '/api/collections/:id/remove', ({ app, params, body }) => A.removeFromCollection(app, params.id, body.ids || []));
  add('POST', '/api/collections/:id/undo', ({ app, params }) => A.undoCollectionRemove(app, params.id));
  add('POST', '/api/collections/:id/export', ({ app, params, body }) => jobView(A.exportCollection(app, params.id, body.dir || path.join(app.paths.exports, 'koleksiyonlar', app.db.collections[params.id]?.name || 'koleksiyon'))));

  // yedek
  add('POST', '/api/backup/catalog', ({ app, body }) => jobView(B.catalogBackup(app, body.dir || null)));
  add('POST', '/api/backup/full', ({ app, body }) => jobView(B.fullBackup(app, body.dir)));
  add('POST', '/api/backup/validate', ({ body }) => B.validateBackup(body.dir).then((v) => ({ ok: v.ok, problems: v.problems, manifest: v.manifest && { ...v.manifest, files: v.manifest.files?.length } })));
  add('POST', '/api/backup/restore', ({ body }) => B.restoreBackup(body.dir, body.target));
  add('POST', '/api/library/open', async ({ body }) => ctl.switchLibrary(body.dir));

  // demo
  add('POST', '/api/demo', ({ app, body }) => jobView(createDemo(app, { which: body.which || 'hepsi' })));
  add('POST', '/api/demo/hide', ({ app, body }) => {
    app.settings.demoHidden = body.hidden !== false;
    app.save();
    return { demoHidden: app.settings.demoHidden };
  });

  return R;
}

export async function revealInOs(file) {
  const { execFile } = await import('node:child_process');
  const dir = path.dirname(file);
  if (!(await exists(dir))) throw new UserError('Konum bulunamadı (disk bağlı değil olabilir)');
  const cmd = process.platform === 'darwin' ? ['open', ['-R', file]] : process.platform === 'win32' ? ['explorer.exe', [`/select,${file}`]] : ['xdg-open', [dir]];
  return new Promise((resolve) => {
    execFile(cmd[0], cmd[1], (err) => resolve({ ok: !err, dir, note: err ? 'Dosya yöneticisi açılamadı; yol: ' + dir : 'Konum açıldı' }));
  });
}

// --- sunucu --------------------------------------------------------------------
export function createServer(ctl, { port }) {
  const token = crypto.randomBytes(24).toString('hex');
  const R = routes(ctl);
  const allowedHosts = () => new Set([`127.0.0.1:${ctl.port}`, `localhost:${ctl.port}`]);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    try {
      // DNS rebinding koruması
      if (!allowedHosts().has(req.headers.host)) {
        res.writeHead(403);
        return res.end('Yalnız yerel erişim');
      }
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        throw new UserError('Geçersiz adres', 400);
      }
      if (pathname.startsWith('/api/')) {
        const cookie = req.headers.cookie || '';
        const ok = cookie.split(/;\s*/).some((c) => c === `ca_oturum=${token}`);
        if (!ok) throw new UserError('Oturum belirteci yok — sayfayı yenileyin', 401);
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          const origin = req.headers.origin;
          if (origin && !allowedHosts().has(origin.replace(/^https?:\/\//, ''))) throw new UserError('Kaynak reddedildi', 403);
        }
        const query = Object.fromEntries(url.searchParams);
        for (const r of R) {
          if (r.method !== req.method && !(req.method === 'HEAD' && r.method === 'GET')) continue;
          const m = r.re.exec(pathname);
          if (!m) continue;
          const params = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
          const isUpload = /\/upload$/.test(pathname);
          const body = req.method === 'GET' || isUpload ? {} : await readBody(req);
          const out = await r.fn({ app: ctl.app, params, query, body, req, res });
          if (!res.headersSent && !res.writableEnded) sendJson(res, 200, out ?? { ok: true });
          return;
        }
        throw new UserError('Bulunamadı', 404);
      }
      // statik
      if (pathname.startsWith('/vendor/')) {
        const f = VENDOR[pathname.slice(8)];
        if (!f) throw new UserError('Bulunamadı', 404);
        // import map (satır içi betik) CSP ile engellendiği için "preact" çıplak içe aktarımı yeniden yazılır
        let js = await fsp.readFile(f, 'utf8');
        js = js.replace(/from\s*["']preact["']/g, 'from"/vendor/preact.js"');
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
        return res.end(js);
      }
      let file = pathname === '/' ? '/index.html' : pathname;
      const abs = path.join(PUBLIC, path.normalize(file));
      if (!abs.startsWith(PUBLIC + path.sep)) throw new UserError('Bulunamadı', 404);
      if (file === '/index.html' || !(await exists(abs))) {
        // SPA: her yol index.html → oturum çerezi burada verilir
        res.setHeader('Set-Cookie', `ca_oturum=${token}; HttpOnly; SameSite=Strict; Path=/`);
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
        return sendFile(req, res, path.join(PUBLIC, 'index.html'), { cache: 'no-store' });
      }
      return sendFile(req, res, abs, { cache: 'no-cache' });
    } catch (err) {
      const status = err.status || (err.code === 'ENOENT' ? 404 : 500);
      if (status >= 500) console.error('[hata]', req.method, req.url, err);
      if (!res.headersSent) sendJson(res, status, { error: friendlyError(err), details: err.details || null });
      else res.end();
    }
  });
  server.keepAliveTimeout = 5000;
  return { server, token };
}
