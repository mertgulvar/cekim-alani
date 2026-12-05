// Kadraj geometrisi — saf fonksiyonlar. Önizleme, kılavuz ve tam boy çıktı aynı hesabı kullanır.
//
// Koordinat sözleşmesi
// --------------------
// * Tüm dikdörtgenler, EXIF yönü düzeltilmiş TAM kaynak görüntüde normalize edilir: {x,y,w,h} ∈ [0,1].
// * Piksel aralığı yarı açıktır: sol/üst dahil, sağ/alt hariç → [left, left+width) × [top, top+height).
// * Kırpma pikselleri hedef oranı TAM taşır: genişlik = k·aw, yükseklik = k·ah (k tam sayı).
//   Böylece yeniden boyutlandırma her iki eksende aynı ölçekle yapılır; esnetme olmaz.
// * Koruma kutuları piksele çevrilirken dışa yuvarlanır (floor sol/üst, ceil sağ/alt);
//   bu sayede bir piksel kenar yuvarlaması koruma bölgesini sessizce kesemez.

export const FORMATS = {
  feed: { key: 'feed', label: 'Instagram feed', w: 1080, h: 1350, aspect: [4, 5], folder: 'FEED_4x5', suffix: 'FEED' },
  carousel: { key: 'carousel', label: 'Instagram carousel', w: 1080, h: 1350, aspect: [4, 5], folder: 'CAROUSEL_4x5', suffix: 'CAROUSEL' },
  story: { key: 'story', label: 'Instagram Story', w: 1080, h: 1920, aspect: [9, 16], folder: 'STORY_9x16', suffix: 'STORY' },
  cover: { key: 'cover', label: 'Reels kapağı', w: 1080, h: 1920, aspect: [9, 16], folder: 'REELS_KAPAK_9x16', suffix: 'KAPAK' },
};

// Carousel slaytları feed kadrajını paylaşır (ikisi de 4:5 ve aynı amaç); Story ve kapak kendi kadrajını taşır.
export function cropKeyFor(format) {
  return format === 'carousel' ? 'feed' : format;
}

const EPS = 1e-9;

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function normRect(r) {
  const x = clamp01(r.x);
  const y = clamp01(r.y);
  return { x, y, w: Math.max(0, Math.min(1 - x, r.w)), h: Math.max(0, Math.min(1 - y, r.h)) };
}

