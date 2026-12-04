// Toplu isimlendirme. Önizleme ve son dosya adı AYNI fonksiyondan gelir.
// Windows/macOS ile uyumsuz karakterler görünür bir kuralla değiştirilir:
//   < > : " / \ | ? *  ve kontrol karakterleri → "-" ;  baştaki/sondaki nokta ve boşluk silinir ;
//   Windows'a ayrılmış adlar (CON, PRN, AUX, NUL, COM1…) → sonuna "_" eklenir.
// Türkçe karakterler korunur (ç ş ğ ü ö ı İ). İstenirse ASCII'ye çevrilebilir.

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const ASCII_MAP = { ç: 'c', Ç: 'C', ş: 's', Ş: 'S', ğ: 'g', Ğ: 'G', ü: 'u', Ü: 'U', ö: 'o', Ö: 'O', ı: 'i', İ: 'I' };

export const NAMING_RULE_TEXT = 'Uyumsuz karakterler (< > : " / \\ | ? * ve kontrol karakterleri) "-" olur; baştaki/sondaki nokta ve boşluk silinir; CON, NUL gibi ayrılmış adlara "_" eklenir.';

export function sanitizeName(s, { ascii = false, separator = '_' } = {}) {
  let out = String(s ?? '').normalize('NFC');
  if (ascii) out = out.replace(/[çÇşŞğĞüÜöÖıİ]/g, (c) => ASCII_MAP[c]);
  out = out.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-');
  out = out.replace(/\s+/g, separator === ' ' ? ' ' : separator);
  out = out.replace(/^[.\s]+|[.\s]+$/g, '');
  if (RESERVED.test(out)) out += '_';
  if (!out) out = 'adsiz';
  return out.slice(0, 120);
}

export const PATTERNS = {
  original: { key: 'original', label: 'Orijinal adı koru' },
  event_seq: { key: 'event_seq', label: 'Etkinlik + sıra' },
  date_event_seq: { key: 'date_event_seq', label: 'Tarih + etkinlik + sıra' },
  custom: { key: 'custom', label: 'Özel şablon' },
};

/** Proje saat diliminde YYYYMMDD. */
export function dateInTz(iso, tz = 'Europe/Istanbul') {
  const d = iso ? new Date(iso) : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}${g('month')}${g('day')}`;
}

/**
 * items: [{ assetId, originalName, format, suffix }] — teslim sırasına göre.
 * opts: { pattern, eventCode, date, tz, separator, ascii, seqPad, carouselPrefix, customTemplate }
 * Özel şablon belirteçleri: {ETKINLIK} {TARIH} {SIRA} {FORMAT} {ORIJINAL}
 * Döner: [{ ...item, name, conflictResolved }] + conflicts sayısı.
 */
export function planNames(items, opts = {}) {
  const sep = opts.separator ?? '_';
  const pad = opts.seqPad ?? 2;
  const ascii = !!opts.ascii;
  const event = sanitizeName(opts.eventCode || 'PROJE', { ascii, separator: sep });
  const date = opts.date ? dateInTz(opts.date, opts.tz) : dateInTz(null, opts.tz);
  const used = new Map();
  let conflicts = 0;
  const out = [];
  const seqByFormat = {};
  for (const it of items) {
    const fk = it.format || 'feed';
    seqByFormat[fk] = (seqByFormat[fk] || 0) + 1;
    const seq = String(it.seq ?? seqByFormat[fk]).padStart(pad, '0');
    const orig = sanitizeName(stripExt(it.originalName || 'kare'), { ascii, separator: sep });
    const suffix = it.suffix || '';
    let base;
    switch (opts.pattern) {
      case 'event_seq':
        base = [event, seq, suffix].filter(Boolean).join(sep);
        break;
      case 'date_event_seq':
        base = [date, event, seq, suffix].filter(Boolean).join(sep);
        break;
      case 'custom': {
        const t = opts.customTemplate || '{ETKINLIK}_{SIRA}_{FORMAT}';
        base = t
          .replace(/\{ETKINLIK\}/g, event)
          .replace(/\{TARIH\}/g, date)
          .replace(/\{SIRA\}/g, seq)
          .replace(/\{FORMAT\}/g, suffix)
          .replace(/\{ORIJINAL\}/g, orig);
        base = sanitizeName(base, { ascii, separator: sep });
        break;
      }
      case 'original':
      default:
        base = orig;
        break;
    }
    if (opts.carouselPrefix && it.format === 'carousel') base = `${seq}${sep}${base}`;
    let name = `${base}.jpg`;
    const key = name.toLocaleLowerCase('tr-TR');
    if (used.has(key)) {
      conflicts++;
      // kimliği koruyan, tekrar edilebilir çözüm: kaynak kimliğinin ilk 6 karakteri
      const tag = String(it.assetId || '').replace(/^ast_?/, '').slice(0, 6) || String(used.get(key) + 1);
      name = `${base}${sep}${tag}.jpg`;
      let n = 2;
      while (used.has(name.toLocaleLowerCase('tr-TR'))) name = `${base}${sep}${tag}${sep}${n++}.jpg`;
    }
    used.set(name.toLocaleLowerCase('tr-TR'), (used.get(key) || 0) + 1);
    if (!used.has(key)) used.set(key, 1);
    out.push({ ...it, name });
  }
  return { items: out, conflicts };
}

function stripExt(n) {
  return String(n).replace(/\.[^.]+$/, '');
}
