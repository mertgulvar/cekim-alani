// Ortak yardımcılar: kimlik, hash, atomik yazma, Türkçe arama katlaması, güvenli yol.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export function newId(prefix = '') {
  return prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
}

export function nowIso() {
  return new Date().toISOString();
}

/** Dosyanın SHA-256 özetini akış halinde hesaplar (belleğe tüm dosyayı almaz). */
export async function sha256File(file) {
  const h = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file, { highWaterMark: 1 << 20 }), h);
  return h.digest('hex');
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/** tmp dosyaya yaz → fsync → rename. Yarım yazılmış katalog oluşmaz. */
export async function atomicWrite(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const fh = await fsp.open(tmp, 'w');
  try {
    await fh.writeFile(data);
    await fh.sync();
  } finally {
    await fh.close();
  }
  await fsp.rename(tmp, file);
}

export function atomicWriteSync(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

const TR_FOLD = { ç: 'c', ş: 's', ö: 'o', ğ: 'g', ü: 'u', ı: 'i', â: 'a', î: 'i', û: 'u' };
/**
 * Türkçe duyarlı arama katlaması: önce tr-TR küçük harf (I→ı, İ→i),
 * sonra aksan katlaması. Böylece "ISIK", "ışık", "Işık" ve "isik" eşleşir.
 */
export function foldTr(s) {
  if (s == null) return '';
  return String(s)
    .toLocaleLowerCase('tr-TR')
    .replace(/[çşöğüıâîû]/g, (c) => TR_FOLD[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
}

export function matchesQuery(text, query) {
  const q = foldTr(query).trim();
  if (!q) return true;
  const t = foldTr(text);
  return q.split(/\s+/).every((part) => t.includes(part));
}

/** Bir yolun verilen kök içinde kaldığını doğrular (zip/yedek içi göreli yollar için). */
export function isInside(root, candidate) {
  const r = path.resolve(root);
  const c = path.resolve(root, candidate);
  return c === r || c.startsWith(r + path.sep);
}

export function safeRelative(rel) {
  if (typeof rel !== 'string' || !rel) return false;
  if (rel.includes('\0')) return false;
  if (path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel)) return false;
  const parts = rel.split(/[\\/]+/);
  return !parts.some((p) => p === '..');
}

export async function exists(p) {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function statOrNull(p) {
  try {
    return await fsp.stat(p);
  } catch {
    return null;
  }
}

/** Hedefte aynı ad varsa "ad (2).ext" biçiminde tekrar edilebilir çakışma çözümü. */
export async function uniqueTarget(dir, name) {
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  let candidate = path.join(dir, name);
  let i = 2;
  while (await exists(candidate)) {
    candidate = path.join(dir, `${base} (${i})${ext}`);
    i++;
  }
  return candidate;
}

export function formatBytes(n) {
  if (n == null || isNaN(n)) return 'Bilinmiyor';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

export async function dirSize(dir) {
  let total = 0;
  let count = 0;
  async function walk(d) {
    let entries;
    try {
      entries = await fsp.readdir(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile()) {
        const s = await statOrNull(p);
        if (s) {
          total += s.size;
          count++;
        }
      }
    }
  }
  await walk(dir);
  return { bytes: total, files: count };
}

export async function diskFree(dir) {
  try {
    const s = await fsp.statfs(dir);
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    return { free: null, total: null };
  }
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function pLimit(n) {
  let active = 0;
  const q = [];
  const next = () => {
    if (active >= n || !q.length) return;
    active++;
    const { fn, resolve, reject } = q.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        active--;
        next();
      });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      q.push({ fn, resolve, reject });
      next();
    });
}

/** Kısa, kullanıcıya gösterilebilir hata metni (yol ve iç ayrıntı sızdırmadan). */
export function friendlyError(err) {
  const code = err && err.code;
  switch (code) {
    case 'ENOSPC':
      return 'Diskte yer kalmadı. Yer açıp yeniden deneyin.';
    case 'EACCES':
    case 'EPERM':
      return 'Klasöre yazma/okuma izni yok. Klasör iznini kontrol edin.';
    case 'ENOENT':
      return 'Dosya veya klasör bulunamadı. Disk bağlı mı?';
    case 'EROFS':
      return 'Hedef salt okunur. Başka bir klasör seçin.';
    default:
      return (err && err.userMessage) || (err && err.message) || 'Bilinmeyen hata';
  }
}

export class UserError extends Error {
  constructor(message, status = 400, details) {
    super(message);
    this.userMessage = message;
    this.status = status;
    this.details = details;
  }
}

/** Uzantısız dosya adı (uzantının büyük/küçük harfinden bağımsız). */
export function stemOf(name) {
  const s = String(name);
  const i = s.lastIndexOf('.');
  return i > 0 ? s.slice(0, i) : s;
}
