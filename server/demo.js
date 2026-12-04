// Sentetik demo: kullanıcı medyası olmadan, orijinal çözünürlükte (6000×4000) üretilmiş test kareleri.
// Tüm demo verisi açıkça "DEMO" etiketlidir; gerçek Adobe çıktısı sayılmaz.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { exists, nowIso, UserError } from './util.js';
import { createProject, importPaths } from './projects.js';
import { addPreset } from './xmp.js';
import { setProjectPreset, scanAdobeJob } from './adobe.js';
import { demoColorOps, prepareInput } from './render.js';
import { ffmpegAvailable } from './video.js';
import { createTask } from './tasks.js';
import { DEFAULT_VIDEO_CATEGORIES } from './templates.js';

const pexec = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
export const DEMO_XMP_DIR = path.join(here, '..', 'ornekler', 'xmp');

// deterministik sözde rastgele
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function player({ x, y, h, jersey = '#f5c400', trim = '#0b1f4d', num = '10', skin = '#c68a5a', facing = 1, arm = 0 }) {
  // x,y: ayakların orta noktası (px), h: boy (px)
  const head = h * 0.13;
  const bodyW = h * 0.26;
  const bodyH = h * 0.34;
  const top = y - h;
  const cx = x;
  const legH = h * 0.42;
  const armLen = h * 0.33;
  const armAng = arm * Math.PI;
  const ax = cx + facing * (bodyW / 2) + Math.cos(-Math.PI / 2 + armAng) * armLen * facing;
  const ay = top + head * 2 + Math.sin(-Math.PI / 2 + armAng) * armLen;
  return `
  <g>
    <rect x="${cx - bodyW * 0.42}" y="${top + head * 2 + bodyH - 4}" width="${bodyW * 0.32}" height="${legH}" rx="${bodyW * 0.1}" fill="${trim}"/>
    <rect x="${cx + bodyW * 0.1}" y="${top + head * 2 + bodyH - 4}" width="${bodyW * 0.32}" height="${legH}" rx="${bodyW * 0.1}" fill="${trim}"/>
    <rect x="${cx - bodyW / 2}" y="${top + head * 2}" width="${bodyW}" height="${bodyH}" rx="${bodyW * 0.15}" fill="${jersey}"/>
    <text x="${cx}" y="${top + head * 2 + bodyH * 0.68}" font-family="DejaVu Sans, Arial" font-weight="bold" font-size="${bodyH * 0.5}" text-anchor="middle" fill="${trim}">${num}</text>
    <line x1="${cx + facing * bodyW / 2}" y1="${top + head * 2.3}" x2="${ax}" y2="${ay}" stroke="${skin}" stroke-width="${bodyW * 0.18}" stroke-linecap="round"/>
    <line x1="${cx - facing * bodyW / 2}" y1="${top + head * 2.3}" x2="${cx - facing * bodyW * 0.8}" y2="${top + head * 2 + bodyH * 0.9}" stroke="${skin}" stroke-width="${bodyW * 0.18}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${top + head}" r="${head}" fill="${skin}"/>
  </g>`;
}

function ball(x, y, r) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#e2701c"/><path d="M${x - r} ${y} H${x + r} M${x} ${y - r} V${y + r}" stroke="#4a2408" stroke-width="${r * 0.08}"/>`;
}

function courtSvg(W, H, content, { dark = 0 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3142"/><stop offset="0.45" stop-color="#4a5266"/><stop offset="0.46" stop-color="#c9924f"/><stop offset="1" stop-color="#a8733a"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  ${Array.from({ length: 24 }, (_, i) => `<rect x="${i * W / 24}" y="${H * 0.08}" width="${W / 30}" height="${H * 0.3}" fill="#363c4f" opacity="0.6"/>`).join('')}
  <line x1="0" y1="${H * 0.8}" x2="${W}" y2="${H * 0.8}" stroke="#f4efe6" stroke-width="${H * 0.006}"/>
  <ellipse cx="${W * 0.5}" cy="${H * 0.82}" rx="${W * 0.18}" ry="${H * 0.06}" fill="none" stroke="#f4efe6" stroke-width="${H * 0.005}"/>
  ${content}
  ${dark ? `<rect width="100%" height="100%" fill="#000" opacity="${dark}"/>` : ''}
</svg>`;
}

function stageSvg(W, H, content, { spot = 0.5, intensity = 1 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <radialGradient id="s" cx="${spot}" cy="0.35" r="0.45"><stop offset="0" stop-color="#fff6d8" stop-opacity="${0.95 * intensity}"/><stop offset="0.5" stop-color="#7a3fbf" stop-opacity="${0.35 * intensity}"/><stop offset="1" stop-color="#05030a" stop-opacity="1"/></radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="#05030a"/>
  <rect width="100%" height="100%" fill="url(#s)"/>
  ${content}
  <rect x="0" y="${H * 0.86}" width="${W}" height="${H * 0.14}" fill="#0b0b10"/>
  ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i + 0.5) * W / 40}" cy="${H * 0.9}" r="${H * 0.03}" fill="#111119"/>`).join('')}
