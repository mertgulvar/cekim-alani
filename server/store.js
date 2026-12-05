// Sürümlü JSON katalog. Atomik yazma, önceki iyi kopya (.onceki.json) ve şema geçişleri.
// Büyük medya asla buraya base64 olarak girmez; yalnız yollar, özetler ve kararlar tutulur.
import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteSync, nowIso } from './util.js';

export const SCHEMA_VERSION = 3;

export function emptyCatalog() {
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: nowIso(),
    savedAt: null,
    settings: {
      timezone: 'Europe/Istanbul',
      archiveRoot: null, // { path, rootId, label }
      outputDir: null,
      demoHidden: false,
      lastProjectId: null,
      onboardingDone: false,
      personDetection: true,
      copyrightText: '',
      keepCopyright: false,
    },
    projects: {},
    assets: {}, // proje medyası (stabil kimlik)
    archive: {}, // arşiv nesneleri (sha256 başına bir fiziksel kopya)
    archiveLinks: {}, // proje/koleksiyon ↔ arşiv nesnesi bağları
    collections: {},
    tasks: {},
    taskOrder: [],
    templates: {},
    presets: {}, // XMP kütüphanesi
    adobeJobs: {},
    deliveries: {},
    revisions: {},
    jobs: {},
    shotlist: {},
    sourceRoots: {}, // içe alınan kaynak klasörleri (yeniden bağlama için)
  };
}

// --- Geçişler -------------------------------------------------------------
// v1: ilk sürüm (görevler dizi, done:boolean)
// v2: görevler sözlük + durum alanı + taskOrder
// v3: arşiv bağları ayrı tablo, ayarlara kişi algılama anahtarı
export const MIGRATIONS = {
  1: (c) => {
    const tasks = {};
    const order = [];
    // v1 görevleri diziydi; elle düzenlenmiş/yarım kataloglarda sözlük de kabul edilir
    const list = Array.isArray(c.tasks) ? c.tasks : Object.values(c.tasks || {});
    for (const t of list) {
      if (!t || !t.id) continue;
      const id = t.id;
      tasks[id] = {
        ...t,
        status: t.status || (t.done ? 'done' : 'todo'),
      };
      delete tasks[id].done;
      order.push(id);
    }
    c.tasks = tasks;
    c.taskOrder = order;
    c.schemaVersion = 2;
    return c;
  },
  2: (c) => {
    c.archiveLinks = c.archiveLinks || {};
    for (const obj of Object.values(c.archive || {})) {
      for (const pid of obj.projectIds || []) {
        const id = `lnk_${obj.id}_${pid}`;
        c.archiveLinks[id] = { id, objectId: obj.id, kind: 'project', targetId: pid, createdAt: obj.createdAt || nowIso() };
      }
      delete obj.projectIds;
    }
    c.settings = { personDetection: true, ...(c.settings || {}) };
    c.schemaVersion = 3;
    return c;
  },
};

export function migrate(c) {
  if (!c || typeof c !== 'object') throw new Error('Katalog okunamadı');
  if (!c.schemaVersion) c.schemaVersion = 1;
  if (c.schemaVersion > SCHEMA_VERSION) {
    const e = new Error(`Katalog daha yeni bir sürümden (${c.schemaVersion}). Uygulamayı güncelleyin.`);
    e.userMessage = e.message;
    throw e;
  }
  while (c.schemaVersion < SCHEMA_VERSION) {
    const m = MIGRATIONS[c.schemaVersion];
    if (!m) throw new Error(`Geçiş bulunamadı: v${c.schemaVersion}`);
    c = m(c);
  }
  // eksik tabloları tamamla
  const base = emptyCatalog();
  for (const k of Object.keys(base)) if (c[k] === undefined) c[k] = base[k];
  c.settings = { ...base.settings, ...c.settings };
  return c;
}

export class Store {
  constructor(file) {
    this.file = file;
    this.prevFile = file.replace(/\.json$/, '.onceki.json');
    this.data = null;
    this.timer = null;
    this.dirty = false;
    this.lastSavedAt = null;
  }

  load() {
    let raw = null;
    let source = 'yeni';
    for (const f of [this.file, this.prevFile]) {
      try {
        raw = JSON.parse(fs.readFileSync(f, 'utf8'));
        source = f === this.file ? 'ana' : 'onceki';
        break;
      } catch (e) {
        if (e.code !== 'ENOENT') console.warn(`[katalog] ${path.basename(f)} okunamadı: ${e.message}`);
      }
    }
    this.loadedFrom = source;
    this.data = raw ? migrate(raw) : emptyCatalog();
    if (!raw) this.saveNow();
    return this.data;
  }

  /** Değişiklik sonrası çağrılır; 250 ms içinde diske yazılır. */
  touch() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.saveNow();
    }, 250);
  }

  saveNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.data.savedAt = nowIso();
    const json = JSON.stringify(this.data);
    try {
      if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.prevFile);
    } catch {
      /* önceki kopya alınamazsa ana yazımı yine de yap */
    }
    atomicWriteSync(this.file, json);
    this.dirty = false;
    this.lastSavedAt = this.data.savedAt;
  }

  flush() {
    if (this.dirty || this.timer) this.saveNow();
  }
}
