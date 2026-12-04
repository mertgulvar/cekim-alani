// Görüntü okuma, EXIF yönü, RAW gömülü önizlemesi, küçük önizleme ve tam boy kod çözme.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import exifr from 'exifr';

sharp.cache({ memory: 256, files: 0, items: 64 });

export const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.heic', '.heif', '.webp']);
export const RAW_EXT = new Set(['.arw', '.cr2', '.cr3', '.nef', '.raf', '.dng', '.orf', '.rw2', '.srf', '.sr2', '.pef']);
export const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mxf', '.avi', '.mkv']);
export const SIDECAR_EXT = new Set(['.xmp']);

export function classifyExt(name) {
  const ext = path.extname(name).toLowerCase();
  if (RAW_EXT.has(ext)) return 'raw';
  if (PHOTO_EXT.has(ext)) return 'photo';
  if (VIDEO_EXT.has(ext)) return 'video';
  if (SIDECAR_EXT.has(ext)) return 'sidecar';
  return 'unsupported';
}

/** Dosyanın gerçek türünü ilk baytlardan anlar (yanlış uzantı tespiti için). */
export async function sniffType(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const buf = Buffer.alloc(16);
    const { bytesRead } = await fh.read(buf, 0, 16, 0);
    if (bytesRead < 4) return 'empty';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a) || (buf[0] === 0x4d && buf[1] === 0x4d && buf[3] === 0x2a)) return 'tiff';
    if (buf.slice(4, 8).toString('latin1') === 'ftyp') {
      const brand = buf.slice(8, 12).toString('latin1');
      if (/heic|heix|mif1|msf1/.test(brand)) return 'heif';
      if (/crx /.test(brand)) return 'cr3';
      return 'isobmff-video';
    }
    if (buf.slice(0, 4).toString('latin1') === 'RIFF') return 'riff';
    if (buf.slice(0, 4).toString('latin1') === 'FUJI') return 'raf';
    return 'unknown';
  } finally {
    await fh.close();
  }
}

/** EXIF / dosya metadatası. Eksik alanlar null kalır, arayüzde "Bilinmiyor". */
export async function readExif(file) {
  try {
    const e = await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: false,
      icc: false,
      xmp: false,
      translateValues: false,
      reviveValues: true,
      pick: ['Orientation', 'DateTimeOriginal', 'CreateDate', 'OffsetTimeOriginal', 'SubSecTimeOriginal', 'Make', 'Model', 'BodySerialNumber', 'SerialNumber', 'LensModel', 'ExposureTime', 'FNumber', 'ISO', 'FocalLength', 'ImageWidth', 'ImageHeight', 'ExifImageWidth', 'ExifImageHeight', 'Copyright', 'Artist'],
    });
    return e || {};
  } catch {
    return {};
  }
}

function takenAtFrom(e) {
  const d = e.DateTimeOriginal || e.CreateDate;
  if (!(d instanceof Date) || isNaN(d)) return null;
  // exifr yerel saat olarak okur; ofset varsa sabitleyelim
  let ms = d.getTime();
  if (e.SubSecTimeOriginal) ms += Math.round(Number('0.' + String(e.SubSecTimeOriginal).replace(/\D/g, '')) * 1000) || 0;
  return new Date(ms).toISOString();
}

/**
 * RAW dosyasındaki en büyük gömülü JPEG önizlemesini bulur.
 * TIFF tabanlı RAW'larda (ARW, NEF, CR2, DNG…) önizleme JPEG akışı olarak gömülüdür.
 */
