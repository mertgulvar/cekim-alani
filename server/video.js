// Video: ffprobe metadata, küçük resim, proxy ve işaret zamanları.
// Zamanlar dahili olarak tam sayı mikro saniye (µs) tutulur; fps rasyonel olarak saklanır.
// Değişken fps (VFR) dosyalarda kare numarası üretilmez.
import { execFile } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { newId, nowIso, UserError } from './util.js';

const pexec = promisify(execFile);
let ffAvail = null;

export async function ffmpegAvailable() {
  if (ffAvail !== null) return ffAvail;
  try {
    await pexec(process.env.FFPROBE || 'ffprobe', ['-version']);
    await pexec(process.env.FFMPEG || 'ffmpeg', ['-version']);
    ffAvail = true;
  } catch {
    ffAvail = false;
  }
  return ffAvail;
}

function parseRate(r) {
  if (!r || r === '0/0') return null;
  const [n, d] = r.split('/').map(Number);
  if (!d) return null;
  return { num: n, den: d, value: n / d };
}

export async function probeVideo(file) {
  if (!(await ffmpegAvailable())) {
    return { ffprobe: false, note: 'ffprobe bulunamadı — süre ve fps tarayıcıdan okunur' };
  }
  try {
    const { stdout } = await pexec(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { maxBuffer: 8 << 20 });
    const j = JSON.parse(stdout);
    const v = j.streams.find((s) => s.codec_type === 'video');
    const audio = j.streams.filter((s) => s.codec_type === 'audio');
    const tcStream = j.streams.find((s) => s.codec_tag_string === 'tmcd' || s.tags?.timecode);
    const timecode = v?.tags?.timecode || tcStream?.tags?.timecode || j.format?.tags?.timecode || null;
    const r = parseRate(v?.r_frame_rate);
    const avg = parseRate(v?.avg_frame_rate);
    // VFR tespiti: r_frame_rate ile avg_frame_rate belirgin farklıysa
    const vfr = !!(r && avg && Math.abs(r.value - avg.value) / r.value > 0.01);
    let rotation = 0;
    for (const sd of v?.side_data_list || []) if (sd.rotation != null) rotation = Number(sd.rotation);
    if (v?.tags?.rotate) rotation = Number(v.tags.rotate);
    const transfer = v?.color_transfer || null;
    const hdr = ['smpte2084', 'arib-std-b67'].includes(transfer);
    const durationUs = Math.round(Number(j.format?.duration || v?.duration || 0) * 1e6);
    const w = v?.width || null;
    const h = v?.height || null;
    const swap = Math.abs(rotation) % 180 === 90;
    return {
      ffprobe: true,
      durationUs,
      container: j.format?.format_name,
      codec: v?.codec_name || null,
      profile: v?.profile || null,
      width: w,
      height: h,
      displayWidth: swap ? h : w,
      displayHeight: swap ? w : h,
      rotation,
      orientation: (swap ? h : w) >= (swap ? w : h) ? 'yatay' : 'dikey',
      fps: avg && !vfr ? { num: avg.num, den: avg.den, value: +avg.value.toFixed(3) } : r ? { num: r.num, den: r.den, value: +r.value.toFixed(3) } : null,
      vfr,
      timecode,
      pixFmt: v?.pix_fmt || null,
      colorTransfer: transfer,
      colorPrimaries: v?.color_primaries || null,
      hdr,
      logHint: /log/i.test(JSON.stringify(v?.tags || {})),
      audio: audio.map((a) => ({ codec: a.codec_name, channels: a.channels, layout: a.channel_layout || null, sampleRate: Number(a.sample_rate) || null })),
      browserPlayable: ['h264', 'vp9', 'av1'].includes(v?.codec_name) && /yuv420p$/.test(v?.pix_fmt || 'yuv420p'),
    };
  } catch (e) {
    return { ffprobe: true, error: 'Video çözücüsü dosyayı okuyamadı: ' + (e.stderr || e.message).slice(0, 200) };
  }
}

export async function videoThumb(file, out, meta) {
  if (!(await ffmpegAvailable())) throw new Error('ffmpeg yok');
  await fsp.mkdir(path.dirname(out), { recursive: true });
  const t = meta?.durationUs ? Math.min(1, meta.durationUs / 2e6) : 0;
  await pexec(process.env.FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=480:480:force_original_aspect_ratio=decrease', '-q:v', '4', out]);
  return out;
}

/** Tarayıcıda oynatılamayan kaynak için H.264 proxy (kaynak kimliğine bağlı). Ses korunur. */
export async function makeProxy(file, out) {
  if (!(await ffmpegAvailable())) throw new UserError('Proxy için ffmpeg gerekli');
  await fsp.mkdir(path.dirname(out), { recursive: true });
  const tmp = out + '.part.mp4';
  await pexec(process.env.FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-i', file, '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-vf', 'scale=-2:720', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', tmp], { maxBuffer: 16 << 20 });
  await fsp.rename(tmp, out);
  return out;
}

