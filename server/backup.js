// Katalog yedeği (orijinal medya İÇERMEZ) ve tam arşiv yedeği (katalog + doğrulanmış orijinaller).
// Yedekler klasör olarak yazılır (dev tek ZIP yerine doğrulanabilir klasör). Önce ".yariM" adıyla,
// bittiğinde son adına alınır; önceki iyi yedeğin üstüne yazılmaz.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { sha256File, sha256Buffer, nowIso, exists, UserError, diskFree, safeRelative, isInside, atomicWrite } from './util.js';
import { SCHEMA_VERSION, migrate } from './store.js';
import { objectAbs, MARKER } from './archive.js';

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function catalogBackup(app, destDir) {
  return app.startJob({ type: 'backup-catalog', title: 'Katalog yedeği', params: { destDir } }, async (ctx) => {
    app.store.flush();
    const dest = path.resolve(destDir || app.paths.backups);
    await fsp.mkdir(dest, { recursive: true });
    const name = `CekimAlani_KatalogYedegi_${stamp()}`;
    const partial = path.join(dest, name + '.yarim');
    const final = path.join(dest, name);
    if (await exists(final)) throw new UserError('Aynı adlı yedek var');
    await fsp.mkdir(partial, { recursive: true });
    const json = Buffer.from(JSON.stringify(app.db));
    await atomicWrite(path.join(partial, 'catalog.json'), json);
    const manifest = {
      app: 'CEKIM ALANI',
      kind: 'katalog',
      scopeText: 'Bu yedek seçimleri, görevleri, etiketleri, ilişkileri ve ayarları içerir. ORİJİNAL MEDYA İÇERMEZ.',
      schemaVersion: SCHEMA_VERSION,
      createdAt: nowIso(),
      volumeId: app.settings.archiveRoot?.rootId || null,
      catalog: { file: 'catalog.json', sha256: sha256Buffer(json), size: json.length },
      files: [],
      fileCount: 1,
      complete: true,
    };
    await atomicWrite(path.join(partial, 'manifest.json'), JSON.stringify(manifest, null, 2));
    await fsp.rename(partial, final);
    ctx.progress(1, 1, 'Tamam');
    return { dir: final, kind: 'katalog', bytes: json.length };
  });
}

export function fullBackup(app, destDir) {
  if (!destDir) throw new UserError('Tam arşiv yedeği için ayrı bir hedef klasör seçin');
  const dest = path.resolve(destDir);
  const root = app.settings.archiveRoot?.path;
  if (root && (isInside(root, dest) || isInside(dest, root))) throw new UserError('Yedek hedefi arşiv klasörünün içinde olamaz');
  return app.startJob({ type: 'backup-full', title: 'Tam arşiv yedeği', params: { destDir: dest } }, async (ctx) => {
    app.store.flush();
    await fsp.mkdir(dest, { recursive: true });
    const objs = Object.values(app.db.archive).filter((o) => o.mode === 'copy' && o.status === 'complete');
    const need = objs.reduce((n, o) => n + o.size, 0);
    const free = await diskFree(dest);
    if (free.free != null && free.free < need * 1.02 + 50e6) throw new UserError(`Hedefte yeterli alan yok (gerekli ~${Math.round(need / 1e6)} MB)`);
    const name = `CekimAlani_TamYedek_${stamp()}`;
    const partial = path.join(dest, name + '.yarim');
    const final = path.join(dest, name);
    await fsp.mkdir(path.join(partial, 'nesneler'), { recursive: true });
    const files = [];
    const unreachable = [];
    let i = 0;
    for (const o of objs) {
      if (ctx.isCancelled()) throw new UserError('Yedek iptal edildi; yarım klasör tamamlanmış sayılmaz');
      const src = objectAbs(app, o);
      if (!src || !(await exists(src))) {
        unreachable.push({ id: o.id, name: o.origName });
      } else {
        const rel = o.relPath.split(path.sep).join('/');
        const dst = path.join(partial, rel);
        await fsp.mkdir(path.dirname(dst), { recursive: true });
        await pipeline(fs.createReadStream(src), fs.createWriteStream(dst));
        const h = await sha256File(dst);
        if (h !== o.sha256) throw new UserError(`Yedeklenen dosya doğrulanamadı: ${o.origName}`);
        files.push({ rel, sha256: h, size: o.size, objectId: o.id });
      }
      ctx.progress(++i, objs.length, `${i}/${objs.length} orijinal`);
    }
    const json = Buffer.from(JSON.stringify(app.db));
    await atomicWrite(path.join(partial, 'catalog.json'), json);
    const manifest = {
      app: 'CEKIM ALANI',
      kind: 'tam',
      scopeText: 'Katalog + doğrulanmış orijinal dosya kopyaları.',
      schemaVersion: SCHEMA_VERSION,
      createdAt: nowIso(),
      volumeId: app.settings.archiveRoot?.rootId || null,
      catalog: { file: 'catalog.json', sha256: sha256Buffer(json), size: json.length },
      files,
      fileCount: files.length + 1,
      unreachable,
      complete: unreachable.length === 0,
    };
    await atomicWrite(path.join(partial, 'manifest.json'), JSON.stringify(manifest, null, 2));
    const finalName = unreachable.length ? final + '_EKSIK' : final;
    await fsp.rename(partial, finalName);
    return { dir: finalName, kind: 'tam', files: files.length, bytes: need, unreachable: unreachable.length, complete: manifest.complete };
  });
}

