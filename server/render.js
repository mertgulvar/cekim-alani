// Çıktı üretimi ve gerçek dosya doğrulaması.
// Sıra: (Adobe ara dosyası veya yön düzeltilmiş orijinal) → onaylı kadraj → tek ölçekli yeniden boyutlandırma → sRGB JPEG.
// Fotoğrafa çizgi, yazı, filigran veya logo eklenmez. Kılavuzlar yalnız arayüz katmanıdır.
import sharp from 'sharp';
import exifr from 'exifr';
import { FORMATS, toPixelCrop } from './crop.js';
import { iccDescription, extractRawPreview } from './imaging.js';

/** EXIF yön değerini açık işlemlerle uygular (RAW önizlemesi gibi EXIF'siz girdiler için). */
async function orientBuffer(buf, orientation) {
  let img = sharp(buf);
  switch (orientation) {
    case 2: img = img.flop(); break;
    case 3: img = img.rotate(180); break;
    case 4: img = img.flip(); break;
    case 5: img = sharp(await sharp(buf).rotate(90).toBuffer()).flop(); break;
    case 6: img = img.rotate(90); break;
    case 7: img = sharp(await sharp(buf).rotate(90).toBuffer()).flip(); break;
    case 8: img = img.rotate(270); break;
    default: break;
  }
  return img.png({ compressionLevel: 0 }).toBuffer();
}

/**
 * İşleme girdisini hazırlar ve yön düzeltilmiş boyutlarını döndürür.
 * source: { file, kind:'photo'|'raw'|'intermediate', orientation, orientationApplied }
 */
export async function prepareInput(source) {
  if (source.kind === 'raw') {
    const prev = await extractRawPreview(source.file);
    if (!prev) throw Object.assign(new Error('RAW önizlemesi yok'), { userMessage: 'RAW için önce Adobe ara dosyası gerekiyor.' });
    const oriented = await orientBuffer(prev, source.orientation || 1);
    const m = await sharp(oriented).metadata();
    return { input: oriented, W: m.width, H: m.height, autoOrient: false, rawPreview: true };
  }
  const m = await sharp(source.file).metadata();
  // Adobe çıktısı yönü fiziksel olarak uyguladıysa (orientation=1) tekrar uygulanmaz.
  const o = m.orientation || 1;
  const swap = o >= 5 && o <= 8;
  return { input: source.file, W: swap ? m.height : m.width, H: swap ? m.width : m.height, autoOrient: true, rawPreview: false };
}

/** Demo renk yaklaşımı — Adobe DEĞİL. Yalnız temel ton/doygunluk değerlerinden kaba bir önizleme. */
export function demoColorOps(img, params = {}) {
  const ev = Number(params.Exposure2012 ?? params.Exposure ?? 0) || 0;
  const contrast = (Number(params.Contrast2012 ?? params.Contrast ?? 0) || 0) / 100;
  const sat = (Number(params.Saturation ?? 0) || 0) / 100;
  const vib = (Number(params.Vibrance ?? 0) || 0) / 100;
  const temp = (Number(params.IncrementalTemperature ?? 0) || 0) / 100;
  const tint = (Number(params.IncrementalTint ?? 0) || 0) / 100;
  const gain = Math.pow(2, ev);
  const c = 1 + contrast * 0.6;
  const a = gain * c;
  const b = 128 * (1 - c);
  const r = a * (1 + temp * 0.12);
  const g = a * (1 - tint * 0.08);
  const bl = a * (1 - temp * 0.12);
  img = img.linear([r, g, bl], [b, b, b]);
  const s = 1 + sat + vib * 0.5;
  if (Math.abs(s - 1) > 0.001) img = img.modulate({ saturation: Math.max(0, s) });
  return img;
}

/**
 * Tek çıktı üretir. crop: { mode:'crop'|'pad', rect, padColor }
 * color: { mode:'none'|'demo'|'adobe', params }
 * Döner: { buffer, px, W, H, upscale }
 */