</svg>`;
}

async function writeJpeg(svg, file, { W, H, takenAt, camera = ['Sony', 'ILCE-7M4'], orientation = 1, blur = 0 }) {
  // SVG yarı yoğunlukta çizilip tam ölçüye büyütülür (librsvg 6000×4000'de yavaş); çıktı yine tam ölçü.
  // Ara adımlar ham piksel tamponuyla yapılır (PNG sıkıştırması yok).
  let { data, info } = await sharp(Buffer.from(svg), { density: 36 }).resize(W, H, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = () => ({ raw: { width: info.width, height: info.height, channels: info.channels } });
  if (blur) ({ data, info } = await sharp(data, raw()).blur(blur).raw().toBuffer({ resolveWithObject: true }));
  if (orientation === 6) ({ data, info } = await sharp(data, raw()).rotate(270).raw().toBuffer({ resolveWithObject: true })); // saklanan pikseller döndürülmüş, EXIF 6 ile düz görünür
  const dt = takenAt ? takenAt.replace(/-/g, ':').replace('T', ' ').slice(0, 19) : null;
  const sub = takenAt ? String(Number(takenAt.slice(20, 23)) || 0).padStart(3, '0') : null;
  const exif = { IFD0: { Make: camera[0], Model: camera[1], Software: 'CEKIM ALANI sentetik demo' } };
  if (dt) exif.IFD2 = { DateTimeOriginal: dt, SubSecTimeOriginal: sub };
  await sharp(data, raw()).withExif(exif).withMetadata({ orientation }).jpeg({ quality: 88 }).toFile(file);
}

function fmtTime(base, ms) {
  const d = new Date(Date.parse(base) + ms);
  return d.toISOString().replace('Z', '');
}

/** Maç günü: seriler, kenarda tek oyuncu, iki oyunculu yatay kare, top koruma, karanlık/bulanık, tekrar, RAW benzeri çift. */
export async function generateMatch(dir, { count = 30 } = {}) {
  await fsp.mkdir(dir, { recursive: true });
  const W = 6000;
  const H = 4000;
  const truth = {};
  const base = '2026-12-04T19:30:00.000';
  const r = rng(42);
  let n = 0;
  let t = 0;
  const bursts = [
    { len: 6, kind: 'single-center', gap: 2200 },
    { len: 5, kind: 'single-edge', gap: 2500 },
    { len: 5, kind: 'two-players', gap: 3000 },
    { len: 4, kind: 'ball-far', gap: 2000 },
    { len: 4, kind: 'single-portrait', gap: 2600 },
    { len: 3, kind: 'dark', gap: 2400 },
    { len: 3, kind: 'blur', gap: 2400 },
  ];
  let made = 0;
  for (const b of bursts) {
    t += b.gap * 4;
    for (let i = 0; i < b.len && made < count; i++) {
      n++;
      made++;
      t += 120 + Math.round(r() * 60);
      const name = `DSC0${String(1000 + n)}.JPG`;
      const file = path.join(dir, name);
      const h = H * 0.62;
      let content = '';
      const subjects = [];
      const protects = [];
      let orientation = 1;
      let blur = 0;
      let dark = 0;
      let direction = null;
      let width = W;
      let height = H;
      const dx = i * 90;
      const box = (px, py, ph) => ({ x: (px - ph * 0.2) / width, y: (py - ph) / height, w: (ph * 0.4) / width, h: ph / height });
      if (b.kind === 'single-center' || b.kind === 'dark' || b.kind === 'blur') {
        const px = 2700 + dx;
        const py = H * 0.92;
        content = player({ x: px, y: py, h, num: '7', arm: 0.15 }) + ball(px + h * 0.28, py - h * 0.95, 70);
        subjects.push(box(px, py, h));
        direction = 'right';
        if (b.kind === 'dark') dark = 0.86;
        if (b.kind === 'blur') blur = 18;
      } else if (b.kind === 'single-edge') {
        const px = 5550 + dx * 0.3;
        const py = H * 0.93;
        content = player({ x: px, y: py, h, num: '23', facing: -1, arm: 0.2 });
        subjects.push(box(px, py, h));
        direction = 'left';
      } else if (b.kind === 'two-players') {
        const p1 = 1700 + dx;
        const p2 = 4300 - dx;
        content = player({ x: p1, y: H * 0.92, h, num: '5' }) + player({ x: p2, y: H * 0.94, h: h * 1.02, num: '14', jersey: '#ffffff', trim: '#8a1020', facing: -1 });
        subjects.push(box(p1, H * 0.92, h), box(p2, H * 0.94, h * 1.02));
      } else if (b.kind === 'ball-far') {
        const px = 800 + dx;
        const py = H * 0.92;
        const bx = 5450;
        const by = 1100;
        content = player({ x: px, y: py, h, num: '9', arm: 0.3 }) + ball(bx, by, 90);
        subjects.push(box(px, py, h));
        protects.push({ x: (bx - 110) / W, y: (by - 110) / H, w: 220 / W, h: 220 / H });
        direction = 'right';
      } else if (b.kind === 'single-portrait') {
        width = 4000;
        height = 6000;
        orientation = 6;
        const px = 2000 + dx * 0.5;
        const py = 6000 * 0.9;
        const ph = 6000 * 0.55;
        content = player({ x: px, y: py, h: ph, num: '33', arm: 0.1 }) + ball(px - ph * 0.3, py - ph * 1.02, 80);
        subjects.push({ x: (px - ph * 0.2) / 4000, y: (py - ph) / 6000, w: (ph * 0.4) / 4000, h: ph / 6000 });
        protects.push({ x: (px - ph * 0.3 - 100) / 4000, y: (py - ph * 1.02 - 100) / 6000, w: 200 / 4000, h: 200 / 6000 });
      }
      const svg = courtSvg(width, height, content, { dark });
      await writeJpeg(svg, file, { W: width, H: height, takenAt: fmtTime(base, t), orientation, blur });
      truth[name] = { subjects, protects, direction, scene: b.kind };
    }
  }
  // birebir kopya (aynı baytlar, farklı ad)
  const first = path.join(dir, 'DSC01001.JPG');
  await fsp.copyFile(first, path.join(dir, 'DSC01001_kopya.JPG'));
  truth['DSC01001_kopya.JPG'] = truth['DSC01001.JPG'];
  // RAW benzeri çift: TIFF başlıklı kapsayıcıda gömülü JPEG önizlemesi (gerçek Sony RAW DEĞİL)
  const prev = await sharp(first).rotate().resize(1616, 1080, { fit: 'inside' }).jpeg({ quality: 90 }).toBuffer();
  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]);
  await fsp.writeFile(path.join(dir, 'DSC01001.ARW'), Buffer.concat([header, Buffer.alloc(2048), prev, Buffer.alloc(4096)]));
  // hatalı ve desteklenmeyen örnekler
  await fsp.writeFile(path.join(dir, 'bozuk_kart_okuma.JPG'), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]));
  await sharp({ create: { width: 1200, height: 1500, channels: 3, background: '#3c6' } }).png().toFile(path.join(dir, 'yanlis_uzanti.jpg'));
  truth['yanlis_uzanti.jpg'] = { subjects: [], protects: [], scene: 'wrong-ext' };
  await fsp.writeFile(path.join(dir, 'notlar.txt'), 'Sentetik demo — desteklenmeyen dosya örneği\n');
  await fsp.writeFile(path.join(dir, 'demo-dogruluk.json'), JSON.stringify(truth, null, 2));
  return { dir, truth };
}

/** Konser: karanlık sahne, sert spot, kasıtlı bulanıklık. */
export async function generateConcert(dir, { count = 12 } = {}) {
  await fsp.mkdir(dir, { recursive: true });
  const W = 6000;
  const H = 4000;
  const truth = {};
  const base = '2026-11-28T22:10:00.000';
  let t = 0;
  for (let i = 0; i < count; i++) {
    t += i % 4 === 0 ? 9000 : 300;
    const name = `KONSER_${String(i + 1).padStart(3, '0')}.JPG`;
    const px = 2400 + (i % 4) * 300;
    const h = H * 0.58;
    const spot = 0.3 + (i % 5) * 0.1;
    const intensity = i % 3 === 0 ? 1.4 : i % 3 === 1 ? 0.5 : 0.9;
    const content = player({ x: px, y: H * 0.88, h, jersey: '#1d1d1d', trim: '#cfcfcf', num: '', skin: '#d9a07a', arm: 0.4 });
    const svg = stageSvg(W, H, content, { spot, intensity });
    await writeJpeg(svg, path.join(dir, name), { W, H, takenAt: fmtTime(base, t), camera: ['Sony', 'ILCE-1'], blur: i === 5 ? 12 : 0 });
    truth[name] = { subjects: [{ x: (px - h * 0.2) / W, y: (H * 0.88 - h) / H, w: (h * 0.4) / W, h: h / H }], protects: [], direction: null, scene: intensity > 1 ? 'spot' : intensity < 0.6 ? 'low-light' : 'stage' };
  }
  await fsp.writeFile(path.join(dir, 'demo-dogruluk.json'), JSON.stringify(truth, null, 2));
  return { dir, truth };
}

/** Röportaj klipleri: 25 fps (timecode'lu), 29.97 fps drop-frame, VFR ve dikey (dönüş meta verili). */
export async function generateClips(dir) {
  await fsp.mkdir(dir, { recursive: true });
  if (!(await ffmpegAvailable())) return { dir, clips: [], note: 'ffmpeg yok — klip üretilmedi' };
  const ff = process.env.FFMPEG || 'ffmpeg';
  const clips = [];
  const run = (args) => pexec(ff, ['-y', '-v', 'error', ...args], { maxBuffer: 16 << 20 });
  const a = path.join(dir, 'ROPORTAJ_A_25fps.mp4');
  if (!(await exists(a))) await run(['-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '14', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-timecode', '10:00:00:00', a]);
  clips.push(a);
  const b = path.join(dir, 'ROPORTAJ_B_2997df.mov');
  if (!(await exists(b))) await run(['-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30000/1001', '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=48000', '-t', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '1', '-timecode', '01:00:00;00', b]);
  clips.push(b);
  const c = path.join(dir, 'TELEFON_VFR.mp4');
  if (!(await exists(c))) await run(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '8', '-vf', "select='not(between(n,40,70))+not(mod(n,2))'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', c]);
  clips.push(c);
  const d0 = path.join(dir, '_dikey_ham.mp4');
  const d = path.join(dir, 'DIKEY_KLIP.mp4');
  if (!(await exists(d))) {
    await run(['-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=330', '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', d0]);
    try {
      await run(['-display_rotation', '90', '-i', d0, '-c', 'copy', d]);
    } catch {
      await fsp.copyFile(d0, d);
    }
    await fsp.rm(d0, { force: true });
  }
  clips.push(d);
  return { dir, clips };
}

async function loadDemoPresets(app) {
  const out = {};
  for (const f of ['DEMO_Mac_Gunu_Sicak.xmp', 'DEMO_Konser_Mor.xmp', 'DEMO_Kirpmali_Preset.xmp', 'DEMO_Yan_Dosya_DSC01001.xmp']) {
    const file = path.join(DEMO_XMP_DIR, f);
    if (await exists(file)) out[f] = addPreset(app, { fileName: f, content: await fsp.readFile(file) });
  }
  return out;
}

/**
 * Örnek projeleri oluşturur. which: 'mac' | 'konser' | 'roportaj' | 'hepsi'
 * Demo kaynakları kütüphanenin "demo-kaynak" klasörüne yazılır (Git'e girmez).
 */
export function createDemo(app, { which = 'hepsi', count = 30, wait = false } = {}) {
  const job = app.startJob({ type: 'demo', title: 'Örnek projeler hazırlanıyor', params: { which } }, async (ctx) => {
    const root = path.join(app.dir, 'demo-kaynak');
    const presets = await loadDemoPresets(app);
    const tplByKey = (k) => Object.values(app.db.templates).find((t) => t.builtinKey === k)?.id || null;
    const created = [];
    const imports = [];
    app.settings.demoHidden = false;
    const steps = which === 'hepsi' ? 3 : 1;
    let step = 0;
    if (which === 'mac' || which === 'hepsi') {
      ctx.progress(step, steps, 'Maç günü kareleri üretiliyor (6000×4000)…');
      const { dir, truth } = await generateMatch(path.join(root, 'mac-gunu'), { count });
      const p = createProject(app, { name: 'DEMO · Maç günü (basketbol)', templateId: tplByKey('mac-gunu'), eventDate: '2026-12-04', isDemo: true, brief: 'Kapağa yakın plan, formanın numarası açık görünsün. 4:5 feed 20 kare, 3 Story, 1 Reels kapağı.' });
      p.naming.eventCode = 'FB_MAC_DEMO';
      if (presets['DEMO_Mac_Gunu_Sicak.xmp']) setProjectPreset(app, p.id, presets['DEMO_Mac_Gunu_Sicak.xmp'].id);
      p.colorMode = 'crop_only';
      imports.push(importPaths(app, p.id, [dir], { demoTruth: truth }));
      created.push(p.id);
      ctx.progress(++step, steps);
    }
    if (which === 'konser' || which === 'hepsi') {
      ctx.progress(step, steps, 'Konser kareleri üretiliyor…');
      const { dir, truth } = await generateConcert(path.join(root, 'konser'), { count: 12 });
      const p = createProject(app, { name: 'DEMO · Konser (loş sahne)', templateId: tplByKey('konser'), eventDate: '2026-11-28', isDemo: true });
      p.naming.eventCode = 'KONSER_DEMO';
      if (presets['DEMO_Konser_Mor.xmp']) setProjectPreset(app, p.id, presets['DEMO_Konser_Mor.xmp'].id);
      p.colorMode = 'crop_only';
      imports.push(importPaths(app, p.id, [dir], { demoTruth: truth }));
      created.push(p.id);
      ctx.progress(++step, steps);
    }
    if (which === 'roportaj' || which === 'hepsi') {
      ctx.progress(step, steps, 'Röportaj klipleri üretiliyor…');
      const { dir } = await generateClips(path.join(root, 'roportaj'));
      const p = createProject(app, { name: 'DEMO · Alçak Tekme röportaj', templateId: tplByKey('alcak-tekme'), eventDate: '2026-12-01', isDemo: true });
      p.naming.eventCode = 'ALCAK_TEKME_DEMO';
      p.videoCategories = [...DEFAULT_VIDEO_CATEGORIES];
      if (await exists(dir)) imports.push(importPaths(app, p.id, [dir]));
      created.push(p.id);
      ctx.progress(++step, steps);
    }
    if (!Object.values(app.db.tasks).some((t) => t.title.startsWith('DEMO:'))) {
      createTask(app, { title: 'DEMO: Maçtan 20 kare seç', priority: 'high', dueDate: todayIso(app), projectId: created[0] || null, tags: ['demo'] });
      createTask(app, { title: 'DEMO: Gabriel röportajına kapak hazırla', tags: ['demo'], checklist: [{ id: 'c1', text: 'Kapak karesini seç', done: false }, { id: 'c2', text: 'ZIP açılıyor mu?', done: false }] });
    }
    ctx.progress(steps, steps, 'İçe alma bitiriliyor…');
    await Promise.all(imports.map((j) => j._promise));
    app.settings.lastProjectId = created[0] || app.settings.lastProjectId;
    app.save();
    return { projects: created, jobs: imports.map((j) => j.id), createdAt: nowIso() };
  });
  if (wait) return job._promise.then((j) => {
    if (j.status !== 'done') throw new Error(j.error || 'Demo oluşturulamadı');
    return j.result;
  });
  return job;
}

function todayIso(app) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: app.settings.timezone }).format(new Date());
}

/**
 * Adobe'siz ortam için ara dosya simülasyonu: gönderilen dosyalardan tam boy, yönü fiziksel uygulanmış
 * JPEG üretir ve "gelen/" klasörüne Lightroom'un yapacağı adla yazar. Çıktılar DEMO olarak işaretlenir.
 */
export async function simulateAdobe(app, jobId) {
  const job = app.db.adobeJobs[jobId];
  if (!job) throw new UserError('Adobe işi bulunamadı', 404);
  const preset = app.db.presets[job.presetId];
  for (const it of job.items) {
    const src = path.join(job.sendDir, it.sentName);
    const kind = /\.(arw|cr2|cr3|nef|raf|dng|orf|rw2)$/i.test(src) ? 'raw' : 'photo';
    const asset = app.db.assets[it.processingAssetId] || app.db.assets[it.assetId];
    const { input, autoOrient } = await prepareInput({ file: src, kind, orientation: asset?.meta?.orientation });
    let img = sharp(input);
    if (autoOrient) img = img.rotate();
    img = demoColorOps(img, preset?.settings || {});
    const outName = it.sentName.replace(/\.[^.]+$/, '.jpg');
    await img.toColorspace('srgb').withIccProfile('srgb').jpeg({ quality: 95 }).toFile(path.join(job.receiveDir, outName));
  }
  job.simulated = true;
  app.save();
  const report = await scanAdobeJob(app, jobId);
  for (const m of report.matched) {
    const a = app.db.assets[m.assetId];
    for (const i of a.intermediates || []) if (i.jobId === jobId) i.isDemo = true;
  }
  app.save();
  return { ...report, simulated: true, note: 'DEMO: Bu ara dosyalar gerçek Adobe çıktısı değildir.' };
}