/**
 * Yedeği doğrular (geri yüklemeden önce). Bozuk kimlik, uyuşmayan özet, yol dışına çıkan girdi → red.
 */
export async function validateBackup(dir) {
  const abs = path.resolve(dir);
  let manifest;
  try {
    manifest = JSON.parse(await fsp.readFile(path.join(abs, 'manifest.json'), 'utf8'));
  } catch {
    throw new UserError('Yedek bildirimi (manifest.json) okunamadı');
  }
  const problems = [];
  if (manifest.app !== 'CEKIM ALANI') problems.push('Bu bir ÇEKİM ALANI yedeği değil');
  if (!Number.isInteger(manifest.schemaVersion) || manifest.schemaVersion > SCHEMA_VERSION) problems.push('Desteklenmeyen şema sürümü');
  const catFile = path.join(abs, 'catalog.json');
  let catBuf = null;
  try {
    catBuf = await fsp.readFile(catFile);
  } catch {
    problems.push('catalog.json yok');
  }
  if (catBuf && sha256Buffer(catBuf) !== manifest.catalog?.sha256) problems.push('Katalog özeti uyuşmuyor');
  let catalog = null;
  if (catBuf) {
    try {
      catalog = migrate(JSON.parse(catBuf.toString('utf8')));
    } catch (e) {
      problems.push('Katalog çözümlenemedi: ' + e.message);
    }
  }
  for (const f of manifest.files || []) {
    if (!safeRelative(f.rel) || !isInside(abs, f.rel)) {
      problems.push(`Yol dışına çıkan girdi: ${f.rel}`);
      continue;
    }
    const p = path.join(abs, f.rel);
    if (!(await exists(p))) problems.push(`Eksik dosya: ${f.rel}`);
    else if ((await sha256File(p)) !== f.sha256) problems.push(`Özet uyuşmuyor: ${f.rel}`);
  }
  if (catalog) {
    for (const o of Object.values(catalog.archive || {})) {
      if (o.relPath && !safeRelative(o.relPath)) problems.push(`Katalogda güvensiz yol: ${o.relPath}`);
      if (o.id && !/^[a-z]+_[A-Za-z0-9]+$/.test(o.id)) problems.push(`Bozuk dosya kimliği: ${o.id}`);
    }
  }
  return { ok: problems.length === 0, problems, manifest, catalog };
}

/**
 * Yedeği YENİ bir kütüphaneye geri yükler. Mevcut kütüphane ezilmez.
 * targetDir boş (veya yok) olmalıdır. Tam yedekte orijinaller hedef/arsiv altına kopyalanır.
 */
export async function restoreBackup(dir, targetDir) {
  const v = await validateBackup(dir);
  if (!v.ok) throw new UserError('Yedek reddedildi: ' + v.problems.slice(0, 3).join('; '), 422, { problems: v.problems });
  const target = path.resolve(targetDir);
  if (await exists(target)) {
    const list = await fsp.readdir(target);
    if (list.length) throw new UserError('Geri yükleme hedefi boş olmalı (mevcut kütüphane ezilmez)');
  }
  const staging = target + '.geri-yukleme';
  await fsp.rm(staging, { recursive: true, force: true });
  await fsp.mkdir(path.join(staging, 'katalog'), { recursive: true });
  const catalog = v.catalog;
  if (v.manifest.kind === 'tam') {
    const arch = path.join(staging, 'arsiv');
    for (const f of v.manifest.files) {
      const dst = path.join(arch, f.rel);
      await fsp.mkdir(path.dirname(dst), { recursive: true });
      await pipeline(fs.createReadStream(path.join(dir, f.rel)), fs.createWriteStream(dst));
      if ((await sha256File(dst)) !== f.sha256) throw new UserError(`Geri yüklenen dosya doğrulanamadı: ${f.rel}`);
    }
    const rootId = catalog.settings.archiveRoot?.rootId || v.manifest.volumeId;
    await fsp.mkdir(path.join(arch, '.staging'), { recursive: true });
    await fsp.writeFile(path.join(arch, MARKER), JSON.stringify({ rootId, createdAt: nowIso(), restoredFrom: path.basename(dir) }, null, 2));
    catalog.settings.archiveRoot = { path: path.join(target, 'arsiv'), rootId, label: 'Geri yüklenen arşiv' };
  } else if (catalog.settings.archiveRoot) {
    catalog.settings.archiveRoot = { ...catalog.settings.archiveRoot }; // aynı disk bağlanınca kullanılabilir
  }
  // yarım işler geri yüklenmez
  for (const j of Object.values(catalog.jobs || {})) if (j.status === 'running') j.status = 'interrupted';
  await atomicWrite(path.join(staging, 'katalog', 'catalog.json'), JSON.stringify(catalog));
  await fsp.mkdir(path.dirname(target), { recursive: true });
  if (await exists(target)) await fsp.rmdir(target);
  await fsp.rename(staging, target);
  return {
    libraryDir: target,
    kind: v.manifest.kind,
    files: v.manifest.files.length,
    tasks: Object.keys(catalog.tasks).length,
    projects: Object.keys(catalog.projects).length,
  };
}