export async function extractRawPreview(file) {
  const stat = await fsp.stat(file);
  // çok büyük dosyalarda yalnız ilk 64 MB taranır
  const len = Math.min(stat.size, 64 * 1024 * 1024);
  const fh = await fsp.open(file, 'r');
  let buf;
  try {
    buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, 0);
  } finally {
    await fh.close();
  }
  let best = null;
  let i = 0;
  while (i < buf.length - 4) {
    const s = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]), i);
    if (s < 0) break;
    // sonraki EOI'yi bul — gömülü küçük resimleri atlamak için tüm adayları dene
    let e = buf.indexOf(Buffer.from([0xff, 0xd9]), s + 3);
    let found = null;
    let guard = 0;
    while (e > 0 && guard < 64) {
      const cand = buf.subarray(s, e + 2);
      if (cand.length > 20000) {
        try {
          const m = await sharp(cand).metadata();
          if (m.width && m.height) {
            found = { buf: cand, width: m.width, height: m.height };
            break;
          }
        } catch {
          /* devam */
        }
      }
      e = buf.indexOf(Buffer.from([0xff, 0xd9]), e + 2);
      guard++;
    }
    if (found && (!best || found.width * found.height > best.width * best.height)) best = found;
    i = found ? s + found.buf.length : s + 3;
  }
  return best ? Buffer.from(best.buf) : null;
}

/**
 * Bir kaynak için işlenebilir sharp girişi döndürür.
 * RAW ise gömülü önizleme kullanılır ve `rawPreview: true` işaretlenir.
 */
export async function decodableInput(file, kind) {
  if (kind === 'raw') {
    const prev = await extractRawPreview(file);
    if (!prev) {
      const e = new Error('RAW gömülü önizlemesi bulunamadı');
      e.userMessage = 'Bu RAW dosyasında kullanılabilir gömülü önizleme yok. Adobe köprüsüyle işleyin.';
      throw e;
    }
    return { input: prev, rawPreview: true };
  }
  return { input: file, rawPreview: false };
}

/** Tam metadata: yönlendirilmiş boyutlar, ICC, saydamlık, EXIF alanları. */
export async function probePhoto(file, kind) {
  const exif = await readExif(file);
  let width = null;
  let height = null;
  let orientation = exif.Orientation || 1;
  let format = null;
  let icc = null;
  let hasAlpha = false;
  let space = null;
  let rawPreview = false;
  let previewSize = null;
  try {
    const { input, rawPreview: rp } = await decodableInput(file, kind);
    rawPreview = rp;
    const m = await sharp(input).metadata();
    format = m.format;
    hasAlpha = !!m.hasAlpha;
    space = m.space;
    icc = m.icc ? iccDescription(m.icc) : null;
    const o = rp ? orientation : m.orientation || 1;
    orientation = o;
    const swap = o >= 5 && o <= 8;
    width = swap ? m.height : m.width;
    height = swap ? m.width : m.height;
    if (rp) previewSize = [width, height];
  } catch (err) {
    return { error: err.userMessage || 'Görüntü çözülemedi', exif };
  }
  // RAW'ın asıl sensör ölçüsü (varsa EXIF'ten)
  let rawSize = null;
  if (kind === 'raw') {
    const ew = exif.ExifImageWidth || exif.ImageWidth;
    const eh = exif.ExifImageHeight || exif.ImageHeight;
    if (ew && eh) rawSize = [ew, eh];
  }
  return {
    width,
    height,
    orientation,
    format,
    icc,
    space,
    hasAlpha,
    rawPreview,
    previewSize,
    rawSize,
    takenAt: takenAtFrom(exif),
    camera: [exif.Make, exif.Model].filter(Boolean).join(' ').trim() || null,
    cameraSerial: exif.BodySerialNumber || exif.SerialNumber || null,
    lens: exif.LensModel || null,
    exposure: exif.ExposureTime ? { t: exif.ExposureTime, f: exif.FNumber, iso: exif.ISO, focal: exif.FocalLength } : null,
    copyright: exif.Copyright || null,
    artist: exif.Artist || null,
  };
}

