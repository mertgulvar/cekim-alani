import { html, useState, useEffect, useRef, useMemo, get, post, patch, put, del, toast, errorToast, cls, isTyping, setQuery, confirmDialog, pickFolder, fmtDateTime, copyText, CROP_STATUS, METHOD_LABEL, FORMAT_LABEL } from '../lib.js';

const FMT_TABS = [
  ['feed', 'Feed / Carousel 4:5'],
  ['story', 'Story 9:16'],
  ['cover', 'Reels kapağı 9:16'],
];
const ASPECT = { feed: [4, 5], story: [9, 16], cover: [9, 16] };

function inFormat(a, f) {
  if (a.kind === 'video' || a.status === 'missing') return false;
  if (f === 'feed') return a.pick === 'picked';
  if (f === 'story') return !!a.storyPick;
  if (f === 'cover') return !!a.coverPick;
  return false;
}

export function CropView(ctx) {
  const { data, p, route } = ctx;
  const [side, setSide] = useState(route.query.panel === 'renk' ? 'color' : 'crop');
  useEffect(() => {
    setSide(route.query.panel === 'renk' ? 'color' : 'crop');
  }, [route.query.panel]);
  return html`<div>
    <div class="toolbar" style="padding:8px 16px">
      <button class=${cls('btn small', side === 'crop' && 'on')} onClick=${() => setQuery({ panel: '' })}>Kadraj</button>
      <button class=${cls('btn small', side === 'color' && 'on')} onClick=${() => setQuery({ panel: 'renk' })}>Renk (XMP)</button>
      <span class="grow"></span>
      <span class="small muted">Yalnız oranlı kırpma, yeniden boyutlandırma ve XMP renk ayarı. Üretken dolgu, esnetme, rötuş veya keskinleştirme yok.</span>
    </div>
    ${side === 'crop' ? html`<${CropDesk} ...${ctx} />` : html`<${ColorPanel} ...${ctx} />`}
  </div>`;
}

// ---------------------------------------------------------------------------
function CropDesk({ data, p, reload, updateAssets, setProject, route }) {
  const [fmt, setFmt] = useState(route.query.format && ASPECT[route.query.format] ? route.query.format : 'feed');
  const [cur, setCur] = useState(route.query.kare || null);
  useEffect(() => {
    const f = route.query.format && ASPECT[route.query.format] ? route.query.format : null;
    if (f && f !== fmt) setFmt(f);
    if (route.query.kare && route.query.kare !== cur) setCur(route.query.kare);
  }, [route.query.format, route.query.kare]);
  const list = useMemo(() => data.assets.filter((a) => inFormat(a, fmt)), [data.assets, fmt]);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const shown = onlyOpen ? list.filter((a) => !a.crops[fmt]?.ready) : list;
  const lastIdx = useRef(0);
  // onaylanan kare “yalnız bekleyenler” listesinden düşünce aynı sıradaki sonraki kareye geçilir
  const a = shown.find((x) => x.id === cur) || (onlyOpen ? shown[Math.min(lastIdx.current, shown.length - 1)] : list.find((x) => x.id === cur)) || shown[0] || null;
  useEffect(() => {
    if (a && a.id !== cur) setCur(a.id);
  }, [a?.id]);
  const idx = shown.findIndex((x) => x.id === a?.id);
  if (idx >= 0) lastIdx.current = idx;
  const step = (d) => {
    const n = shown[idx + d];
    if (n) setCur(n.id);
  };
  const refreshAsset = async (id) => {
    try {
      updateAssets([await get(`/api/assets/${id}`)]);
    } catch (e) {
      errorToast(e);
    }
  };
  const open = list.filter((x) => !x.crops[fmt]?.ready).length;
  // henüz hesaplanmamış kadrajlar (…) varsa önerileri bir kez topluca hazırla
  const missingCrops = list.some((x) => !x.crops[fmt]);
  useEffect(() => {
    if (!missingCrops) return;
    get(`/api/projects/${p.id}/check`).then(reload).catch(() => {});
  }, [fmt, missingCrops]);
  async function bulkApprove() {
    try {
      await get(`/api/projects/${p.id}/check`); // tüm satırlar için kadraj önerisi hazırlanır
      const fresh = (await get(`/api/projects/${p.id}`)).assets.filter((x) => inFormat(x, fmt));
      const ok = fresh.filter((x) => {
        const c = x.crops[fmt];
        return c && !c.ready && !c.violations && !c.upscale && c.status !== 'needs_decision' && c.method !== 'merkez-onizleme';
      });
      const skipped = fresh.filter((x) => !x.crops[fmt]?.ready).length - ok.length;
      if (!ok.length) {
        reload();
        return toast(skipped ? `Toplu onaya uygun kare yok — ${skipped} kare tek tek bakılmalı` : 'Tüm kadrajlar zaten hazır');
      }
      const yes = await confirmDialog({
        title: `${ok.length} kadraj onaylansın mı?`,
        body: html`<p>Koruma alanı kesmeyen, büyütme gerektirmeyen ve bir hedefe (elle, yakın kare veya demo) dayanan kadrajlar onaylanır.</p><p class="muted small">${skipped ? `${skipped} kare (kesme, büyütme, karar bekleyen veya algılamasız merkez önizlemesi) listede kalır.` : ''}</p>`,
        ok: 'Onayla',
      });
      if (!yes) return;
      for (const x of ok) await post(`/api/assets/${x.id}/crop/${fmt}/approve`, {});
      toast(`${ok.length} kadraj onaylandı`, 'ok');
      reload();
    } catch (e) {
      errorToast(e);
    }
  }
  return html`<div class="desk" style="grid-template-columns:230px minmax(0,1fr) 320px;grid-template-rows:minmax(0,1fr);height:calc(100vh - 226px)">
    <aside class="left">
      <h4>Format</h4>
      ${FMT_TABS.map(([k, l]) => {
        const n = data.assets.filter((x) => inFormat(x, k));
        const o = n.filter((x) => !x.crops[k]?.ready).length;
        return html`<button class=${cls('filter', fmt === k && 'on')} onClick=${() => (setFmt(k), setCur(null), setQuery({ format: k, kare: '' }))}><span>${l}</span><span class="c">${n.length}${o ? ` · ${o}!` : ''}</span></button>`;
      })}
      <label class="row gap small" style="margin:10px 0"><input type="checkbox" checked=${onlyOpen} onChange=${(e) => setOnlyOpen(e.target.checked)} /> Yalnız onay bekleyenler (${open})</label>
      ${open > 0 && html`<button class="btn small" style="margin-bottom:8px;width:100%" onClick=${() => bulkApprove()} title="Koruma alanı kesmeyen ve büyütme gerektirmeyen kadrajlar">Sorunsuzları toplu onayla…</button>`}
      <div class="col" style="gap:4px">
        ${shown.map((x) => {
          const c = x.crops[fmt];
          const st = c ? CROP_STATUS[c.status] : null;
          return html`<button class=${cls('filter', x.id === a?.id && 'on')} onClick=${() => setCur(x.id)} title=${st?.text || 'Kadraj henüz hesaplanmadı'}>
            <span class="row gap" style="min-width:0"><img src=${`/api/assets/${x.id}/thumb`} alt="" style="width:38px;height:28px;object-fit:cover;border-radius:3px" /><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x.name}</span></span>
            <span class=${cls('badge', c?.ready ? 'ok' : st?.cls || '')}>${c ? (c.ready ? '✓' : st.icon) : '…'}</span>
          </button>`;
        })}
        ${!list.length && html`<p class="muted small">${fmt === 'feed' ? 'Seçki sekmesinde kare seçin (1).' : fmt === 'story' ? 'Seçki sekmesinde “Bu kareyi Story’de kullan” ile kare ekleyin.' : 'Seçki sekmesinde “Bu kareyi kapak olarak kullan” ile kapak seçin.'}</p>`}
      </div>
    </aside>
    ${a ? html`<${CropEditor} key=${a.id + fmt} a=${a} fmt=${fmt} p=${p} setProject=${setProject} onChanged=${() => refreshAsset(a.id)} onNext=${() => step(1)} onPrev=${() => step(-1)} pos=${`${idx + 1} / ${shown.length}`} reload=${reload} />` : html`<section class="center"><div class="empty" style="margin:20px">Bu formatta kare yok.</div></section>`}
  </div>`;
}

