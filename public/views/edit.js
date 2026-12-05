import { html, useState, useEffect, useRef, post, patch, del, toast, errorToast, cls, isTyping, fmtUs, copyText, confirmDialog } from '../lib.js';

const DEFAULT_CATS = ['Açılış', 'Oyun anı', 'Tepki', 'B-roll', 'Alıntı', 'Kapanış', 'Kapak karesi'];

export function EditView({ data, p, reload, updateAssets, setProject, route }) {
  const videos = data.assets.filter((a) => a.kind === 'video');
  const [cur, setCur] = useState(route?.query.klip || videos[0]?.id || null);
  const v = videos.find((x) => x.id === cur) || videos[0];
  const cats = p.videoCategories?.length ? p.videoCategories : DEFAULT_CATS;
  const allMarkers = videos.flatMap((a) => (a.markers || []).map((m) => ({ ...m, clip: a })));
  const order = p.edl?.length ? p.edl : [];
  const pos = new Map(order.map((id, i) => [id, i]));
  const sorted = [...allMarkers].sort((x, y) => (pos.get(x.id) ?? 1e9) - (pos.get(y.id) ?? 1e9) || x.clip.name.localeCompare(y.clip.name, 'tr') || x.inUs - y.inUs);
  const moveEdl = async (i, d) => {
    const ids = sorted.map((m) => m.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setProject(await patch(`/api/projects/${p.id}`, { edl: ids }));
  };
  if (!videos.length)
    return html`<div class="page"><div class="empty">Bu projede video yok. Özet sekmesinden video içeren klasörü içe alın (MP4, MOV). Kurgu listesi CSV, Markdown ve PDF olarak dışa aktarılır.</div></div>`;
  return html`<div class="page wide">
    <div class="grid" style="grid-template-columns: 220px minmax(0,1fr) 340px; gap:12px; align-items:start">
      <section class="card" style="padding:8px">
        <h4>Klipler</h4>
        ${videos.map((a) => html`<button class=${cls('filter', a.id === v?.id && 'on')} onClick=${() => setCur(a.id)}><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.name}</span><span class="c">${a.markers?.length || 0}</span></button>`)}
      </section>
      ${v && html`<${Player} key=${v.id} a=${v} p=${p} cats=${cats} reload=${reload} updateAssets=${updateAssets} />`}
      <section class="card">
        <div class="row between"><h2>Kurgu listesi</h2><span class="muted small">${sorted.length} işaret</span></div>
        <div class="row gap wrap" style="margin-bottom:8px">
          <a class="btn small" href=${`/api/projects/${p.id}/edl.csv`}>CSV (Premiere)</a>
          <a class="btn small" href=${`/api/projects/${p.id}/edl.md`}>Markdown</a>
          <a class="btn small" href=${`/api/projects/${p.id}/edl.pdf`}>PDF</a>
        </div>
        <p class="muted small">Bu liste bir kurgu referansıdır; Premiere’ye otomatik içe aktarılan bir proje dosyası değildir. Zamanlar dosya başından (ve varsa kaynak zaman kodundan) hesaplanır.</p>
        <div class="col" style="gap:4px;max-height:60vh;overflow:auto">
          ${sorted.map((m, i) => html`<div class="li" style="align-items:flex-start">
            <b style="width:20px">${i + 1}</b>
            <div class="grow small" style="cursor:pointer" onClick=${() => setCur(m.clip.id)}>
              <div><span class="badge">${m.category}</span> ${m.label || ''}</div>
              <div class="muted mono">${m.clip.name} · ${fmtUs(m.inUs)}${m.outUs != null ? ' → ' + fmtUs(m.outUs) : ' (tek an)'}</div>
              ${m.quote && html`<div>“${m.quote}”</div>`}
            </div>
            <span class="row"><button class="btn ghost small" aria-label="Yukarı" onClick=${() => moveEdl(i, -1)}>↑</button><button class="btn ghost small" aria-label="Aşağı" onClick=${() => moveEdl(i, 1)}>↓</button></span>
          </div>`)}
        </div>
      </section>
    </div>
  </div>`;
}

