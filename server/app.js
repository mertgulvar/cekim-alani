// Uygulama çekirdeği: kütüphane dizini, katalog, iş kuyruğu.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from './store.js';
import { newId, nowIso, friendlyError } from './util.js';

export const APP_VERSION = '0.4.0';

export function configFile() {
  return process.env.CEKIM_ALANI_AYAR || path.join(os.homedir(), '.cekim-alani.json');
}

export function defaultLibraryDir() {
  if (process.env.CEKIM_ALANI_VERI) return path.resolve(process.env.CEKIM_ALANI_VERI);
  try {
    const c = JSON.parse(fs.readFileSync(configFile(), 'utf8'));
    if (c.libraryDir) return c.libraryDir;
  } catch {
    /* yok */
  }
  return path.join(os.homedir(), 'CekimAlani-Veri');
}

export function saveLibraryChoice(dir) {
  if (process.env.CEKIM_ALANI_VERI) return;
  let c = {};
  try {
    c = JSON.parse(fs.readFileSync(configFile(), 'utf8'));
  } catch {
    /* yeni */
  }
  c.libraryDir = dir;
  fs.writeFileSync(configFile(), JSON.stringify(c, null, 2));
}

export class App {
  constructor(libraryDir) {
    this.dir = path.resolve(libraryDir);
    this.paths = {
      catalog: path.join(this.dir, 'katalog', 'catalog.json'),
      cache: path.join(this.dir, 'onbellek'),
      thumbs: path.join(this.dir, 'onbellek', 'kucuk'),
      previews: path.join(this.dir, 'onbellek', 'onizleme'),
      full: path.join(this.dir, 'onbellek', 'tam'),
      proxies: path.join(this.dir, 'onbellek', 'proxy'),
      outputs: path.join(this.dir, 'ciktilar'),
      deliveries: path.join(this.dir, 'teslimler'),
      adobe: path.join(this.dir, 'adobe'),
      temp: path.join(this.dir, 'gecici'),
      uploads: path.join(this.dir, 'yuklenen'),
      backups: path.join(this.dir, 'yedekler'),
      exports: path.join(this.dir, 'disa-aktarilan'),
    };
    for (const p of Object.values(this.paths)) {
      if (!p.endsWith('.json')) fs.mkdirSync(p, { recursive: true });
    }
    fs.writeFileSync(
      path.join(this.dir, 'BENI_OKU.txt'),
      [
        'ÇEKİM ALANI kütüphane klasörü',
        '',
        'katalog/        proje, görev, seçim ve kadraj kayıtları (catalog.json + önceki iyi kopya)',
        'onbellek/       küçük önizlemeler — "Önbelleği temizle" ile güvenle silinip yeniden üretilir',
        'ciktilar/       üretilmiş 1080×1350 / 1080×1920 JPG çıktıları (yeniden üretilebilir)',
        'teslimler/      teslim ZIP sürümleri ve iç eşleme CSV dosyaları',
        'adobe/          Adobe klasör köprüsü işleri (gonder/ ve gelen/)',
        'yuklenen/       tarayıcıdan yüklenen kaynak kopyaları',
        'yedekler/       katalog yedekleri (varsayılan hedef)',
        'disa-aktarilan/ arşivden dışa çıkarılan orijinaller ve raporlar',
        '',
        'Orijinal arşiv ayrı bir klasördür (Ayarlar → Arşiv klasörü).',
      ].join('\n'),
    );
    this.store = new Store(this.paths.catalog);
    this.db = this.store.load();
    this.running = new Map(); // jobId → { cancel }
    this.listeners = new Set();
    this.recoverJobs();
  }

  save() {
    this.store.touch();
  }

  get settings() {
    return this.db.settings;
  }

  // --- iş kuyruğu ---------------------------------------------------------
  recoverJobs() {
    for (const j of Object.values(this.db.jobs)) {
      if (j.status === 'running' || j.status === 'queued') {
        j.status = 'interrupted';
        j.message = 'Uygulama kapanırken yarıda kaldı — güvenle yeniden çalıştırılabilir';
        j.endedAt = nowIso();
      }
    }
    // eski bitmiş işleri buda (son 200)
    const all = Object.values(this.db.jobs).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    for (const j of all.slice(200)) delete this.db.jobs[j.id];
    this.save();
  }

  /**
   * Uzun işi kuyruğa alır. fn(ctx) — ctx.progress(done,total,msg), ctx.isCancelled()
   * Dönüş değeri j.result olarak saklanır. retry bilgisi: { type, params } ile yeniden çalıştırma.
   */
  startJob({ type, title, projectId = null, params = {}, retryOf = null }, fn) {
    const id = newId('job_');
    const job = {
      id,
      type,
      title,
      projectId,
      params,
      retryOf,
      status: 'running',
      done: 0,
      total: 0,
      message: '',
      createdAt: nowIso(),
      endedAt: null,
      result: null,
      error: null,
    };
    this.db.jobs[id] = job;
    this.save();
    let cancelled = false;
    this.running.set(id, { cancel: () => (cancelled = true) });
    const ctx = {
      id,
      progress: (done, total, message) => {
        job.done = done;
        if (total != null) job.total = total;
        if (message != null) job.message = message;
      },
      isCancelled: () => cancelled,
    };
    const promise = (async () => {
      try {
        const result = await fn(ctx);
        job.result = result ?? null;
        job.status = cancelled ? 'cancelled' : 'done';
        if (cancelled) job.message = 'İptal edildi — tamamlananlar korunur';
        // Süren adımı anlatan mesaj (“…doğrulanıyor…”) bitmiş işte yanıltıcı kalmasın
        else if (!job.message || /…$|\.\.\.$/.test(job.message)) job.message = 'Tamamlandı';
      } catch (err) {
        job.status = 'failed';
        job.error = friendlyError(err);
        console.error(`[iş ${type}]`, err);
      } finally {
        job.endedAt = nowIso();
        this.running.delete(id);
        this.save();
      }
      return job;
    })();
    job._promise = promise; // test/iç kullanım için; JSON'a girmez
    Object.defineProperty(job, '_promise', { enumerable: false });
    return job;
  }

  cancelJob(id) {
    const r = this.running.get(id);
    if (r) r.cancel();
    return !!r;
  }

  close() {
    this.store.flush();
  }
}
