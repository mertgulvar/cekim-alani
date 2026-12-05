import { html, useState, useEffect, get, post, patch, toast, errorToast, watchJob, fmtDate, fmtDateTime, fmtBytes, cls, pickFolder, confirmDialog, promptDialog, copyText, useRoute, setQuery, store } from '../lib.js';
import { refreshBoot } from '../app.js';

export function ArchiveView() {
  const route = useRoute();
  const [st, setSt] = useState(null);
  const [tab, setTab] = useState(route.query.bolum || 'ara');
  const load = async () => {
    try {
      setSt(await get('/api/archive/status'));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, []);
  return html`<div class="page wide">
    <div class="row between wrap"><h1>Orijinal arşiv</h1>
      ${st && html`<div class="row gap"><span class=${cls('statusdot', st.configured ? (st.connected ? 'ok' : 'bad') : 'warn')}></span><span>${st.text}</span>${st.configured && html`<span class="muted small">· ${st.complete} doğrulanmış kopya · ${st.references} referans${st.incomplete ? ` · ${st.incomplete} yarım` : ''}${st.free != null ? ` · boş ${fmtBytes(st.free)}` : ''}</span>`}</div>`}
    </div>
    <nav class="tabs" style="padding:0;margin-bottom:12px">
      ${[['ara', 'Ara ve bul'], ['ekle', 'Arşive ekle'], ['koleksiyon', 'Koleksiyonlar'], ['yedek', 'Yedek ve geri yükleme'], ['depolama', 'Depolama']].map(([k, l]) => html`<a class=${cls('tab', tab === k && 'on')} href="#" onClick=${(e) => (e.preventDefault(), setTab(k), setQuery({ bolum: k }))}>${l}</a>`)}
    </nav>
    ${st && !st.configured && tab !== 'yedek' && tab !== 'depolama' && html`<${RootSetup} onDone=${load} />`}
    ${st && st.configured && !st.connected && html`<${Reconnect} st=${st} onDone=${load} />`}
    ${st?.incomplete > 0 && html`<div class="alert"><span class="ic">!</span><div>${st.incomplete} dosyanın kopyası yarım kaldı (bağlantı kesildi veya yer bitti). Kaynak hâlâ bağlıysa yeniden deneyin. <button class="btn small" onClick=${async () => { try { await watchJob(await post('/api/archive/retry')); load(); } catch (e) { if (!e.job) errorToast(e); } }}>Yarım kopyaları yeniden dene</button></div></div>`}
    ${tab === 'ara' && html`<${Search} st=${st} initial=${route.query.oge || null} />`}
    ${tab === 'ekle' && st?.configured && html`<${AddPanel} st=${st} onDone=${load} />`}
    ${tab === 'koleksiyon' && html`<${Collections} />`}
    ${tab === 'yedek' && html`<${Backup} st=${st} />`}
    ${tab === 'depolama' && html`<${Storage} />`}
  </div>`;
}

export function RootSetup({ onDone }) {
  const choose = async () => {
    const r = await pickFolder({ title: 'Arşiv klasörü', note: 'Harici disk veya ayrı bir klasör önerilir. Uygulama bu klasöre bir arşiv işaret dosyası (.cekim-alani-arsiv.json) yazar.' });
    if (!r) return;
    try {
      await post('/api/archive/root', { path: r.path });
      toast('Arşiv klasörü ayarlandı', 'ok');
      onDone?.();
    } catch (e) {
      errorToast(e);
    }
  };
  return html`<div class="card" style="margin-bottom:12px">
    <h2>Arşiv klasörünü seçin</h2>
    <p class="muted">Orijinaller bu klasöre kopyalanır, SHA-256 ile doğrulanır ve ancak doğrulamadan sonra “arşivde” sayılır. Kaynak kartınız veya diskiniz değiştirilmez; hiçbir dosya silinmez.</p>
    <button class="btn primary" onClick=${choose}>Arşiv klasörü seç…</button>
  </div>`;
}

function Reconnect({ st, onDone }) {
  const go2 = async () => {
    const r = await pickFolder({ title: 'Arşiv diskinin yeni konumu', note: 'Arşiv kökünü (içinde .cekim-alani-arsiv.json olan klasör) seçin.' });
    if (!r) return;
    try {
      const res = await post('/api/archive/reconnect', { path: r.path });
      toast(`Arşiv yeniden bağlandı (${res.checks?.length || 0} örnek doğrulandı)`, 'ok');
      onDone();
    } catch (e) {
      errorToast(e);
    }
  };
  return html`<div class="alert bad" style="margin-bottom:12px"><span class="ic">!</span><div><b>Arşiv diski bağlı değil.</b> Son bilinen konum: <span class="mono">${st.path}</span>. Katalog ve küçük resimler görünür; orijinal açma ve dışa aktarma için diski bağlayın.
    <div class="row gap" style="margin-top:6px"><button class="btn small" onClick=${onDone}>Yeniden kontrol et</button><button class="btn small" onClick=${go2}>Disk başka konumda — göster…</button></div></div></div>`;
}

function Search({ st, initial }) {
  const [f, setF] = useState({ q: '', kind: '', tag: '', from: '', to: '', used: '', favorite: false, vertical: false, minWidth: '', projectId: '', collectionId: '' });
  const [res, setRes] = useState(null);
  const [sel, setSel] = useState(initial);
  const [multi, setMulti] = useState(new Set());
  const [cols, setCols] = useState([]);
  const run = async () => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== false).map(([k, v]) => [k, String(v)]));
    try {
      setRes(await get('/api/archive/search?' + q));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    const t = setTimeout(run, 200);
    return () => clearTimeout(t);
  }, [JSON.stringify(f)]);
  useEffect(() => {
    get('/api/collections').then(setCols).catch(() => {});
  }, []);
  const set = (k, v) => setF({ ...f, [k]: v });
  const projects = store.boot?.projects || [];
  const bulk = async (action) => {
    const ids = [...multi];
    if (!ids.length) return;
    try {
      if (action === 'tag') {
        const tag = await promptDialog({ title: `${ids.length} öğeye etiket ekle`, label: 'Etiket' });
        if (!tag) return;
        await post('/api/archive/bulk-tag', { ids, tag });
      } else if (action === 'collection') {
        const name = await promptDialog({ title: `${ids.length} öğeyi koleksiyona ekle`, label: 'Koleksiyon adı (yoksa oluşturulur)', value: cols[0]?.name || '' });
        if (!name) return;
        let c = cols.find((x) => x.name === name);
        if (!c) c = await post('/api/collections', { name });
        await post(`/api/collections/${c.id}/add`, { ids });
        setCols(await get('/api/collections'));
      } else if (action === 'project') {
        const pid = await pickProject();
        if (!pid) return;
        const job = await post('/api/archive/use-in-project', { projectId: pid, ids });
        await watchJob(job);
        toast('Orijinaller yeni işe bağlandı; seçim ve kadraj yeni işte bağımsız başlar.', 'ok');
      }
      toast(`${ids.length} öğe güncellendi`, 'ok');
      run();
    } catch (e) {
      if (!e.job) errorToast(e);
    }
  };
  return html`<div class="grid" style="grid-template-columns:240px minmax(0,1fr) 330px;gap:12px;align-items:start">
    <section class="card col gap">
      <input placeholder="Ara: ad, etkinlik, etiket, ekip…" value=${f.q} onInput=${(e) => set('q', e.target.value)} aria-label="Arşivde ara" />
      <select value=${f.kind} onChange=${(e) => set('kind', e.target.value)}><option value="">Tüm türler</option><option value="photo">Fotoğraf</option><option value="raw">RAW</option><option value="video">Video</option></select>
      <input placeholder="Etiket" value=${f.tag} onInput=${(e) => set('tag', e.target.value)} />
      <label class="field"><span>Tarihten</span><input type="date" value=${f.from} onInput=${(e) => set('from', e.target.value)} /></label>
      <label class="field"><span>Tarihe</span><input type="date" value=${f.to} onInput=${(e) => set('to', e.target.value)} /></label>
      <select value=${f.used} onChange=${(e) => set('used', e.target.value)}><option value="">Kullanım: hepsi</option><option value="yes">Teslimde kullanıldı</option><option value="no">Hiç kullanılmadı</option></select>
      <select value=${f.projectId} onChange=${(e) => set('projectId', e.target.value)}><option value="">Tüm projeler</option>${projects.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select>
      <select value=${f.collectionId} onChange=${(e) => set('collectionId', e.target.value)}><option value="">Tüm koleksiyonlar</option>${cols.map((c) => html`<option value=${c.id}>${c.name}</option>`)}</select>
      <input type="number" placeholder="En az genişlik (px)" value=${f.minWidth} onInput=${(e) => set('minWidth', e.target.value)} />
      <label class="row gap small"><input type="checkbox" checked=${f.favorite} onChange=${(e) => set('favorite', e.target.checked)} /> Favoriler</label>
      <label class="row gap small"><input type="checkbox" checked=${f.vertical} onChange=${(e) => set('vertical', e.target.checked)} /> Dikey</label>
    </section>
    <section>
      <div class="row between wrap" style="margin-bottom:8px"><span class="muted">${res ? `${res.total} sonuç` : 'Aranıyor…'}${multi.size ? ` · ${multi.size} seçili` : ''}</span>
        ${multi.size > 0 && html`<div class="row gap"><button class="btn small" onClick=${() => bulk('tag')}>Etiket ekle</button><button class="btn small" onClick=${() => bulk('collection')}>Koleksiyona ekle</button><button class="btn small" onClick=${() => bulk('project')}>Yeni işte kullan</button><button class="btn ghost small" onClick=${() => setMulti(new Set())}>Seçimi temizle</button></div>`}</div>
      ${res && res.items.length ? html`<div class="obj-grid">${res.items.map((o) => html`<button class=${cls('obj', (sel === o.id || multi.has(o.id)) && 'on')} onClick=${(e) => { if (e.shiftKey || e.ctrlKey || e.metaKey) { const s = new Set(multi); s.has(o.id) ? s.delete(o.id) : s.add(o.id); setMulti(s); } else setSel(o.id); }}>
          <${Thumb} o=${o} />
          <div class="m"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o.favorite ? '★ ' : ''}${o.origName}</div>
            <div class="muted">${o.meta?.width ? `${o.meta.width}×${o.meta.height}` : ''} · ${o.mode === 'reference' ? 'referans' : o.status === 'complete' ? '✓ doğrulandı' : 'yarım'}${o.usage?.length ? ` · ${o.usage.length} teslim` : ''}</div></div>
        </button>`)}</div>` : res ? html`<div class="empty">${st?.objects ? 'Bu filtreyle sonuç yok.' : 'Arşiv boş. “Arşive ekle” sekmesinden veya proje özetinden orijinal kopyalayın.'}</div>` : ''}
      <p class="muted small">Shift/Ctrl ile çoklu seçim.</p>
    </section>
    <section>${sel ? html`<${Detail} id=${sel} onChange=${run} cols=${cols} />` : html`<div class="card muted">Ayrıntı için bir öğe seçin.</div>`}</section>
  </div>`;
}