function Player({ a, p, cats, reload, updateAssets }) {
  const vref = useRef();
  const [t, setT] = useState(0);
  const [inUs, setIn] = useState(null);
  const [outUs, setOut] = useState(null);
  const [cat, setCat] = useState(cats[1] || cats[0]);
  const [label, setLabel] = useState('');
  const [quote, setQuote] = useState('');
  const [err, setErr] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const m = a.meta;
  const dur = m.durationUs || 0;
  const playable = m.browserPlayable || a.proxy;
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || document.querySelector('.overlay')) return;
      const el = vref.current;
      if (!el) return;
      const k = e.key.toLowerCase();
      const fr = m.fps?.value ? 1 / m.fps.value : 0.04;
      if (k === 'i') setIn(Math.round(el.currentTime * 1e6));
      else if (k === 'o') setOut(Math.round(el.currentTime * 1e6));
      else if (k === 'm') addMarker(true);
      else if (e.key === ' ') (e.preventDefault(), el.paused ? el.play() : el.pause());
      else if (e.key === 'ArrowRight') (e.preventDefault(), (el.currentTime = Math.min(el.duration || 1e9, el.currentTime + (e.shiftKey ? 1 : fr))));
      else if (e.key === 'ArrowLeft') (e.preventDefault(), (el.currentTime = Math.max(0, el.currentTime - (e.shiftKey ? 1 : fr))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const now = () => Math.round((vref.current?.currentTime || 0) * 1e6);
  async function addMarker(instant = false) {
    setErr(null);
    const body = instant ? { inUs: now(), outUs: null } : { inUs: inUs ?? now(), outUs };
    try {
      await post(`/api/assets/${a.id}/markers`, { ...body, category: cat, label, quote });
      setIn(null);
      setOut(null);
      setLabel('');
      setQuote('');
      reload();
    } catch (e) {
      setErr(e.message);
    }
  }
  const seek = (us) => {
    if (vref.current) vref.current.currentTime = us / 1e6;
  };
  const tlClick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * dur);
  };
  const pct = (us) => (dur ? (us / dur) * 100 : 0) + '%';
  return html`<section class="card">
    <div class="row between wrap"><b>${a.name}</b>
      <span class="small muted">${fmtUs(dur)} · ${m.fps ? `${m.fps.value} fps${m.vfr ? ' (değişken kare hızı)' : ''}` : 'fps bilinmiyor'}${m.timecode ? ` · TC ${m.timecode}` : ''}${m.audio ? ' · ses var' : ' · ses yok'}${m.hdr ? ' · HDR' : ''}</span></div>
    ${m.vfr && html`<div class="alert"><span class="ic">!</span><div>Değişken kare hızı: zamanlar milisaniye olarak yazılır, kare numarası verilmez.</div></div>`}
    ${!playable && html`<div class="alert info"><span class="ic">i</span><div>Bu kodek (${m.codec || 'bilinmiyor'}) tarayıcıda oynatılamayabilir.
      <button class="btn small" disabled=${busy} onClick=${async () => { setBusy(true); try { await post(`/api/assets/${a.id}/proxy`); toast('Önizleme kopyası hazır', 'ok'); reload(); } catch (e) { errorToast(e); } finally { setBusy(false); } }}>${busy ? 'Hazırlanıyor…' : 'Hafif önizleme kopyası oluştur'}</button></div></div>`}
    <div class="video-wrap"><video ref=${vref} src=${`/api/assets/${a.id}/video${a.proxy ? '?p=1' : ''}`} controls preload="metadata" onTimeUpdate=${(e) => setT(Math.round(e.target.currentTime * 1e6))}></video></div>
    <div class="timeline" onClick=${tlClick} title="Tıklayarak git">
      ${inUs != null && html`<div class="io" style=${{ left: pct(inUs), width: outUs != null ? `calc(${pct(outUs)} - ${pct(inUs)})` : '2px' }}></div>`}
      ${(a.markers || []).map((mk) => html`<div class=${cls('mk', mk.outUs == null && 'an')} style=${{ left: pct(mk.inUs), width: mk.outUs != null ? `calc(${pct(mk.outUs)} - ${pct(mk.inUs)})` : undefined }} title=${`${mk.category} ${mk.label}`}></div>`)}
      <div class="ph" style=${{ left: pct(t) }}></div>
    </div>
    <div class="row gap wrap" style="margin-top:8px">
      <span class="mono">${fmtUs(t)}</span>
      <button class="btn small" onClick=${() => setIn(now())} title="I">Giriş (I)${inUs != null ? ': ' + fmtUs(inUs) : ''}</button>
      <button class="btn small" onClick=${() => setOut(now())} title="O">Çıkış (O)${outUs != null ? ': ' + fmtUs(outUs) : ''}</button>
      <select value=${cat} onChange=${(e) => setCat(e.target.value)}>${cats.map((c) => html`<option>${c}</option>`)}</select>
      <input placeholder="Başlık" value=${label} onInput=${(e) => setLabel(e.target.value)} style="width:140px" />
      ${cat === 'Alıntı' && html`<input placeholder="Alıntı metni" value=${quote} onInput=${(e) => setQuote(e.target.value)} />`}
      <button class="btn primary small" onClick=${() => addMarker(false)}>İşaret ekle</button>
      <button class="btn small" onClick=${() => addMarker(true)} title="M">Tek an (M)</button>
      <button class="btn small" disabled=${busy} onClick=${async () => { setBusy(true); try { const r = await post(`/api/assets/${a.id}/grab-frame`, { us: now() }); toast(r ? `${r.name} kapak adayı olarak eklendi (Seçki’de “Kapak adayı”)` : 'Kare alınamadı', r ? 'ok' : 'error'); reload(); } catch (e) { errorToast(e); } finally { setBusy(false); } }}>Bu kareyi kapak adayı yap</button>
    </div>
    ${err && html`<div class="alert bad" style="margin-top:6px"><span class="ic">!</span><div>${err}</div></div>`}
    <p class="muted small">Kısayollar: <kbd>Boşluk</kbd> oynat · <kbd>←</kbd>/<kbd>→</kbd> bir kare (Shift: 1 sn) · <kbd>I</kbd> giriş · <kbd>O</kbd> çıkış · <kbd>M</kbd> tek an.</p>
    <table class="t small" style="margin-top:6px"><tbody>
      ${(a.markers || []).slice().sort((x, y) => x.inUs - y.inUs).map((mk) => edit === mk.id ? html`<${MarkerEdit} key=${mk.id} a=${a} mk=${mk} cats=${cats} onDone=${() => (setEdit(null), reload())} />` : html`<tr>
        <td><button class="btn ghost small" onClick=${() => seek(mk.inUs)}>▶ ${fmtUs(mk.inUs)}</button></td>
        <td>${mk.outUs != null ? fmtUs(mk.outUs) : 'tek an'}</td>
        <td><span class="badge">${mk.category}</span> ${mk.label}${mk.quote ? html` — “${mk.quote}”` : ''}</td>
        <td class="row gap">
          <button class="btn ghost small" onClick=${() => setEdit(mk.id)}>Düzenle</button>
          ${mk.outUs != null && html`<button class="btn ghost small" disabled=${busy || m.hdr} title=${m.hdr ? 'HDR kaynak: renk dönüşümü doğrulanmadığı için dikey dışa aktarım kapalı' : '1080×1920, ses korunur, orta kırpma'} onClick=${async () => { setBusy(true); try { const r = await post(`/api/assets/${a.id}/export-vertical`, { markerId: mk.id }); toast('Dikey klip hazır: ' + r.file, 'ok', 9000); copyText(r.file); } catch (e) { errorToast(e); } finally { setBusy(false); } }}>Dikey 9:16 dışa aktar</button>`}
          <button class="btn ghost small" onClick=${async () => { if (await confirmDialog({ title: 'İşareti sil', body: `${mk.category} ${fmtUs(mk.inUs)}`, ok: 'Sil', danger: true })) { await del(`/api/assets/${a.id}/markers/${mk.id}`); reload(); } }}>Sil</button>
        </td></tr>`)}
    </tbody></table>
  </section>`;
}