export function union(rects) {
  const rs = rects.filter(Boolean);
  if (!rs.length) return null;
  const x0 = Math.min(...rs.map((r) => r.x));
  const y0 = Math.min(...rs.map((r) => r.y));
  const x1 = Math.max(...rs.map((r) => r.x + r.w));
  const y1 = Math.max(...rs.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Görüntüye sığabilecek en büyük k (oran adımı). */
export function maxK(W, H, aspect) {
  const [aw, ah] = aspect;
  return Math.floor(Math.min(W / aw, H / ah));
}

/** Koruma kutusunu piksele dışa yuvarlayarak çevirir. */
export function protectToPixels(box, W, H) {
  const left = Math.max(0, Math.floor(box.x * W + EPS));
  const top = Math.max(0, Math.floor(box.y * H + EPS));
  const right = Math.min(W, Math.ceil((box.x + box.w) * W - EPS));
  const bottom = Math.min(H, Math.ceil((box.y + box.h) * H - EPS));
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/**
 * Normalize dikdörtgeni hedef oranı tam taşıyan tam sayı piksel kırpmasına çevirir.
 * `mustContain` verilirse (piksel kutuları), yuvarlama sonrası bunları kapsayacak şekilde kaydırır.
 */
export function toPixelCrop(rect, W, H, aspect, mustContain = []) {
  const [aw, ah] = aspect;
  const kMax = maxK(W, H, aspect);
  if (kMax < 1) throw new Error('Görüntü bu oran için çok küçük');
  const cx = (rect.x + rect.w / 2) * W;
  const cy = (rect.y + rect.h / 2) * H;
  // istenen boyuttan k: genişlik ve yükseklikten gelen tahminlerin ortalaması
  const kWanted = ((rect.w * W) / aw + (rect.h * H) / ah) / 2;
  let k = Math.max(1, Math.min(kMax, Math.round(kWanted)));
  // içerilmesi gereken kutular için gerekli en küçük k
  if (mustContain.length) {
    const u = pxUnion(mustContain);
    const kNeed = Math.ceil(Math.max(u.width / aw, u.height / ah) - EPS);
    if (kNeed <= kMax) k = Math.max(k, kNeed);
  }
  const width = k * aw;
  const height = k * ah;
  let left = Math.round(cx - width / 2);
  let top = Math.round(cy - height / 2);
  if (mustContain.length) {
    const u = pxUnion(mustContain);
    if (u.width <= width) {
      if (left > u.left) left = u.left;
      if (left + width < u.left + u.width) left = u.left + u.width - width;
    }
    if (u.height <= height) {
      if (top > u.top) top = u.top;
      if (top + height < u.top + u.height) top = u.top + u.height - height;
    }
  }
  left = Math.max(0, Math.min(W - width, left));
  top = Math.max(0, Math.min(H - height, top));
  return { left, top, width, height };
}

function pxUnion(list) {
  const l = Math.min(...list.map((b) => b.left));
  const t = Math.min(...list.map((b) => b.top));
  const r = Math.max(...list.map((b) => b.left + b.width));
  const b = Math.max(...list.map((x) => x.top + x.height));
  return { left: l, top: t, width: r - l, height: b - t };
}

export function pixelsToNorm(px, W, H) {
  return { x: px.left / W, y: px.top / H, w: px.width / W, h: px.height / H };
}

export function containsPx(outer, inner) {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.left + inner.width <= outer.left + outer.width &&
    inner.top + inner.height <= outer.top + outer.height
  );
}

/** Kaynakta zaten kesik olan kenarlar (kırpma ihlali değildir). */
export function sourceCutEdges(box, tol = 0.004) {
  const e = [];
  if (box.x <= tol) e.push('sol');
  if (box.y <= tol) e.push('üst');
  if (box.x + box.w >= 1 - tol) e.push('sağ');
  if (box.y + box.h >= 1 - tol) e.push('alt');
  return e;
}

/**
 * Kadraj değerlendirmesi: piksel kırpması, korunan bölgelerin durumu, büyütme ihtiyacı.
 */
export function evaluateCrop({ rect, mode = 'crop' }, W, H, formatKey, protects = []) {
  const fmt = FORMATS[formatKey];
  if (mode === 'pad') {
    const scale = Math.min(fmt.w / W, fmt.h / H);
    return {
      mode,
      px: { left: 0, top: 0, width: W, height: H },
      violations: [],
      upscale: scale > 1 ? { from: [W, H], to: [fmt.w, fmt.h], factor: scale } : null,
      effective: [W, H],
    };
  }
  const pxProtects = protects.map((p) => ({ ...protectToPixels(p.rect, W, H), id: p.id, label: p.label }));
  const px = toPixelCrop(rect, W, H, fmt.aspect, []);
  const violations = [];
  for (const pp of pxProtects) {
    if (!containsPx(px, pp)) {
      violations.push({ id: pp.id, label: pp.label || 'Koruma alanı', lost: lostArea(px, pp) });
    }
  }
  const upscaleFactor = fmt.h / px.height;
  return {
    mode,
    px,
    violations,
    upscale: upscaleFactor > 1 ? { from: [px.width, px.height], to: [fmt.w, fmt.h], factor: upscaleFactor } : null,
    effective: [px.width, px.height],
  };
}

function lostArea(crop, box) {
  const ix = Math.max(0, Math.min(crop.left + crop.width, box.left + box.width) - Math.max(crop.left, box.left));
  const iy = Math.max(0, Math.min(crop.top + crop.height, box.top + box.height) - Math.max(crop.top, box.top));
  const area = box.width * box.height || 1;
  return 1 - (ix * iy) / area;
}

/**
 * Kadraj önerisi.
 * subjects: [{rect, score, source:'detector'|'manual'}] — ilk eleman hedef kişi (kullanıcı değiştirebilir)
 * protects: [{id, rect, label}] — korunacak ek alanlar (top, el …)
 * opts.direction: 'left'|'right'|null — hareket yönü (öndeki boşluk)
 * opts.detection: { ran:boolean, method, count }
 */
export function suggestCrop({ W, H, formatKey, subjects = [], protects = [], direction = null, detection = { ran: false } }) {
  const fmt = FORMATS[formatKey];
  const kMax = maxK(W, H, fmt.aspect);
  const fullW = kMax * fmt.aspect[0];
  const fullH = kMax * fmt.aspect[1];
  const reasons = [];
  const subject = subjects[0] || null;

  // Konu yoksa: merkez önizleme — ama kişi algılanmış gibi sunulmaz.
  if (!subject && !protects.length) {
    const px = { left: Math.round((W - fullW) / 2), top: Math.round((H - fullH) / 2), width: fullW, height: fullH };
    if (!detection.ran) reasons.push('Kişi algılaması çalışmadı — merkez önizlemesi, onay gerekir');
    else reasons.push('Belirgin kişi bulunamadı — kadrajı elle belirleyin');
    return {
      rect: pixelsToNorm(px, W, H),
      px,
      status: 'needs_review',
      method: 'merkez-onizleme',
      confidence: 0,
      reasons,
      candidates: [],
    };
  }

  // Gerekli bölge: kişi + baş boşluğu + koruma alanları
  const required = [];
  let sNorm = null;
  if (subject) {
    sNorm = normRect(subject.rect);
    const headroom = Math.min(sNorm.y, sNorm.h * 0.06);
    required.push({ x: sNorm.x, y: sNorm.y - headroom, w: sNorm.w, h: sNorm.h + headroom });
  }
  for (const p of protects) required.push(normRect(p.rect));
  const req = normRect(union(required));
  const reqPx = protectToPixels(req, W, H);
  const kNeed = Math.ceil(Math.max(reqPx.width / fmt.aspect[0], reqPx.height / fmt.aspect[1]) - EPS);

  const candidates = [];
  const build = (k, label) => {
    const width = k * fmt.aspect[0];
    const height = k * fmt.aspect[1];
    const focus = sNorm || req;
    // yatay: hareket yönünde boşluk bırak
    let fx = (focus.x + focus.w / 2) * W;
    let targetX = width / 2;
    if (direction === 'right') targetX = width * 0.4;
    if (direction === 'left') targetX = width * 0.6;
    let left = Math.round(fx - targetX);
    // dikey: başın üstünde ~%7 boşluk
    let top = Math.round(focus.y * H - height * 0.07);
    // gerekli bölgeyi içeride tut
    if (reqPx.width <= width) {
      left = Math.min(left, reqPx.left);
      left = Math.max(left, reqPx.left + reqPx.width - width);
    }
    if (reqPx.height <= height) {
      top = Math.min(top, reqPx.top);
      top = Math.max(top, reqPx.top + reqPx.height - height);
    }
    left = Math.max(0, Math.min(W - width, left));
    top = Math.max(0, Math.min(H - height, top));
    const px = { left, top, width, height };
    candidates.push({ label, px, rect: pixelsToNorm(px, W, H) });
    return px;
  };

  if (kNeed > kMax) {
    // Fiziksel olarak sığmıyor → karar bekliyor
    const px = build(kMax, 'En geniş (koruma alanı sığmıyor)');
    return {
      rect: pixelsToNorm(px, W, H),
      px,
      status: 'needs_decision',
      method: subject?.source === 'detector' ? 'kisi-algilama' : 'elle-isaret',
      confidence: 0,
      reasons: ['Korunan bölge bu orana sığmıyor — Kadraj kararı bekliyor'],
      candidates,
    };
  }

  const wide = build(kMax, 'Geniş');
  // yakın aday: kişi kadraj yüksekliğinin ~%70'i
  if (sNorm) {
    const kClose = Math.max(kNeed, Math.round((sNorm.h * H) / 0.7 / fmt.aspect[1]));
    if (kClose < kMax * 0.85) build(kClose, 'Yakın');
  }

  let status = 'suggested';
  let confidence = subject?.score ?? 0.5;
  const method = subject?.source === 'detector' ? 'kisi-algilama' : 'elle-isaret';
  if (subject?.source === 'detector') {
    if ((detection.count || 1) > 1) {
      reasons.push(`${detection.count} kişi algılandı — hedef kişiyi onaylayın`);
      status = 'needs_review';
    }
    if (sNorm.h < 0.15) {
      reasons.push('Kişi küçük silüet — kadrajı kontrol edin');
      status = 'needs_review';
    }
    if ((subject.score ?? 1) < 0.6) {
      reasons.push('Algılama güveni düşük');
      status = 'needs_review';
    }
    if (detection.faceVisible === false) {
      reasons.push('Yüz görünmüyor');
      status = 'needs_review';
    }
  }
  const cut = sNorm ? sourceCutEdges(sNorm) : [];
  if (cut.length) reasons.push(`Kişi fotoğrafın kendisinde zaten kesik (${cut.join(", ")} kenar) — yeni kırpma ihlali değil`);
  if (fmt.h / wide.height > 1) {
    reasons.push(`Büyütme gerekir: ${wide.width}×${wide.height} → ${fmt.w}×${fmt.h}`);
    status = 'needs_review';
  }
  if (status === 'needs_review') confidence = Math.min(confidence, 0.5);
  return { rect: pixelsToNorm(wide, W, H), px: wide, status, method, confidence, reasons, candidates, sourceCut: cut };
}

/** Bir önceki karede onaylanan kadrajı, aynı gruptaki başka kareye göreli konumla uygular. */
export function propagateRect(fromRect, fromWH, toWH, formatKey) {
  const fmt = FORMATS[formatKey];
  const [W, H] = toWH;
  const px = toPixelCrop(fromRect, W, H, fmt.aspect);
  return { rect: pixelsToNorm(px, W, H), px };
}