/** Belirli bir zamandaki gerçek kareyi JPEG olarak çıkarır (Reels kapağı adayı). */
export async function grabFrame(file, us, out) {
  if (!(await ffmpegAvailable())) throw new UserError('Kare almak için ffmpeg gerekli');
  await fsp.mkdir(path.dirname(out), { recursive: true });
  await pexec(process.env.FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-ss', (us / 1e6).toFixed(6), '-i', file, '-frames:v', '1', '-q:v', '1', out]);
  return out;
}

// --- zaman gösterimi ------------------------------------------------------
export function formatTime(us) {
  if (us == null) return '';
  const totalMs = Math.round(us / 1000);
  const ms = totalMs % 1000;
  const s = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60;
  const h = Math.floor(totalMs / 3600000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Kare numarası yalnız sabit fps'te üretilir. */
export function frameAt(us, fps, vfr) {
  if (!fps || vfr) return null;
  return Math.floor((us * fps.num) / (fps.den * 1e6) + 1e-6);
}

/** Gömülü timecode varsa ona göre SMPTE zaman kodu (drop-frame ayrımı 29.97/59.94'te gösterilir). */
export function timecodeAt(us, meta) {
  if (!meta?.timecode || !meta.fps || meta.vfr) return null;
  const m = /^(\d{2}):(\d{2}):(\d{2})([:;])(\d{2})$/.exec(meta.timecode);
  if (!m) return null;
  const nominal = Math.round(meta.fps.value);
  const drop = m[4] === ';';
  const dropN = nominal === 60 ? 4 : 2;
  let startFrames = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * nominal + +m[5];
  if (drop) {
    const totalMin = +m[1] * 60 + +m[2];
    startFrames -= dropN * (totalMin - Math.floor(totalMin / 10));
  }
  let frames = startFrames + frameAt(us, meta.fps, false);
  if (drop) {
    // drop-frame: kare numarasından görüntü zaman koduna
    const per10 = nominal * 600 - dropN * 9;
    const d = Math.floor(frames / per10);
    const r = frames % per10;
    frames += dropN * 9 * d + (r > dropN ? dropN * Math.floor((r - dropN) / (nominal * 60 - dropN)) : 0);
  }
  const ff = frames % nominal;
  const ss = Math.floor(frames / nominal) % 60;
  const mm = Math.floor(frames / (nominal * 60)) % 60;
  const hh = Math.floor(frames / (nominal * 3600)) % 24;
  const p2 = (n) => String(n).padStart(2, '0');
  return `${p2(hh)}:${p2(mm)}:${p2(ss)}${drop ? ';' : ':'}${p2(ff)}`;
}

export function validateMarker(meta, m) {
  const dur = meta?.durationUs || null;
  const inUs = Math.round(Number(m.inUs));
  const outUs = m.outUs == null || m.outUs === '' ? null : Math.round(Number(m.outUs));
  if (!Number.isFinite(inUs) || inUs < 0) throw new UserError('Giriş zamanı geçersiz');
  if (dur && inUs > dur) throw new UserError('Giriş noktası dosya süresinin dışında');
  if (outUs != null) {
    if (!Number.isFinite(outUs) || outUs < 0) throw new UserError('Çıkış zamanı geçersiz');
    if (dur && outUs > dur) throw new UserError('Çıkış noktası dosya süresinin dışında');
    if (outUs <= inUs) throw new UserError('Çıkış noktası girişten önce — birini düzeltin');
  }
  return { inUs, outUs };
}

export function newMarker(asset, body) {
  const { inUs, outUs } = validateMarker(asset.meta, body);
  return {
    id: newId('mrk_'),
    assetId: asset.id,
    inUs,
    outUs,
    kind: outUs == null ? 'an' : 'aralik',
    category: body.category || 'Oyun anı',
    label: body.label || '',
    note: body.note || '',
    quote: body.quote || '',
    backupAssetId: body.backupAssetId || null,
    sourceSha: asset.sha256,
    createdAt: nowIso(),
  };
}

function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Premiere kurgu referansı — UTF-8 BOM'lu CSV (Excel ve Premiere'de Türkçe karakter korunur). */
export function edlRows(app, project) {
  const markers = [];
  for (const a of Object.values(app.db.assets)) {
    if (a.projectId !== project.id || a.kind !== 'video') continue;
    for (const m of a.markers || []) markers.push({ m, a });
  }
  const order = project.edl?.length ? project.edl : [];
  const pos = new Map(order.map((id, i) => [id, i]));
  markers.sort((x, y) => (pos.get(x.m.id) ?? 1e9) - (pos.get(y.m.id) ?? 1e9) || x.a.name.localeCompare(y.a.name, 'tr') || x.m.inUs - y.m.inUs);
  return markers.map(({ m, a }, i) => {
    const backup = m.backupAssetId ? app.db.assets[m.backupAssetId] : null;
    return {
      sira: i + 1,
      klip: a.name,
      konum: a.sourcePath,
      giris: formatTime(m.inUs),
      cikis: m.outUs != null ? formatTime(m.outUs) : '',
      sure: m.outUs != null ? formatTime(m.outUs - m.inUs) : 'tek kare',
      tcGiris: timecodeAt(m.inUs, a.meta) || '',
      tcCikis: m.outUs != null ? timecodeAt(m.outUs, a.meta) || '' : '',
      kare: frameAt(m.inUs, a.meta.fps, a.meta.vfr) ?? (a.meta.vfr ? 'VFR — kare no yok' : ''),
      fps: a.meta.fps ? `${a.meta.fps.value}${a.meta.vfr ? ' (değişken)' : ''}` : 'Bilinmiyor',
      etiket: m.category,
      baslik: m.label,
      not: m.note,
      alinti: m.quote,
      yedek: backup ? backup.name : '',
      kaynakDegisti: m.sourceSha && m.sourceSha !== a.sha256 ? 'EVET' : '',
    };
  });
}

export function edlCsv(rows) {
  const head = ['Sıra', 'Klip', 'Beklenen konum', 'Giriş (kaynak)', 'Çıkış (kaynak)', 'Süre', 'Giriş TC', 'Çıkış TC', 'Kare', 'FPS', 'Etiket', 'Başlık', 'Not', 'Alıntı (özgün dil)', 'Yedek klip', 'Kaynak değişti'];
  const keys = ['sira', 'klip', 'konum', 'giris', 'cikis', 'sure', 'tcGiris', 'tcCikis', 'kare', 'fps', 'etiket', 'baslik', 'not', 'alinti', 'yedek', 'kaynakDegisti'];
  const lines = [head.map(csvCell).join(',')];
  for (const r of rows) lines.push(keys.map((k) => csvCell(r[k])).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export function edlMarkdown(project, rows) {
  const out = [`# ${project.name} — kurgu listesi`, '', `Oluşturma: ${new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}`, '', 'Zamanlar kaynak başlangıcına göredir (SS:DD:SS.mmm). Gömülü timecode varsa ayrı sütunda.', ''];
  out.push('| # | Klip | Giriş | Çıkış | Süre | TC | Etiket | Not |');
  out.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    out.push(`| ${r.sira} | ${esc(r.klip)} | ${r.giris} | ${r.cikis || '—'} | ${r.sure} | ${r.tcGiris || '—'} | ${esc(r.etiket)}${r.baslik ? ' · ' + esc(r.baslik) : ''} | ${esc([r.not, r.alinti && `“${r.alinti}”`].filter(Boolean).join(' '))} |`);
  }
  out.push('', '> Bu liste bir referanstır. Premiere içe aktarması bu sürümde doğrulanmadı; klipleri listeye göre elle yerleştirin.');
  return out.join('\n') + '\n';
}

/** 9:16 dikey klip dışa aktarma (isteğe bağlı): kadraj x merkez oranı, ses korunur, sonuç doğrulanır. */
export async function exportVertical(file, out, { inUs, outUs, centerX = 0.5 }, meta) {
  if (!(await ffmpegAvailable())) throw new UserError('ffmpeg gerekli');
  if (meta.hdr) throw new UserError('HDR kaynak: tutarlı renk yönetimi kurulmadığı için MP4 dönüştürme bekletiliyor');
  await fsp.mkdir(path.dirname(out), { recursive: true });
  const dw = meta.displayWidth;
  const dh = meta.displayHeight;
  const cw = Math.min(dw, Math.round((dh * 9) / 16 / 2) * 2);
  const ch = Math.min(dh, Math.round((cw * 16) / 9 / 2) * 2);
  const x = Math.max(0, Math.min(dw - cw, Math.round(centerX * dw - cw / 2)));
  const y = Math.round((dh - ch) / 2);
  const args = ['-y', '-v', 'error', '-ss', (inUs / 1e6).toFixed(6), '-i', file];
  if (outUs != null) args.push('-t', ((outUs - inUs) / 1e6).toFixed(6));
  args.push('-map', '0:v:0', '-map', '0:a?', '-vf', `crop=${cw}:${ch}:${x}:${y},scale=1080:1920:flags=lanczos,setsar=1`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out + '.part.mp4');
  await pexec(process.env.FFMPEG || 'ffmpeg', args, { maxBuffer: 16 << 20 });
  await fsp.rename(out + '.part.mp4', out);
  const check = await probeVideo(out);
  const problems = [];
  if (check.displayWidth !== 1080 || check.displayHeight !== 1920) problems.push(`Ölçü ${check.displayWidth}×${check.displayHeight}`);
  if (outUs != null && Math.abs(check.durationUs - (outUs - inUs)) > 100000) problems.push('Süre beklenenden farklı');
  if (meta.audio?.length && !check.audio?.length) problems.push('Ses kaybolmuş');
  return { ok: !problems.length, problems, meta: check };
}