function MarkerEdit({ a, mk, cats, onDone }) {
  const [v, setV] = useState({ inS: (mk.inUs / 1e6).toFixed(3), outS: mk.outUs != null ? (mk.outUs / 1e6).toFixed(3) : '', category: mk.category, label: mk.label, note: mk.note, quote: mk.quote });
  const [err, setErr] = useState(null);
  const save = async () => {
    try {
      await patch(`/api/assets/${a.id}/markers/${mk.id}`, { inUs: Math.round(Number(v.inS) * 1e6), outUs: v.outS === '' ? null : Math.round(Number(v.outS) * 1e6), category: v.category, label: v.label, note: v.note, quote: v.quote });
      onDone();
    } catch (e) {
      setErr(e.message);
    }
  };
  return html`<tr><td colspan="4">
    <div class="row gap wrap">
      <label class="field inline"><span>Giriş (sn)</span><input type="number" step="0.001" value=${v.inS} onInput=${(e) => setV({ ...v, inS: e.target.value })} style="width:100px" /></label>
      <label class="field inline"><span>Çıkış (sn)</span><input type="number" step="0.001" value=${v.outS} onInput=${(e) => setV({ ...v, outS: e.target.value })} style="width:100px" /></label>
      <select value=${v.category} onChange=${(e) => setV({ ...v, category: e.target.value })}>${cats.map((c) => html`<option>${c}</option>`)}</select>
      <input placeholder="Başlık" value=${v.label} onInput=${(e) => setV({ ...v, label: e.target.value })} />
      <input placeholder="Not" value=${v.note} onInput=${(e) => setV({ ...v, note: e.target.value })} />
      <input placeholder="Alıntı" value=${v.quote} onInput=${(e) => setV({ ...v, quote: e.target.value })} />
      <button class="btn primary small" onClick=${save}>Kaydet</button><button class="btn ghost small" onClick=${onDone}>Vazgeç</button>
    </div>
    ${err && html`<div class="prio-high small">${err}</div>`}
  </td></tr>`;
}