async function pickProject() {
  const projects = store.boot?.projects || [];
  const { openDialog, closeDialog } = await import('../lib.js');
  let v = projects[0]?.id || '';
  return openDialog(() => html`<div class="dialog-body"><h2>Hangi projede kullanılacak?</h2>
    <p class="muted small">Arşivdeki orijinal yeni işe kaynak olarak bağlanır. Eski seçim, kadraj ve notlar taşınmaz.</p>
    <select onChange=${(e) => (v = e.target.value)}>${projects.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select>
    <div class="row end gap" style="margin-top:12px"><button class="btn ghost" onClick=${() => closeDialog(null)}>Vazgeç</button><button class="btn primary" onClick=${() => closeDialog(v)}>Devam</button></div></div>`);
}

function Detail({ id, onChange, cols }) {
  const [o, setO] = useState(null);
  const [tag, setTag] = useState('');
  const load = async () => {
    try {
      setO(await get(`/api/archive/${id}`));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, [id]);
  if (!o) return html`<div class="card muted">Yükleniyor…</div>`;
  const up = async (body) => {
    await patch(`/api/archive/${o.id}`, body);
    load();
    onChange();
  };
  const exportIt = async (pick) => {
    let dir;
    if (pick) {
      const r = await pickFolder({ title: 'Orijinali nereye çıkaralım?' });
      if (!r) return;
      dir = r.path;
    }
    try {
      const r = await post(`/api/archive/${o.id}/export`, dir ? { dir } : {});
      toast(`Orijinal çıkarıldı ve SHA-256 eşleşti: ${r.file}`, 'ok', 9000);
    } catch (e) {
      errorToast(e);
    }
  };
  return html`<div class="card col gap">
    <${Thumb} o=${o} style="width:100%;border-radius:6px;background:#000" />
    <b>${o.origName}</b>
    <dl class="kv">
      <dt>Durum</dt><dd>${o.mode === 'reference' ? 'Referans (kopyalanmadı)' : o.status === 'complete' ? '✓ Kopyalandı ve doğrulandı' : 'Yarım kopya'}</dd>
      <dt>Boyut</dt><dd>${fmtBytes(o.size)}${o.meta?.width ? ` · ${o.meta.width}×${o.meta.height}` : ''}</dd>
      <dt>Çekim</dt><dd>${o.meta?.takenAt ? fmtDateTime(o.meta.takenAt) : 'Bilinmiyor'}</dd>
      <dt>Kamera</dt><dd>${o.meta?.camera || '—'}</dd>
      <dt>SHA-256</dt><dd class="mono" style="word-break:break-all;font-size:11px">${o.sha256}</dd>
      <dt>Konum</dt><dd class="mono" style="word-break:break-all;font-size:11px">${o.absPath || '—'}</dd>
      <dt>Eklendi</dt><dd>${fmtDateTime(o.importedAt)}</dd>
    </dl>
    <label class="field"><span>Etkinlik</span><input value=${o.event || ''} onBlur=${(e) => e.target.value !== (o.event || '') && up({ event: e.target.value })} /></label>
    <label class="field"><span>Not</span><textarea onBlur=${(e) => e.target.value !== (o.note || '') && up({ note: e.target.value })}>${o.note || ''}</textarea></label>
    <div class="row gap wrap">${(o.tags || []).map((t) => html`<span class="chip">${t} <button class="btn ghost small" style="padding:0 4px" aria-label=${'Kaldır ' + t} onClick=${() => up({ tags: o.tags.filter((x) => x !== t) })}>×</button></span>`)}
      <form onSubmit=${(e) => (e.preventDefault(), tag.trim() && (up({ tags: [...(o.tags || []), tag.trim()] }), setTag('')))}><input placeholder="+ etiket" value=${tag} onInput=${(e) => setTag(e.target.value)} style="width:100px" /></form></div>
    <button class=${cls('btn small', o.favorite && 'on')} onClick=${() => up({ favorite: !o.favorite })}>${o.favorite ? '★ Favori' : '☆ Favori yap'}</button>
    <div class="row gap wrap">
      <button class="btn primary small" onClick=${() => exportIt(false)}>Orijinali dışa çıkar</button>
      <button class="btn small" onClick=${() => exportIt(true)}>Klasör seçerek çıkar…</button>
      <a class="btn small" href=${`/api/archive/${o.id}/original?indir=1`}>İndir</a>
    </div>
    <h4>Kullanım geçmişi</h4>
    ${o.usage.length ? o.usage.map((u) => html`<a class="small" href=${`#/proje/${u.projectId}/teslim?paket=${u.deliveryId}`}>${u.projectName} · v${u.version} · ${u.format} · ${fmtDate(u.date)}</a>`) : html`<span class="muted small">Hiç teslim edilmedi.</span>`}
    ${o.links.length > 0 && html`<h4>Bağlı projeler / koleksiyonlar</h4>${o.links.map((l) => html`<span class="small">${l.kind === 'project' ? 'Proje' : 'Koleksiyon'}: ${l.targetName || l.targetId}</span>`)}`}
  </div>`;
}

function AddPanel({ st, onDone }) {
  const [paths, setPaths] = useState([]);
  const [mode, setMode] = useState('copy');
  const [pre, setPre] = useState(null);
  const [event, setEvent] = useState('');
  const [tags, setTags] = useState('');
  const [busy, setBusy] = useState(false);
  const addFolder = async () => {
    const r = await pickFolder({ title: 'Arşive eklenecek klasör' });
    if (!r) return;
    const next = [...paths, r.path];
    setPaths(next);
    try {
      setPre(await post('/api/archive/preflight', { paths: next }));
    } catch (e) {
      errorToast(e);
    }
  };
  const go2 = async () => {
    if (mode === 'copy' && pre && pre.enough === false) {
      if (!(await confirmDialog({ title: 'Yer yetmeyebilir', body: `Gerekli ~${fmtBytes(pre.needBytes)}, boş ${fmtBytes(pre.freeBytes)}. Yine de denensin mi? Yer biterse kopya yarım işaretlenir, hiçbir şey silinmez.`, ok: 'Dene' }))) return;
    }
    setBusy(true);
    try {
      const job = await post('/api/archive/add', { paths, mode, event, tags: tags.split(',').map((x) => x.trim()).filter(Boolean) });
      const done = await watchJob(job);
      const r = done.result;
      toast(`Arşiv: ${r.copied || 0} kopyalandı ve doğrulandı, ${r.referenced || 0} referans, ${r.deduped || 0} zaten vardı, ${r.failed || 0} hata`, r.failed ? 'error' : 'ok', 8000);
      setPaths([]);
      setPre(null);
      onDone();
    } catch (e) {
      if (!e.job) errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="grid g2">
    <section class="card col gap">
      <h2>Klasörden arşive ekle</h2>
      <div class="row gap wrap">${paths.map((p) => html`<span class="chip mono">${p}</span>`)}<button class="btn" onClick=${addFolder}>+ Klasör ekle…</button></div>
      ${pre && html`<p class="small">${pre.files} dosya · ~${fmtBytes(pre.needBytes)}${pre.maybeDuplicateBytes ? ` (${fmtBytes(pre.maybeDuplicateBytes)} zaten arşivde olabilir)` : ''} · arşiv diskinde boş ${pre.freeBytes != null ? fmtBytes(pre.freeBytes) : 'bilinmiyor'} ${pre.enough === false ? html`<span class="badge bad">yer yetmeyebilir</span>` : ''}</p>`}
      <label class="row gap top"><input type="radio" checked=${mode === 'copy'} onChange=${() => setMode('copy')} /><span><b>Doğrulanmış kopya</b><div class="muted small">Dosya arşive kopyalanır, SHA-256 ile tekrar okunarak doğrulanır.</div></span></label>
      <label class="row gap top"><input type="radio" checked=${mode === 'reference'} onChange=${() => setMode('reference')} /><span><b>Referans</b><div class="muted small">Dosya yerinde kalır, yalnız katalog kaydı yapılır. Disk bağlı değilse orijinal açılamaz.</div></span></label>
      <label class="field"><span>Etkinlik</span><input value=${event} onInput=${(e) => setEvent(e.target.value)} /></label>
      <label class="field"><span>Etiketler (virgülle)</span><input value=${tags} onInput=${(e) => setTags(e.target.value)} /></label>
      <button class="btn primary" disabled=${busy || !paths.length} onClick=${go2}>${busy ? 'Kopyalanıyor…' : mode === 'copy' ? 'Kopyala ve doğrula' : 'Referans olarak kaydet'}</button>
      <p class="muted small">Kaynak dosyalar silinmez, taşınmaz, yeniden adlandırılmaz.</p>
    </section>
    <section class="card col gap">
      <h2>Arşiv klasörü</h2>
      <p class="mono small">${st.path}</p>
      <div class="row gap wrap">
        <button class="btn small" onClick=${() => copyText(st.path)}>Yolu kopyala</button>
        <button class="btn small" onClick=${async () => { try { const done = await watchJob(await post('/api/archive/verify')); const r = done.result; toast(`Doğrulama: ${r.checked - r.bad.length - r.missing.length} sağlam, ${r.bad.length} bozuk, ${r.missing.length} erişilemiyor`, r.bad.length || r.missing.length ? 'error' : 'ok', 9000); onDone(); } catch (e) { if (!e.job) errorToast(e); } }}>Tüm arşivi doğrula (SHA-256)</button>
      </div>
      <p class="muted small">Projeden arşive eklemek için proje Özet sekmesindeki “Orijinalleri arşive kopyala” düğmesini kullanın.</p>
    </section>
  </div>`;
}

function Collections() {
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(null);
  const [items, setItems] = useState([]);
  const load = async () => {
    const l = await get('/api/collections');
    setList(l);
    const c = l.find((x) => x.id === cur) || l[0];
    if (c) {
      setCur(c.id);
      const r = await get('/api/archive/search?collectionId=' + c.id);
      setItems(r.items);
    }
  };
  useEffect(() => {
    load().catch(errorToast);
  }, [cur]);
  if (!list) return html`<p class="muted">Yükleniyor…</p>`;
  const c = list.find((x) => x.id === cur);
  return html`<div class="grid" style="grid-template-columns:240px minmax(0,1fr);gap:12px;align-items:start">
    <section class="card col gap">
      ${list.map((x) => html`<button class=${cls('filter', x.id === cur && 'on')} onClick=${() => setCur(x.id)}><span>${x.name}</span><span class="c">${x.items.length}</span></button>`)}
      <button class="btn small" onClick=${async () => { const name = await promptDialog({ title: 'Yeni koleksiyon', label: 'Ad' }); if (name) { const n = await post('/api/collections', { name }); setCur(n.id); load(); } }}>+ Yeni koleksiyon</button>
    </section>
    <section>
      ${c ? html`<div class="row between wrap"><h2>${c.name}</h2><div class="row gap">
          ${c.removed?.length > 0 && html`<button class="btn small" onClick=${async () => (await post(`/api/collections/${c.id}/undo`), load())}>Son çıkarmayı geri al</button>`}
          <button class="btn small" onClick=${async () => { try { const done = await watchJob(await post(`/api/collections/${c.id}/export`)); toast(`${done.result.ok} orijinal dışa çıkarıldı (SHA-256 eşleşti)${done.result.failed ? `, ${done.result.failed} hata` : ''}`, done.result.failed ? 'error' : 'ok', 9000); } catch (e) { if (!e.job) errorToast(e); } }}>Orijinalleri dışa çıkar</button></div></div>
        <p class="muted small">Koleksiyondan çıkarmak arşivden silmez.</p>
        <div class="obj-grid">${items.map((o) => html`<div class="obj"><${Thumb} o=${o} /><div class="m row between"><span style="overflow:hidden;text-overflow:ellipsis">${o.origName}</span><button class="btn ghost small" onClick=${async () => (await post(`/api/collections/${c.id}/remove`, { ids: [o.id] }), load())}>Çıkar</button></div></div>`)}</div>
        ${!items.length && html`<div class="empty">Koleksiyon boş. “Ara ve bul” sekmesinde öğeleri seçip “Koleksiyona ekle”.</div>`}` : html`<div class="empty">Koleksiyon yok.</div>`}
    </section>
  </div>`;
}

function Backup({ st }) {
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (!e.job) errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="grid g2">
    <section class="card col gap">
      <h2>Katalog yedeği</h2>
      <p class="muted small">Görevler, projeler, seçimler, kadrajlar, presetler, teslim kayıtları ve arşiv kataloğu (orijinaller hariç). Küçük ve hızlıdır.</p>
      <button class="btn" disabled=${busy} onClick=${() => run(async () => { const done = await watchJob(await post('/api/backup/catalog')); toast('Katalog yedeği: ' + done.result.dir, 'ok', 9000); })}>Katalog yedeği al (kütüphane içine)</button>
      <button class="btn" disabled=${busy} onClick=${() => run(async () => { const r = await pickFolder({ title: 'Yedek nereye?' }); if (!r) return; const done = await watchJob(await post('/api/backup/catalog', { dir: r.path })); toast('Katalog yedeği: ' + done.result.dir, 'ok', 9000); })}>Klasör seçerek katalog yedeği…</button>
      <h2 style="margin-top:12px">Tam yedek</h2>
      <p class="muted small">Katalog + arşivdeki doğrulanmış orijinaller. Hedefte yer kontrol edilir; erişilemeyen dosya varsa yedek adı _EKSIK ile biter.</p>
      <button class="btn" disabled=${busy || !st?.connected} onClick=${() => run(async () => { const r = await pickFolder({ title: 'Tam yedek hedefi (harici disk önerilir)' }); if (!r) return; const done = await watchJob(await post('/api/backup/full', { dir: r.path })); toast('Tam yedek: ' + done.result.dir, 'ok', 9000); })}>Tam yedek al…</button>
    </section>
    <section class="card col gap">
      <h2>Yedeği doğrula ve geri yükle</h2>
      <p class="muted small">Geri yükleme mevcut kütüphanenin üzerine yazmaz: boş bir klasörde <b>yeni bir kütüphane</b> oluşturur. Sonra o kütüphaneyi açabilirsiniz.</p>
      <button class="btn" disabled=${busy} onClick=${() => run(async () => { const r = await pickFolder({ title: 'Yedek klasörü (CekimAlani_KatalogYedegi_… veya tam yedek)' }); if (!r) return; const res = await post('/api/backup/validate', { dir: r.path }); setV({ ...res, dir: r.path }); })}>Yedek seç ve doğrula…</button>
      ${v && html`<div class=${cls('alert', v.ok ? 'ok' : 'bad')}><span class="ic">${v.ok ? '✓' : '!'}</span><div>${v.ok ? html`Yedek sağlam: ${v.manifest?.kind} · ${v.manifest?.files} dosya · ${fmtDateTime(v.manifest?.createdAt)}` : html`Yedek bozuk: ${v.problems.slice(0, 5).join('; ')}`}</div></div>`}
      ${v?.ok && html`<button class="btn primary" disabled=${busy} onClick=${() => run(async () => {
        const t = await pickFolder({ title: 'Yeni kütüphane için BOŞ klasör' });
        if (!t) return;
        const r = await post('/api/backup/restore', { dir: v.dir, target: t.path });
        if (await confirmDialog({ title: 'Geri yükleme tamamlandı', body: `${r.projects} proje, ${r.tasks} görev, ${r.files} dosya yeni kütüphaneye yazıldı: ${r.libraryDir}. Şimdi bu kütüphaneyi açayım mı? (Mevcut kütüphane olduğu gibi kalır.)`, ok: 'Yeni kütüphaneyi aç' })) {
          await post('/api/library/open', { dir: r.libraryDir });
          await refreshBoot();
          location.hash = '#/bugun';
          location.reload();
        }
      })}>Yeni kütüphaneye geri yükle…</button>`}
      <hr />
      <h4>Başka bir kütüphane aç</h4>
      <p class="muted small mono">Şu an: ${store.boot?.libraryDir}</p>
      <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'Kütüphane klasörü (içinde katalog/ olan)' }); if (!r) return; try { await post('/api/library/open', { dir: r.path }); location.hash = '#/bugun'; location.reload(); } catch (e) { errorToast(e); } }}>Kütüphane aç…</button>
    </section>
  </div>`;
}

export function Storage() {
  const [s, setS] = useState(null);
  const load = async () => setS(await get('/api/storage'));
  useEffect(() => {
    load().catch(errorToast);
  }, []);
  if (!s) return html`<p class="muted">Hesaplanıyor…</p>`;
  const L = { onbellek: 'Önizleme önbelleği (silinebilir)', ciktilar: 'Üretilmiş çıktılar', teslimler: 'Teslim ZIP’leri', adobe: 'Adobe köprü klasörleri', gecici: 'Geçici', yuklenen: 'Tarayıcıdan yüklenenler', yedekler: 'Yedekler' };
  return html`<div class="grid g2">
    <section class="card">
      <h2>Kütüphane</h2>
      <p class="mono small">${s.libraryDir}</p>
      ${s.lowSpace && html`<div class="alert bad"><span class="ic">!</span><div>Diskte az yer kaldı (${fmtBytes(s.libraryDisk.free)}).</div></div>`}
      <table class="t"><tbody>${Object.entries(s.parts).map(([k, v]) => html`<tr><td>${L[k] || k}</td><td>${fmtBytes(v.bytes)}</td><td class="muted">${v.files} dosya</td></tr>`)}</tbody></table>
      <p class="small muted">Disk: boş ${fmtBytes(s.libraryDisk.free)} / ${fmtBytes(s.libraryDisk.total)}</p>
      <button class="btn" onClick=${async () => { if (await confirmDialog({ title: 'Önizleme önbelleğini temizle', body: 'Yalnız yeniden üretilebilir küçük resim ve önizlemeler silinir. Orijinaller, arşiv, çıktılar ve teslimler etkilenmez.', ok: 'Temizle' })) { const r = await post('/api/storage/clear-cache'); toast('Önbellek temizlendi', 'ok'); load(); } }}>Önizleme önbelleğini temizle</button>
    </section>
    <section class="card">
      <h2>En çok yer kaplayan projeler</h2>
      <table class="t"><tbody>${s.byProject.map((p) => html`<tr><td><a href=${`#/proje/${p.id}/teslim`}>${p.name}</a></td><td>${fmtBytes(p.bytes)}</td></tr>`)}</tbody></table>
      <h4 style="margin-top:12px">Arşiv</h4>
      <p class="small">${s.archive.text}${s.archive.free != null ? ` · boş ${fmtBytes(s.archive.free)}` : ''}</p>
    </section>
  </div>`;
}

/** Arşiv küçük resmi; üretilemediyse (ör. bozuk/desteklenmeyen dosya) uzantı etiketi gösterir. */
function Thumb({ o, style = '' }) {
  if (o.thumb === false) {
    const ext = (o.origName.split('.').pop() || '?').toUpperCase();
    return html`<div class="noprev" style=${`display:flex;align-items:center;justify-content:center;aspect-ratio:3/2;background:#111;color:#888;font-weight:600;${style}`} title="Önizleme üretilemedi">${ext}</div>`;
  }
  return html`<img loading="lazy" src=${`/api/archive/${o.id}/thumb`} alt="" style=${style} />`;
}