const MODE = { none: 'none', protect: 'protect', subject: 'subject' };

function CropEditor({ a, fmt, p, setProject, onChanged, onNext, onPrev, pos, reload }) {
  const [d, setD] = useState(null); // sunucudaki kadraj
  const [box, setBox] = useState(null); // ekranda sürüklenen kutu (görüntü pikseli)
  const [draw, setDraw] = useState(MODE.none);
  const [drawing, setDrawing] = useState(null);
  const [plain, setPlain] = useState(false); // Orijinali göster
  const [renderV, setRenderV] = useState(0);
  const [busy, setBusy] = useState(false);
  const stageRef = useRef();
  const wrapRef = useRef();
  const [disp, setDisp] = useState({ w: 600, h: 400 });
  const load = async () => {
    try {
      const r = await get(`/api/assets/${a.id}/crop/${fmt}`);
      setD(r);
      setBox(null);
      setRenderV((v) => v + 1);
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, [a.id, fmt]);
  // görüntü alanını sığdır
  useEffect(() => {
    if (!d || !wrapRef.current) return;
    const fit = () => {
      const el = wrapRef.current;
      if (!el) return;
      const mw = el.clientWidth - 28;
      const mh = el.clientHeight - 28;
      const s = Math.min(mw / d.W, mh / d.H);
      setDisp({ w: Math.max(100, Math.floor(d.W * s)), h: Math.max(80, Math.floor(d.H * s)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [d?.W, d?.H]);
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || document.querySelector('.overlay')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Enter' || k === 'a') (e.preventDefault(), approve());
      else if (e.key === 'ArrowRight' || k === 'n') (e.preventDefault(), onNext());
      else if (e.key === 'ArrowLeft') (e.preventDefault(), onPrev());
      else if (k === 'o') setPlain((v) => !v);
      else if (k === 'r') reset();
      else if (k === 'escape') setDraw(MODE.none);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!d) return html`<section class="center"><p class="muted" style="margin:20px">Kadraj hesaplanıyor…</p></section>`;
  const c = d.crop;
  if (!c) return html`<section class="center"><div class="alert bad" style="margin:20px"><span class="ic">!</span><div>Görüntü ölçüsü okunamadı; bu kare kadrajlanamaz.</div></div></section>`;
  const sx = disp.w / d.W; // ekran / görüntü pikseli
  const [aw, ah] = ASPECT[fmt];
  const px = c.eval.px; // {left, top, width, height}
  const cur = box || (c.mode === 'pad' ? null : { x: px.left, y: px.top, w: px.width, h: px.height });
  const protects = (d.protects?.length || !d.demoProtects?.length ? d.protects || [] : d.demoProtects.map((r, i) => ({ id: 'demo_p' + i, rect: r, label: 'Demo: top/el', demo: true })));
  const subjects = (d.subjects || []).filter((s) => s.source === 'manual');
  const demoSubjects = subjects.length ? [] : d.demoSubjects || [];
  const violatedIds = new Set((c.eval.violations || []).map((v) => v.id));

  const save = async (body, msg) => {
    setBusy(true);
    try {
      const r = await put(`/api/assets/${a.id}/crop/${fmt}`, body);
      setD({ ...d, crop: r });
      setBox(null);
      setRenderV((v) => v + 1);
      onChanged();
      if (msg) toast(msg, 'ok', 1500);
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  async function approve(force = false) {
    setBusy(true);
    try {
      const body = force ? { acceptViolations: true, acceptUpscale: true } : {};
      const r = await post(`/api/assets/${a.id}/crop/${fmt}/approve`, body);
      setD({ ...d, crop: { ...r } });
      onChanged();
      toast('Kadraj onaylandı', 'ok', 1200);
      onNext();
    } catch (e) {
      if (e.status === 409) {
        const ok = await confirmDialog({ title: 'Yine de onaylansın mı?', body: e.message, ok: 'Yine de onayla', danger: true });
        if (ok) {
          setBusy(false);
          return approve(true);
        }
      } else errorToast(e);
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    setBusy(true);
    try {
      const r = await post(`/api/assets/${a.id}/crop/${fmt}/reset`);
      setD({ ...d, crop: r });
      setBox(null);
      setRenderV((v) => v + 1);
      onChanged();
      toast('Öneriye dönüldü', 'ok', 1200);
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  }
  const propagate = async () => {
    try {
      const r = await post(`/api/assets/${a.id}/crop/${fmt}/propagate`);
      toast(`${r.applied.length} yakın kareye uygulandı (kontrol bekliyor)${r.skippedApproved.length ? `, ${r.skippedApproved.length} onaylı/elle düzenlenmiş kare değiştirilmedi` : ''}`, 'ok');
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const setProtects = async (list) => {
    try {
      await patch(`/api/assets/${a.id}`, { protects: list.map(({ demo, ...x }) => ({ ...x, label: demo ? 'Top/el (demo kutusundan)' : x.label })) });
      await load();
      onChanged();
    } catch (e) {
      errorToast(e);
    }
  };
  const setSubjects = async (list) => {
    try {
      await patch(`/api/assets/${a.id}`, { subjects: list });
      await load();
      onChanged();
    } catch (e) {
      errorToast(e);
    }
  };

  // --- sürükleme ---------------------------------------------------------
  const toImg = (e) => {
    const r = stageRef.current.getBoundingClientRect();
    return { x: Math.max(0, Math.min(d.W, (e.clientX - r.left) / sx)), y: Math.max(0, Math.min(d.H, (e.clientY - r.top) / sx)) };
  };
  const startMove = (e, handle) => {
    if (draw !== MODE.none || c.mode === 'pad') return;
    e.preventDefault();
    e.stopPropagation();
    const start = toImg(e);
    const b0 = { ...cur };
    const unit = (w) => Math.max(aw * 4, Math.round(w / aw)) ; // k
    let last = b0;
    const onMove = (ev) => {
      const pt = toImg(ev);
      let b;
      if (!handle) {
        const nx = Math.max(0, Math.min(d.W - b0.w, b0.x + pt.x - start.x));
        const ny = Math.max(0, Math.min(d.H - b0.h, b0.y + pt.y - start.y));
        b = { ...b0, x: nx, y: ny };
      } else {
        // karşı köşe sabit; oran korunur
        const ax = handle.includes('w') ? b0.x + b0.w : b0.x;
        const ay = handle.includes('n') ? b0.y + b0.h : b0.y;
        let w = Math.abs(pt.x - ax);
        let h = Math.abs(pt.y - ay);
        // oranı koru: daha büyük olanı esas al
        if (w / aw > h / ah) h = (w * ah) / aw;
        else w = (h * aw) / ah;
        // sınırlar
        const maxW = handle.includes('w') ? ax : d.W - ax;
        const maxH = handle.includes('n') ? ay : d.H - ay;
        const s = Math.min(1, maxW / w, maxH / h);
        w *= s;
        h *= s;
        const minW = (aw * d.W) / 60;
        if (w < minW) (h = (minW * ah) / aw), (w = minW);
        b = { x: handle.includes('w') ? ax - w : ax, y: handle.includes('n') ? ay - h : ay, w, h };
      }
      last = b;
      setBox(b);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (last !== b0) save({ rect: { x: last.x / d.W, y: last.y / d.H, w: last.w / d.W, h: last.h / d.H } });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const startDraw = (e) => {
    if (draw === MODE.none) return;
    e.preventDefault();
    const s = toImg(e);
    let r = null;
    const onMove = (ev) => {
      const pt = toImg(ev);
      r = { x: Math.min(s.x, pt.x), y: Math.min(s.y, pt.y), w: Math.abs(pt.x - s.x), h: Math.abs(pt.y - s.y) };
      setDrawing(r);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDrawing(null);
      if (!r || r.w < d.W / 200 || r.h < d.H / 200) return;
      const rect = { x: r.x / d.W, y: r.y / d.H, w: r.w / d.W, h: r.h / d.H };
      if (draw === MODE.protect) setProtects([...protects, { id: 'p' + Date.now().toString(36), rect, label: 'Koruma alanı' }]);
      else setSubjects([{ id: 's' + Date.now().toString(36), rect }]);
      setDraw(MODE.none);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const R = (r) => ({ left: r.x * disp.w + 'px', top: r.y * disp.h + 'px', width: r.w * disp.w + 'px', height: r.h * disp.h + 'px' });
  const B = (b) => ({ left: b.x * sx + 'px', top: b.y * sx + 'px', width: b.w * sx + 'px', height: b.h * sx + 'px' });
  const g = p.guides || {};
  const setGuide = async (k, v) => setProject(await patch(`/api/projects/${p.id}`, { guides: { ...g, [k]: v } }));
  const cutEdges = cur ? ['sol', 'üst', 'sağ', 'alt'].filter((_, i) => [cur.x > 1, cur.y > 1, cur.x + cur.w < d.W - 1, cur.y + cur.h < d.H - 1][i]) : [];
  const st = CROP_STATUS[c.status];
  const method = METHOD_LABEL[c.method] || c.method;
  return html`<section class="center">
    <div class="toolbar">
      <b>${a.name}</b><span class="muted small">${pos}</span>
      <span class=${cls('badge', c.ready ? 'ok' : st.cls)}>${c.ready && !c.approved ? '✓ Hazır (yüksek güvenli öneri)' : `${st.icon} ${st.text}`}</span>
      <span class="grow"></span>
      <button class=${cls('btn small', plain && 'on')} onClick=${() => setPlain(!plain)} title="O">Orijinali göster</button>
      <button class=${cls('btn small', draw === MODE.protect && 'on')} onClick=${() => setDraw(draw === MODE.protect ? MODE.none : MODE.protect)} disabled=${c.mode === 'pad'}>+ Koruma kutusu</button>
      <button class=${cls('btn small', draw === MODE.subject && 'on')} onClick=${() => setDraw(draw === MODE.subject ? MODE.none : MODE.subject)}>Hedef kişiyi işaretle</button>
    </div>
    ${draw !== MODE.none && html`<div class="alert info" style="margin:6px 10px 0"><span class="ic">✎</span><div>${draw === MODE.protect ? 'Kesilmemesi gereken bölgeyi (top, el, ayak, yüz) sürükleyerek çizin.' : 'Hedef oyuncuyu/kişiyi saran kutuyu çizin. Öneri bu kutuya göre yeniden hesaplanır; onaylı kadrajlar değişmez.'} <kbd>Esc</kbd> vazgeç.</div></div>`}
    <div class="cropwrap" ref=${wrapRef}>
      <div class="cropstage" ref=${stageRef} style=${{ width: disp.w + 'px', height: disp.h + 'px', cursor: draw !== MODE.none ? 'crosshair' : 'default' }} onPointerDown=${startDraw}>
        <img src=${`/api/assets/${a.id}/preview`} style=${{ width: disp.w + 'px', height: disp.h + 'px' }} alt=${a.name} draggable="false" />
        ${!plain && cur && html`
          <div class="shade" style=${{ left: 0, top: 0, width: '100%', height: cur.y * sx + 'px' }}></div>
          <div class="shade" style=${{ left: 0, top: (cur.y + cur.h) * sx + 'px', width: '100%', bottom: 0 }}></div>
          <div class="shade" style=${{ left: 0, top: cur.y * sx + 'px', width: cur.x * sx + 'px', height: cur.h * sx + 'px' }}></div>
          <div class="shade" style=${{ left: (cur.x + cur.w) * sx + 'px', top: cur.y * sx + 'px', right: 0, height: cur.h * sx + 'px' }}></div>`}
        ${!plain && protects.map(
          (pr) => html`<div class=${cls('protect', violatedIds.has(pr.id) && 'cut')} style=${R(pr.rect)}>
            <span class="lab">${violatedIds.has(pr.id) ? '✂ kesiliyor: ' : ''}${pr.label || 'Koruma'}</span>
            <button class="x" title="Kaldır" onPointerDown=${(e) => e.stopPropagation()} onClick=${() => setProtects(protects.filter((x) => x.id !== pr.id))}>×</button>
          </div>`,
        )}
        ${!plain && subjects.map((s) => html`<div class="subject" style=${R(s.rect)}><span class="lab">Hedef (elle)</span></div>`)}
        ${!plain && demoSubjects.map((r) => html`<div class="subject" style=${{ ...R(r), borderStyle: 'dashed' }}><span class="lab">Demo: sentetik konu kutusu</span></div>`)}
        ${!plain && cur && html`<div class=${cls('cropbox', violatedIds.size && 'bad')} style=${B(cur)} onPointerDown=${(e) => startMove(e, null)}>
          ${['nw', 'ne', 'sw', 'se'].map((h) => html`<span class=${'h ' + h} onPointerDown=${(e) => startMove(e, h)}></span>`)}
          <${Guides} fmt=${fmt} g=${g} />
        </div>`}
        ${!plain && c.mode === 'pad' && html`<div class="edge-note" style="left:8px;top:8px">Düz kenar modu: görüntünün tamamı ${fmt === 'feed' ? '4:5' : '9:16'} içine sığdırılır, boşluk ${c.padColor} düz renkle doldurulur (üretken dolgu yok).</div>`}
        ${!plain && cur && cutEdges.length > 0 && html`<div class="edge-note" style="right:8px;bottom:8px">Kaynaktan kesilen kenar: ${cutEdges.join(', ')}</div>`}
        ${drawing && html`<div class="drawing" style=${B(drawing)}></div>`}
      </div>
    </div>
    <div class="toolbar" style="border-top:1px solid var(--line);border-bottom:0">
      <button class="btn small" onClick=${onPrev}>← Önceki</button>
      <button class="btn small" onClick=${reset} disabled=${busy} title="R">Öneriye dön</button>
      ${(c.candidates || []).map((k, i) => html`<button class="btn small" onClick=${() => save({ candidate: i }, `${k.label} aday uygulandı`)}>${k.label}</button>`)}
      <button class="btn small" onClick=${propagate} title="Aynı serideki onaysız karelere uygula">Yakın karelere uygula</button>
      <span class="grow"></span>
      <button class="btn primary" onClick=${() => approve(false)} disabled=${busy} title="Enter / A">${c.approved ? '✓ Onaylı — sonraki' : 'Onayla ve sonraki'}</button>
      <button class="btn small" onClick=${onNext}>Sonraki →</button>
    </div>
  </section>
  <aside class="right">
      <div class="col gap">
        <div class="row gap wrap small">
          <span><b>Yöntem:</b> ${method}</span>
          <span><b>Güven:</b> ${c.confidence != null ? Math.round(c.confidence * 100) + '%' : '—'}</span>
          <span><b>Kaynak kırpımı:</b> ${c.mode === 'pad' ? `${d.W}×${d.H} (tamamı)` : `${px.width}×${px.height} px`} → ${d.format.w}×${d.format.h}</span>
          ${c.eval.upscale && html`<span class="badge bad">Büyütme gerekir (${c.eval.effective.join('×')})</span>`}
          <span class="muted">sürüm ${c.version}</span>
        </div>
        ${(c.reasons || []).length > 0 && html`<ul class="small" style="margin:0;padding-left:18px">${c.reasons.map((r) => html`<li>${r}</li>`)}</ul>`}
        ${c.eval.violations.length > 0 && html`<div class="alert bad"><span class="ic">✂</span><div>Korunan bölge kesiliyor: ${c.eval.violations.map((v) => `${v.label} (%${Math.round((v.lost || 0) * 100)})`).join(', ')}. Kadrajı taşıyın, düz kenar modunu seçin veya bilerek “Yine de onayla”.</div></div>`}
        ${c.status === 'needs_decision' && html`<div class="alert"><span class="ic">⚠</span><div><b>Bu kare bu oranda tüm korunan alanları içeremiyor.</b> Seçenekler:
          <div class="row gap wrap" style="margin-top:6px">
            ${(c.candidates || []).map((k, i) => html`<button class="btn small" onClick=${() => save({ candidate: i })}>${k.label} kadraj (kesilmeyi kabul et)</button>`)}
            <button class="btn small" onClick=${() => save({ mode: 'pad' }, 'Düz kenar modu')}>Düz kenarla sığdır</button>
            <a class="btn small ghost" href=${`#/proje/${p.id}/secki?kare=${a.id}`}>Başka kare seç</a>
          </div></div></div>`}
        <div class="row gap wrap small">
          <label class="row gap"><input type="checkbox" checked=${c.mode === 'pad'} onChange=${(e) => save({ mode: e.target.checked ? 'pad' : 'crop' })} /> Düz kenar (letterbox)</label>
          ${c.mode === 'pad' && html`<label class="row gap">Kenar rengi <input type="color" value=${c.padColor || '#000000'} onChange=${(e) => save({ padColor: e.target.value })} /></label>`}
          <span class="muted">Kılavuzlar (çıktıya yazılmaz):</span>
          ${fmt === 'feed' && html`<label class="row gap"><input type="checkbox" checked=${g.profileGrid} onChange=${(e) => setGuide('profileGrid', e.target.checked)} /> Profil ızgarası 3:4</label>`}
          ${fmt !== 'feed' && html`<label class="row gap"><input type="checkbox" checked=${g.safeArea} onChange=${(e) => setGuide('safeArea', e.target.checked)} /> Güvenli alan</label>
            <label class="row gap"><input type="checkbox" checked=${g.center45} onChange=${(e) => setGuide('center45', e.target.checked)} /> Orta 4:5</label>
            <label class="row gap"><input type="checkbox" checked=${g.center34} onChange=${(e) => setGuide('center34', e.target.checked)} /> Orta 3:4</label>`}
        </div>
        <p class="muted small">Kısayollar: <kbd>Enter</kbd> onayla · <kbd>←</kbd>/<kbd>→</kbd> kare · <kbd>O</kbd> orijinal · <kbd>R</kbd> öneriye dön. Kılavuz ölçüleri platform ekranına göre <b>tahminidir</b>.</p>
      </div>
      <div class="col gap" style="margin-top:12px">
        <span class="small muted">Sunucu önizlemesi (çıktıyla aynı hesap)</span>
        <img class="preview-out" src=${`/api/assets/${a.id}/render/${fmt}?olcek=0.3&v=${c.version}-${renderV}`} alt="Çıktı önizlemesi" style=${{ aspectRatio: `${aw}/${ah}`, height: '300px', width: 'auto', maxWidth: '100%', alignSelf: 'center' }} />
        <span class="small muted">Renk: ${p.colorMode === 'adobe' ? (a.color?.text || '—') + (a.color?.demo ? ' (DEMO)' : '') : p.colorMode === 'demo' ? 'Demo yaklaşık renk (Adobe değil)' : 'Renk uygulanmadı'}</span>
      </div>
  </aside>`;
}

function Guides({ fmt, g }) {
  // Kılavuzlar kutunun içinde, yüzdeyle; ölçüler tahminidir ve dosyaya yazılmaz.
  const out = [];
  if (fmt === 'feed' && g.profileGrid) {
    // profil ızgarası 3:4 — 4:5 kare hücrede yanlardan kırpılır: genişlik = (5/4)·(3/4) = %93.75
    const w = (5 / 4) * (3 / 4) * 100;
    out.push(html`<div class="guide line" style=${{ top: 0, bottom: 0, left: (100 - w) / 2 + '%', width: w + '%' }}></div><span class="guide lbl" style=${{ left: (100 - w) / 2 + 1 + '%', top: '4px' }}>Profil ızgarası 3:4 (tahmini)</span>`);
  }
  if (fmt !== 'feed') {
    if (g.safeArea) {
      out.push(html`<div class="guide safe" style="left:0;right:0;top:0;height:14%"></div><div class="guide safe" style="left:0;right:0;bottom:0;height:20%"></div><span class="guide lbl" style="left:4px;top:4px">Arayüz alanı (tahmini)</span><span class="guide lbl" style="left:4px;bottom:4px">Altyazı/düğme alanı (tahmini)</span>`);
    }
    if (g.center45) {
      const h = ((5 / 4) * (9 / 16)) * 100; // 4:5 alanın 9:16 içindeki yüksekliği
      out.push(html`<div class="guide line" style=${{ left: 0, right: 0, top: (100 - h) / 2 + '%', height: h + '%' }}></div><span class="guide lbl" style=${{ right: '4px', top: (100 - h) / 2 + 1 + '%' }}>Feed’de görünen 4:5 (tahmini)</span>`);
    }
    if (g.center34) {
      const h = ((4 / 3) * (9 / 16)) * 100;
      out.push(html`<div class="guide line" style=${{ left: 0, right: 0, top: (100 - h) / 2 + '%', height: h + '%', borderColor: '#f2b632' }}></div><span class="guide lbl" style=${{ right: '4px', bottom: (100 - h) / 2 + 1 + '%' }}>Profil 3:4 (tahmini)</span>`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
function ColorPanel({ data, p, reload, setProject }) {
  const presets = data.presets;
  const cur = presets.find((x) => x.id === p.presetId) || null;
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const picked = data.assets.filter((a) => a.kind !== 'video' && (a.pick === 'picked' || a.storyPick || a.coverPick) && a.status !== 'missing');
  const samples = (p.colorSamples && p.colorSamples.length ? p.colorSamples : picked.slice(0, 3).map((a) => a.id)).filter((id) => data.assets.some((a) => a.id === id));
  const jobs = [...(data.adobeJobs || [])].sort((x, y) => (y.createdAt > x.createdAt ? 1 : -1));
  const upload = async (files) => {
    for (const f of files) {
      try {
        const content = await f.text();
        const r = await post('/api/presets', { fileName: f.name, content });
        toast(`${r.name} eklendi${r.warnings.length ? ' — uyarı var' : ''}`, r.warnings.length ? 'info' : 'ok');
      } catch (e) {
        errorToast(e);
      }
    }
    reload();
  };
  const choose = async (id) => {
    try {
      setProject(await post(`/api/projects/${p.id}/preset`, { presetId: id }));
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const setMode = async (m) => {
    setProject(await patch(`/api/projects/${p.id}`, { colorMode: m }));
    reload();
  };
  const createJob = async () => {
    setBusy(true);
    try {
      const j = await post(`/api/projects/${p.id}/adobe-job`, { assetIds: picked.map((a) => a.id) });
      toast(`Adobe işi hazır: ${j.items.length} dosya${j.skipped.length ? `, ${j.skipped.length} atlandı` : ''}`, 'ok');
      reload();
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="page wide">
    <div class="grid g2">
      <section class="card">
        <h2>1 · XMP preset</h2>
        <p class="muted small">Lightroom Classic / Camera Raw’dan dışa aktardığınız Develop preset (.xmp). Dosya yalnız bu bilgisayarda tutulur.</p>
        <div class="row gap wrap">
          <button class="btn" onClick=${() => fileRef.current.click()}>XMP dosyası yükle…</button>
          <input type="file" accept=".xmp" multiple ref=${fileRef} style="display:none" onChange=${(e) => (upload([...e.target.files]), (e.target.value = ''))} />
          <button class="btn" onClick=${async () => {
            const r = await pickFolder({ title: 'XMP dosyası seç', files: true, note: 'Bir .xmp dosyasına tıklayın.' });
            if (r?.file) {
              try {
                await post('/api/presets', { path: r.path });
                reload();
              } catch (e) {
                errorToast(e);
              }
            }
          }}>Diskten seç…</button>
        </div>
        <table class="t" style="margin-top:10px">
          <thead><tr><th></th><th>Ad</th><th>Tür</th><th>Durum</th><th></th></tr></thead>
          <tbody>
            ${presets.map(
              (x) => html`<tr>
                <td><input type="radio" name="preset" checked=${x.id === p.presetId} disabled=${!x.usable} onChange=${() => choose(x.id)} aria-label=${'Seç: ' + x.name} /></td>
                <td>${x.name} ${x.isDemo && html`<span class="badge demo">DEMO</span>`}<div class="muted small mono">${x.fileName} · ${x.shortId}</div></td>
                <td class="small">${{ preset: 'Develop preset', sidecar: 'Yan dosya (tek fotoğraf)', 'settings-only': 'Yalnız ayar', unknown: 'Tanınmadı' }[x.docType]}</td>
                <td class="small">${x.usable ? (x.warnings.length ? html`<span class="badge warn">uyarı</span>` : html`<span class="badge ok">renk odaklı</span>`) : html`<span class="badge bad">kullanılamaz</span>`}</td>
                <td class="row gap">
                  ${Object.keys(x.structural || {}).length > 0 && x.usable && html`<button class="btn small" onClick=${async () => { try { await post(`/api/presets/${x.id}/color-only`); toast('Renk odaklı sürüm oluşturuldu', 'ok'); reload(); } catch (e) { errorToast(e); } }}>Renk odaklı kopya</button>`}
                  <button class="btn ghost small" onClick=${async () => { try { await del(`/api/presets/${x.id}`); reload(); } catch (e) { errorToast(e); } }}>Sil</button>
                </td>
              </tr>`,
            )}
          </tbody>
        </table>
        ${!presets.length && html`<p class="muted small">Henüz preset yok. Örnekler: <span class="mono">ornekler/xmp/</span> (DEMO).</p>`}
        ${cur && html`<div class="card flat" style="margin-top:10px">
          <b>${cur.name}</b> <span class="muted small mono">sha ${cur.shortId}</span>
          <p class="small">Renk ayarları: ${cur.colorKeys.length ? cur.colorKeys.join(', ') : 'yok'}</p>
          ${cur.warnings.map((w) => html`<div class="alert"><span class="ic">!</span><div>${w}</div></div>`)}
          ${Object.values(cur.structural || {}).map((s) => html`<div class="small muted">${s.label}: <span class="mono">${s.keys.join(', ')}</span></div>`)}
        </div>`}
      </section>
      <section class="card">
        <h2>2 · Renk modu</h2>
        <div class="col gap">
          ${[
            ['adobe', 'Adobe XMP', 'Ara dosyalar Lightroom Classic / Camera Raw’dan gelir; renk Adobe’nin kendi işlemesidir. Gerçek teslim için tek doğru yol.'],
            ['crop_only', 'Renk uygulanmadı', 'Yalnız kadraj ve boyut. Paket adı “_KADRAJ_RENKSIZ” ile işaretlenir.'],
            ['demo', 'Demo yaklaşık renk', 'XMP’nin temel değerlerinden kaba yaklaşım. Adobe çıktısı değildir; paket adı “_DEMO_RENK”.'],
          ].map(([k, l, t]) => html`<label class="row gap top" style="align-items:flex-start"><input type="radio" name="cm" checked=${p.colorMode === k} onChange=${() => setMode(k)} /><span><b>${l}</b><div class="muted small">${t}</div></span></label>`)}
        </div>
        <h2 style="margin-top:16px">3 · Adobe köprüsü</h2>
        <p class="muted small">Seçili ${picked.length} kare (feed, Story, kapak) bir klasöre kopyalanır; kaynaklar değişmez. Lightroom/Camera Raw’da preseti uygulayıp tam boy, sRGB, kırpmasız dışa aktarın ve <span class="mono">gelen/</span> klasörüne kaydedin. Dosya adındaki <span class="mono">CA-…</span> belirteci eşleme için gereklidir.</p>
        <div class="row gap wrap">
          <button class="btn primary" disabled=${busy || !cur || !picked.length} onClick=${createJob}>Adobe işi oluştur (${picked.length})</button>
        </div>
        ${jobs.map((j) => html`<${AdobeJob} j=${j} reload=${reload} isDemo=${p.isDemo || cur?.isDemo} />`)}
      </section>
    </div>
    <section class="card" style="margin-top:12px">
      <div class="row between wrap"><h2>4 · Önce / sonra ve renk onayı</h2>
        ${p.colorApproval && cur && p.colorApproval.presetSha === cur.sha256 ? html`<span class="badge ok">✓ ${fmtDateTime(p.colorApproval.at)} onaylandı</span>` : html`<span class="badge warn">Onay bekliyor</span>`}</div>
      <p class="muted small">Aynı kadrajda üç örnek kare. “Sonra” tarafı Adobe ara dosyasından gelir; yoksa açıkça “Demo yaklaşık” yazar.</p>
      <div class="grid g3">${samples.map((id) => html`<${BeforeAfter} id=${id} name=${data.assets.find((a) => a.id === id)?.name} />`)}</div>
      ${!samples.length && html`<p class="muted">Önce kare seçin.</p>`}
      <div class="row gap" style="margin-top:10px">
        <button class="btn primary" disabled=${!cur} onClick=${async () => { try { setProject(await post(`/api/projects/${p.id}/color-approve`, { sampleIds: samples })); toast('Renk onaylandı', 'ok'); reload(); } catch (e) { errorToast(e); } }}>Bu rengi onayla</button>
        ${p.colorApproval && html`<button class="btn ghost" onClick=${async () => (setProject(await post(`/api/projects/${p.id}/color-approve`, { revoke: true })), reload())}>Onayı geri al</button>`}
      </div>
    </section>
  </div>`;
}

function AdobeJob({ j, reload, isDemo }) {
  const [rep, setRep] = useState(j.lastReport || null);
  const scan = async (dir) => {
    try {
      const r = await post(`/api/adobe-jobs/${j.id}/scan`, dir ? { dir } : {});
      setRep(r);
      toast(`${r.matched.length} dosya eşlendi${r.missing.length ? `, ${r.missing.length} bekleniyor` : ''}`, r.matched.length ? 'ok' : 'info');
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const matched = j.items.filter((i) => i.status === 'matched').length;
  return html`<div class="card flat" style="margin-top:10px">
    <div class="row between wrap"><b>${j.presetName}</b><span class="badge ${j.status === 'complete' ? 'ok' : 'warn'}">${matched} / ${j.items.length} eşlendi</span></div>
    <div class="small muted">${fmtDateTime(j.createdAt)}${j.skipped?.length ? ` · ${j.skipped.length} kare atlandı` : ''}</div>
    <div class="small mono" style="word-break:break-all;margin:6px 0">Gönder: ${j.sendDir}<br />Gelen: ${j.receiveDir}</div>
    <div class="row gap wrap">
      <button class="btn small" onClick=${() => copyText(j.sendDir)}>Gönder yolunu kopyala</button>
      <button class="btn small" onClick=${() => scan()}>Gelen klasörünü tara</button>
      <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Adobe çıktılarının olduğu klasör' }); if (r) scan(r.path); }}>Başka klasörü tara…</button>
      ${isDemo && html`<button class="btn small" onClick=${async () => { try { const r = await post(`/api/adobe-jobs/${j.id}/simulate`); toast(r.note); setRep(r); reload(); } catch (e) { errorToast(e); } }}>DEMO: Adobe çıktısını taklit et</button>`}
    </div>
    ${j.skipped?.length > 0 && html`<details class="small"><summary>Atlanan kareler</summary>${j.skipped.map((s) => html`<div>${s.name}: ${s.reason}</div>`)}</details>`}
    ${rep && html`<div class="small" style="margin-top:6px">
      ${rep.simulated && html`<div class="alert"><span class="ic">!</span><div>${rep.note}</div></div>`}
      ${[['wrongJob', 'Başka işe ait'], ['unknown', 'Tanınmayan'], ['frameMismatch', 'Çerçeve uyuşmuyor'], ['unreadable', 'Okunamadı']].map(([k, l]) => rep[k]?.length > 0 && html`<div class="prio-high">${l}: ${rep[k].map((x) => `${x.file} (${x.reason})`).join('; ')}</div>`)}
      ${rep.missing?.length > 0 && html`<div class="muted">Bekleniyor: ${rep.missing.map((x) => x.name).join(', ')}</div>`}
    </div>`}
  </div>`;
}

function BeforeAfter({ id, name }) {
  const [pos, setPos] = useState(50);
  const ref = useRef();
  const [w, setW] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(() => setW(ref.current?.clientWidth || 0));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const t = Date.now();
  return html`<div class="col gap">
    <div class="ba" ref=${ref} onPointerMove=${(e) => e.buttons && setPos(Math.max(0, Math.min(100, ((e.clientX - ref.current.getBoundingClientRect().left) / w) * 100)))}>
      <img src=${`/api/assets/${id}/before-after?taraf=once&format=feed`} alt="Önce" draggable="false" />
      <div class="after" style=${{ width: pos + '%' }}><img src=${`/api/assets/${id}/before-after?taraf=sonra&format=feed&t=${t - (t % 60000)}`} alt="Sonra" style=${{ width: w + 'px' }} draggable="false" /></div>
      <div class="bar" style=${{ left: pos + '%' }}></div>
      <span class="lbl" style="left:6px">Sonra</span><span class="lbl" style="right:6px">Önce</span>
    </div>
    <input type="range" min="0" max="100" value=${pos} onInput=${(e) => setPos(Number(e.target.value))} aria-label="Önce/sonra" />
    <span class="small muted">${name}</span>
  </div>`;
}