export async function renderOutput({ source, crop, formatKey, quality = 92, color = { mode: 'none' }, copyright = null, preview = null }) {
  const fmt = FORMATS[formatKey];
  const prep = await prepareInput(source);
  const { W, H } = prep;
  let img = sharp(prep.input, { failOn: 'error' });
  if (prep.autoOrient) img = img.rotate();
  const outW = preview ? Math.round(fmt.w * preview) : fmt.w;
  const outH = preview ? Math.round(fmt.h * preview) : fmt.h;
  let px;
  if (crop.mode === 'pad') {
    px = { left: 0, top: 0, width: W, height: H };
    const bg = hexToRgb(crop.padColor || '#000000');
    img = img.resize(outW, outH, { fit: 'contain', background: bg, kernel: 'lanczos3' });
  } else {
    px = toPixelCrop(crop.rect, W, H, fmt.aspect);
    img = img.extract(px).resize(outW, outH, { fit: 'fill', kernel: 'lanczos3' });
  }
  if (color.mode === 'demo') img = demoColorOps(img, color.params);
  img = img.toColorspace('srgb').removeAlpha();
  img = img.withIccProfile('srgb');
  if (copyright) img = img.withExif({ IFD0: { Copyright: copyright } });
  const buffer = await img.jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: false }).toBuffer();
  return { buffer, px, W, H, upscale: crop.mode === 'pad' ? Math.min(fmt.w / W, fmt.h / H) : fmt.h / px.height };
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, alpha: 1 };
}

/**
 * Gerçek dosya doğrulaması: çözücüden okunan format, tuval ölçüsü, yön, saydamlık, renk profili, GPS.
 * Uzantı veya bildirim yerine baytlardan karar verir.
 */
export async function verifyJpeg(buffer, expectW, expectH) {
  const problems = [];
  if (!buffer || buffer.length === 0) return { ok: false, problems: ['Sıfır bayt'] };
  if (!(buffer[0] === 0xff && buffer[1] === 0xd8)) problems.push('JPEG imzası yok');
  let m;
  try {
    m = await sharp(buffer).metadata();
    // tam kod çözme (bozuk dosya yakalama)
    await sharp(buffer, { failOn: 'warning' }).raw().toBuffer();
  } catch (e) {
    return { ok: false, problems: ['Çözülemedi: ' + e.message] };
  }
  if (m.format !== 'jpeg') problems.push(`Biçim ${m.format}, JPEG değil`);
  const o = m.orientation || 1;
  const vw = o >= 5 ? m.height : m.width;
  const vh = o >= 5 ? m.width : m.height;
  if (o !== 1) problems.push(`Yön etiketi ${o} — görünen ölçü tuvalden farklı`);
  if (vw !== expectW || vh !== expectH) problems.push(`Ölçü ${vw}×${vh}, beklenen ${expectW}×${expectH}`);
  if (m.hasAlpha) problems.push('Beklenmedik saydamlık');
  if (m.channels !== 3) problems.push(`Kanal sayısı ${m.channels}`);
  if (m.space !== 'srgb') problems.push(`Renk uzayı ${m.space}`);
  const icc = m.icc ? iccDescription(m.icc) : null;
  if (!icc || !/srgb/i.test(icc)) problems.push(`Renk profili sRGB değil (${icc || 'yok'})`);
  if ((m.bitsPerSample || 8) > 8) problems.push('8 bit SDR değil');
  let gps = false;
  try {
    const g = await exifr.gps(buffer);
    gps = !!(g && (g.latitude || g.longitude));
  } catch {
    gps = false;
  }
  if (gps) problems.push('GPS bilgisi var');
  return {
    ok: problems.length === 0,
    problems,
    width: vw,
    height: vh,
    bytes: buffer.length,
    icc,
    format: m.format,
  };
}
