// Seçki PDF'i ve kurgu listesi PDF'i. DejaVu Sans gömülür → Türkçe karakterler doğru.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { ensurePreview } from './projects.js';
import { deliveryItems } from './delivery.js';
import { edlRows } from './video.js';
import { UserError } from './util.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT = path.join(here, '..', 'assets', 'fonts', 'DejaVuSans.ttf');
const FONT_B = path.join(here, '..', 'assets', 'fonts', 'DejaVuSans-Bold.ttf');

function collect(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

function fitText(doc, text, width) {
  let t = String(text);
  if (doc.widthOfString(t) <= width) return t;
  while (t.length > 4 && doc.widthOfString(t + '…') > width) t = t.slice(0, -1);
  // uzun dosya adı: başı ve sonu korunur
  const full = String(text);
  const keep = Math.max(4, Math.floor(t.length / 2) - 1);
  return full.slice(0, keep) + '…' + full.slice(-keep);
}

/**
 * opts: { perPage: 6|12|20, orientation: 'portrait'|'landscape', includeNotes, version, ids? }
 * Numaralar teslim eşlemesiyle aynıdır: feed sırası 01…N.
 */
export async function contactSheetPdf(app, project, opts = {}) {
  const perPage = [6, 12, 20].includes(Number(opts.perPage)) ? Number(opts.perPage) : 12;
  const landscape = opts.orientation === 'landscape';
  const { rows } = deliveryItems(app, project.id);
  let items = rows.filter((r) => r.format === 'feed').map((r) => r.asset);
  if (opts.ids?.length) items = opts.ids.map((id) => app.db.assets[id]).filter(Boolean);
  if (!items.length) throw new UserError('Seçki PDF’i için seçilmiş kare yok');
  const doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 36, info: { Title: `${project.name} — seçki`, Producer: 'ÇEKİM ALANI' } });
  const done = collect(doc);
  doc.registerFont('r', FONT);
  doc.registerFont('b', FONT_B);
  const pw = doc.page.width;
  const ph = doc.page.height;
  const m = 36;
  const cols = { 6: landscape ? 3 : 2, 12: landscape ? 4 : 3, 20: landscape ? 5 : 4 }[perPage];
  const rowsN = Math.ceil(perPage / cols);
  const headerH = 54;
  const labelH = opts.includeNotes ? 30 : 18;
  const cellW = (pw - 2 * m) / cols;
  const cellH = (ph - 2 * m - headerH - 14) / rowsN;
  const pages = Math.ceil(items.length / perPage);
  const dateStr = new Date().toLocaleDateString('tr-TR', { timeZone: app.settings.timezone, day: '2-digit', month: 'long', year: 'numeric' });
  for (let pg = 0; pg < pages; pg++) {
    if (pg > 0) doc.addPage();
    doc.font('b').fontSize(15).fillColor('#111').text(project.name, m, m, { width: pw - 2 * m - 160, lineBreak: false, ellipsis: true });
    doc.font('r').fontSize(9).fillColor('#555').text(`${dateStr} · Sürüm ${opts.version || 'taslak'} · ${items.length} kare`, m, m + 20);
    doc.text(`Sayfa ${pg + 1}/${pages}`, pw - m - 150, m, { width: 150, align: 'right' });
    doc.moveTo(m, m + headerH - 12).lineTo(pw - m, m + headerH - 12).strokeColor('#ccc').lineWidth(0.5).stroke();
    const slice = items.slice(pg * perPage, (pg + 1) * perPage);
    for (let i = 0; i < slice.length; i++) {
      const a = slice[i];
      const n = pg * perPage + i + 1;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = m + col * cellW;
      const y = m + headerH + row * cellH;
      const boxW = cellW - 10;
      const boxH = cellH - labelH - 8;
      try {
        const f = await ensurePreview(app, a, 'thumb');
        const buf = await sharp(f).resize({ width: Math.round(boxW * 2.5), height: Math.round(boxH * 2.5), fit: 'inside' }).jpeg({ quality: 82 }).toBuffer();
        doc.image(buf, x, y, { fit: [boxW, boxH], align: 'center', valign: 'center' });
      } catch {
        doc.rect(x, y, boxW, boxH).fillColor('#eee').fill();
        doc.fillColor('#900').font('r').fontSize(8).text('Önizleme yok (kaynak bulunamadı)', x + 4, y + boxH / 2, { width: boxW - 8, align: 'center' });
      }
      doc.font('b').fontSize(9).fillColor('#111').text(String(n).padStart(2, '0'), x, y + boxH + 3, { lineBreak: false });
      doc.font('r').fontSize(8).fillColor('#333');
      const label = a.label || a.name;
      doc.text(fitText(doc, label, boxW - 22), x + 20, y + boxH + 4, { lineBreak: false });
      if (opts.includeNotes && a.note) {
        doc.fontSize(7).fillColor('#666').text(fitText(doc, a.note, boxW), x, y + boxH + 16, { lineBreak: false });
      }
    }
  }
  doc.end();
  return done;
}

export async function edlPdf(app, project) {
  const rows = edlRows(app, project);
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, info: { Title: `${project.name} — kurgu listesi` } });
  const done = collect(doc);
  doc.registerFont('r', FONT);
  doc.registerFont('b', FONT_B);
  doc.font('b').fontSize(14).text(`${project.name} — kurgu listesi`);
  doc.font('r').fontSize(8).fillColor('#555').text('Zamanlar kaynak başlangıcına göredir. TC: gömülü timecode (varsa). VFR dosyada kare numarası verilmez.');
  doc.moveDown(0.5);
  const cols = [
    ['#', 22, 'sira'],
    ['Klip', 130, 'klip'],
    ['Giriş', 70, 'giris'],
    ['Çıkış', 70, 'cikis'],
    ['Süre', 64, 'sure'],
    ['TC', 66, 'tcGiris'],
    ['Etiket', 74, 'etiket'],
    ['Not / alıntı', 280, 'not'],
  ];
  let y = doc.y;
  const x0 = 32;
  const head = () => {
    let x = x0;
    doc.font('b').fontSize(8).fillColor('#000');
    for (const [h, w] of cols) {
      doc.text(h, x, y, { width: w - 4, lineBreak: false });
      x += w;
    }
    y += 14;
  };
  head();
  doc.font('r').fontSize(8);
  for (const r of rows) {
    const noteText = [r.baslik, r.not, r.alinti && `“${r.alinti}”`].filter(Boolean).join(' · ');
    const h = Math.max(12, doc.heightOfString(noteText || ' ', { width: 276 }) + 2);
    if (y + h > doc.page.height - 32) {
      doc.addPage();
      y = 32;
      head();
      doc.font('r').fontSize(8);
    }
    let x = x0;
    for (const [, w, k] of cols) {
      const v = k === 'not' ? noteText : String(r[k] ?? '');
      doc.text(k === 'not' ? v : fitText(doc, v, w - 4), x, y, { width: w - 4, lineBreak: k === 'not' });
      x += w;
    }
    y += h + 2;
  }
  if (!rows.length) doc.text('Henüz işaret yok.');
  doc.end();
  return done;
}