/** ICC profilinin açıklama metnini çıkarır (desc etiketi). */
export function iccDescription(icc) {
  try {
    const tagCount = icc.readUInt32BE(128);
    for (let i = 0; i < tagCount; i++) {
      const off = 132 + i * 12;
      const sig = icc.slice(off, off + 4).toString('latin1');
      if (sig !== 'desc') continue;
      const o = icc.readUInt32BE(off + 4);
      const type = icc.slice(o, o + 4).toString('latin1');
      if (type === 'desc') {
        const n = icc.readUInt32BE(o + 8);
        return icc.slice(o + 12, o + 12 + n - 1).toString('latin1');
      }
      if (type === 'mluc') {
        const recLen = icc.readUInt32BE(o + 12);
        const strLen = icc.readUInt32BE(o + 20);
        const strOff = icc.readUInt32BE(o + 24);
        void recLen;
        const b = icc.slice(o + strOff, o + strOff + strLen);
        let s = '';
        for (let j = 0; j + 1 < b.length; j += 2) s += String.fromCharCode(b.readUInt16BE(j));
        return s;
      }
    }
  } catch {
    /* yok say */
  }
  return 'Bilinmeyen profil';
}

/** Küçük önizleme (uzun kenar `size`), yön düzeltilmiş, sRGB. */
export async function makeThumb(input, outFile, size = 480, quality = 78) {
  await fsp.mkdir(path.dirname(outFile), { recursive: true });
  const tmp = outFile + '.tmp';
  await sharp(input, { failOn: 'none' })
    .rotate()
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .toColorspace('srgb')
    .jpeg({ quality, mozjpeg: false })
    .toFile(tmp);
  await fsp.rename(tmp, outFile);
  return outFile;
}

/**
 * Basit kalite analizi küçük önizleme üzerinde (yöntem ve güven açıkça kaydedilir):
 *  - ortalama parlaklık ve kırpılmış piksel oranı
 *  - Laplace varyansı (keskinlik göstergesi)
 *  - 9×8 fark özeti (dHash) — seri benzerliği için
 */
export async function analyze(thumbFile) {
  const img = sharp(thumbFile).greyscale().resize(256, 256, { fit: 'inside' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let sum = 0;
  let dark = 0;
  let bright = 0;
  for (let i = 0; i < n; i++) {
    const v = data[i];
    sum += v;
    if (v < 12) dark++;
    if (v > 245) bright++;
  }
  const mean = sum / n / 255;
  // Laplace
  const w = info.width;
  const h = info.height;
  let lsum = 0;
  let lsq = 0;
  let cnt = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      lsum += l;
      lsq += l * l;
      cnt++;
    }
  }
  const lapVar = lsq / cnt - (lsum / cnt) ** 2;
  const dh = await dHash(thumbFile);
  return {
    method: 'Küçük önizlemede parlaklık ortalaması + Laplace varyansı (sezgisel, düşük güven)',
    mean: +mean.toFixed(3),
    darkClip: +(dark / n).toFixed(3),
    brightClip: +(bright / n).toFixed(3),
    sharpness: Math.round(lapVar),
    dhash: dh,
  };
}

export async function dHash(file) {
  const { data } = await sharp(file).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += data[y * 9 + x] > data[y * 9 + x + 1] ? '1' : '0';
  return BigInt('0b' + bits).toString(16).padStart(16, '0');
}

export function hamming(a, b) {
  if (!a || !b) return 64;
  let x = BigInt('0x' + a) ^ BigInt('0x' + b);
  let c = 0;
  while (x) {
    c += Number(x & 1n);
    x >>= 1n;
  }
  return c;
}

export function qualityFlags(q) {
  if (!q) return [];
  const f = [];
  if (q.mean < 0.12 || q.darkClip > 0.6) f.push({ key: 'karanlik', label: 'Aşırı karanlık olabilir' });
  if (q.mean > 0.88 || q.brightClip > 0.35) f.push({ key: 'parlak', label: 'Aşırı parlak olabilir' });
  if (q.sharpness < 60) f.push({ key: 'keskinlik', label: 'Düşük keskinlik adayı' });
  return f;
}

export { fs };
