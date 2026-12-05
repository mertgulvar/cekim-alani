import { html, useState, useEffect, useRef, useMemo, useCallback, get, post, patch, toast, errorToast, fmtDateTime, fmtBytes, cls, isTyping, setQuery, confirmDialog, PICK_LABEL } from '../lib.js';

const FILTERS = [
  ['all', 'Tümü'],
  ['undecided', 'Kararsız'],
  ['picked', 'Seçildi'],
  ['rejected', 'Elendi'],
  ['favorite', 'Favori'],
  ['cover', 'Kapak adayı'],
  ['story', 'Story için'],
  ['check', 'Kontrol et'],
  ['dup', 'Birebir kopyalar'],
  ['raw', 'RAW / RAW+JPEG'],
  ['missing', 'Kaynak bulunamadı'],
];

function passes(a, f) {
  switch (f) {
    case 'undecided':
      return a.pick === 'undecided' && !a.dupOf;
    case 'picked':
      return a.pick === 'picked';
    case 'rejected':
      return a.pick === 'rejected';
    case 'favorite':
      return a.favorite;
    case 'cover':
      return a.coverCandidate || a.coverPick;
    case 'story':
      return a.storyPick;
    case 'check':
      return a.flags?.length > 0;
    case 'dup':
      return !!a.dupOf;
    case 'raw':
      return a.kind === 'raw' || a.pairId;
    case 'missing':
      return a.status === 'missing';
    default:
      return true;
  }
}

export function CullView({ data, p, reload, updateAssets, setProject, route }) {
  const all = useMemo(() => data.assets.filter((a) => a.kind !== 'video' && !(a.hiddenInPair && a.pairId)), [data.assets]);
  const [filter, setFilter] = useState(route.query.filtre || 'all');
  const [mode, setMode] = useState(route.query.gorunum || 'grid'); // grid | loupe | compare | groups
  const [groupId, setGroupId] = useState(null);
  const [cur, setCur] = useState(route.query.kare || null);
  const [cmp, setCmp] = useState(null);
  const [right, setRight] = useState(true);
  const [multi, setMulti] = useState(new Set());
  const [thumbSize, setThumbSize] = useState(170);
  // Aynı görünümde adres değişirse (bağlantı, geri tuşu) filtre/görünüm/kare izlensin
  useEffect(() => {
    if (route.query.filtre) setFilter(route.query.filtre);
  }, [route.query.filtre]);
  useEffect(() => {
    if (route.query.gorunum) (setMode(route.query.gorunum), setGroupId(null));
  }, [route.query.gorunum]);
  useEffect(() => {
    if (route.query.kare) setCur(route.query.kare);
  }, [route.query.kare]);
  const list = useMemo(() => {
    let l = all.filter((a) => passes(a, filter));
    if (groupId) {
      const g = p.bursts?.find((b) => b.id === groupId);
      if (g) l = g.ids.map((id) => l.find((a) => a.id === id)).filter(Boolean);
    }
    return l;
  }, [all, filter, groupId, p.bursts]);
  const idx = Math.max(0, list.findIndex((a) => a.id === cur));
  const a = list[idx] || null;
  useEffect(() => {
    if (!cur && list[0]) setCur(list[0].id);
  }, [list]);
  const picked = all.filter((x) => x.pick === 'picked').length;
  const target = p.targets.feed;

  const select = async (ids, patchObj) => {
    // iyimser güncelleme
    updateAssets(data.assets.filter((x) => ids.includes(x.id)).map((x) => ({ ...x, ...patchObj })));
    try {
      await post(`/api/projects/${p.id}/selection`, { ids, patch: patchObj });
      setProject({ undoCount: (p.undoCount || 0) + 1, redoCount: 0 });
    } catch (e) {
      errorToast(e);
      reload();
    }
  };
  const targets = () => (multi.size ? [...multi] : a ? [a.id] : []);
  const undo = async (dir) => {
    const r = await post(`/api/projects/${p.id}/${dir}`);
    if (!r.affected) toast(dir === 'undo' ? 'Geri alınacak işlem yok' : 'Yinelenecek işlem yok');
    else toast(`${r.affected} kare ${dir === 'undo' ? 'geri alındı' : 'yinelendi'}`, 'ok', 1500);
    reload();
  };
  const step = (d) => {
    const n = list[idx + d];
    if (n) setCur(n.id);
  };
  const setAsset = async (body) => {
    try {
      const v = await patch(`/api/assets/${a.id}`, body);
      updateAssets([v]);
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || document.querySelector('.overlay')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        undo(e.shiftKey ? 'redo' : 'undo');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') (e.preventDefault(), step(1));
      else if (e.key === 'ArrowLeft') (e.preventDefault(), step(-1));
      else if (k === '1') select(targets(), { pick: 'picked' });
      else if (k === '2') select(targets(), { pick: 'rejected' });
      else if (k === '0') select(targets(), { pick: 'undecided' });
      else if (k === 'f' && a) select(targets(), { favorite: !a.favorite });
      else if (k === 'k' && a) select(targets(), { coverCandidate: !a.coverCandidate });
      else if (k === 's' && a) setAsset({ storyPick: !a.storyPick });
      else if (k === 'v' && a) setAsset({ coverPick: !a.coverPick });
      else if (k === 'g') setMode(mode === 'grid' ? 'loupe' : 'grid');
      else if (k === 'c') startCompare();
      else if (k === 'p') setRight(!right);
      else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const startCompare = () => {
    if (!a) return;
    if (mode === 'compare') return setMode('loupe');
    // karşılaştırma eşi: çoklu seçimde ikinci kare, yoksa aynı serideki sonraki kare
    let other = multi.size >= 2 ? [...multi].find((id) => id !== a.id) : null;
    if (!other) {
      const g = p.bursts?.find((b) => b.ids.includes(a.id));
      const ids = g ? g.ids : list.map((x) => x.id);
      const i = ids.indexOf(a.id);
      other = ids[i + 1] || ids[i - 1] || null;
    }
    if (!other) return toast('Karşılaştırılacak ikinci kare yok');
    setCmp(other);
    setMode('compare');
  };
  const bulkFiltered = async (patchObj, label) => {
    const ids = list.map((x) => x.id);
    if (!(await confirmDialog({ title: 'Filtrelenmiş görünümde toplu işlem', body: `${ids.length} kare “${label}” olacak. Geri alınabilir (Ctrl+Z).`, ok: 'Uygula' }))) return;
    await select(ids, patchObj);
    toast(`${ids.length} kare etkilendi`, 'ok');
  };
  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, all.filter((x) => passes(x, k)).length]));
  const tour = route.query.tur === '1';
  return html`<div class=${cls('desk', !right && 'noright')}>
    <aside class="left">
      <h4>Filtre</h4>
      ${FILTERS.map(([k, l]) => html`<button class=${cls('filter', filter === k && 'on')} onClick=${() => (setFilter(k), setGroupId(null))}><span>${l}</span><span class="c">${counts[k]}</span></button>`)}
      <h4 style="margin-top:14px">Seriler</h4>
      <button class=${cls('filter', mode === 'groups' && 'on')} onClick=${() => (setMode('groups'), setGroupId(null))}><span>Seri grupları</span><span class="c">${p.bursts?.length || 0}</span></button>
      ${groupId && html`<button class="filter on" onClick=${() => setGroupId(null)}><span>Bu seri ✕</span></button>`}
      <label class="field" style="margin-top:8px"><span>Benzerlik eşiği: ${p.burst.similarity}</span><input type="range" min="4" max="40" value=${p.burst.similarity} onChange=${async (e) => { await post(`/api/projects/${p.id}/bursts`, { similarity: Number(e.target.value) }); reload(); }} /></label>
      <label class="field"><span>Seri aralığı: ${p.burst.gapSec} sn</span><input type="range" min="0.5" max="10" step="0.5" value=${p.burst.gapSec} onChange=${async (e) => { await post(`/api/projects/${p.id}/bursts`, { gapSec: Number(e.target.value) }); reload(); }} /></label>
      <p class="muted small">Aynı kaynak ve ayarlar her taramada aynı grupları verir. Zamanı olmayan karelerde gruplama düşük güvenle yapılır.</p>
      <h4 style="margin-top:14px">Sıralama</h4>
      <select value=${p.sortMode || 'time'} onChange=${async (e) => { setProject(await patch(`/api/projects/${p.id}`, { sortMode: e.target.value })); reload(); }}>
        <option value="time">Çekim saati</option><option value="name">Dosya adı</option><option value="import">İçe alma sırası</option><option value="manual">Elle sıra</option>
      </select>
    </aside>
    <section class="center">
      <div class="toolbar">
        <span class=${cls('counter', target && picked > target && 'over')}>Seçili ${picked}${target ? ` / hedef ${target}` : ''}</span>
        <span class="muted small">· ${list.length} görünüyor${multi.size ? ` · ${multi.size} çoklu seçim` : ''}</span>
        <span class="grow"></span>
        <div class="row gap">
          <button class=${cls('btn small', mode === 'grid' && 'on')} onClick=${() => setMode('grid')} title="Izgara (G)">Izgara</button>
          <button class=${cls('btn small', mode === 'loupe' && 'on')} onClick=${() => setMode('loupe')} title="Büyük görünüm (G)">Büyük</button>
          <button class=${cls('btn small', mode === 'compare' && 'on')} onClick=${startCompare} title="Karşılaştır (C)">Karşılaştır</button>
          <button class=${cls('btn small', mode === 'groups' && 'on')} onClick=${() => setMode('groups')}>Seriler</button>
          ${mode === 'grid' && html`<input type="range" min="110" max="320" value=${thumbSize} onInput=${(e) => setThumbSize(Number(e.target.value))} aria-label="Küçük resim boyu" style="width:90px" />`}
          <button class="btn small" onClick=${() => undo('undo')} disabled=${!p.undoCount} title="Geri al (Ctrl+Z)">↶</button>
          <button class="btn small" onClick=${() => undo('redo')} disabled=${!p.redoCount} title="Yinele (Ctrl+Shift+Z)">↷</button>
          <details class="hide-sm" style="position:relative"><summary class="btn small">Toplu</summary>
            <div class="search-pop" style="width:280px;top:30px">
              <p class="muted small" style="padding:0 8px">Görünen ${list.length} karenin tümüne uygular.</p>
              <a class="res" href="#" onClick=${(e) => (e.preventDefault(), bulkFiltered({ pick: 'picked' }, 'Seçildi'))}>Görünenleri seç (${list.length})</a>
              <a class="res" href="#" onClick=${(e) => (e.preventDefault(), bulkFiltered({ pick: 'undecided' }, 'Kararsız'))}>Görünenleri sıfırla (${list.length})</a>
              <a class="res" href="#" onClick=${(e) => (e.preventDefault(), dedupe())}>Yalnız birebir kopyaları ele…</a>
            </div></details>
          <button class="btn small" onClick=${() => setRight(!right)} title="Sağ panel (P)">${right ? 'Paneli kapat' : 'Panel'}</button>
        </div>
      </div>
      ${tour && html`<div class="alert info" style="margin:8px 10px 0"><span class="ic">i</span><div><b>Prova:</b> Bir seriyi açın, <kbd>C</kbd> ile iki kareyi 1:1 karşılaştırın, <kbd>1</kbd> ile seçin. <a href=${`#/proje/${p.id}/kadraj`}>Kadraj ve renk</a> sekmesinde 4:5 kadrajı değiştirin, bir kareyi 9:16 kapak yapın, sonra <a href=${`#/proje/${p.id}/teslim`}>Teslim</a>’de örnek ZIP alın. <button class="btn ghost small" onClick=${() => setQuery({ tur: '' })}>Kapat</button></div></div>`}
      ${mode === 'grid' && html`<${Grid} list=${list} cur=${a?.id} multi=${multi} setMulti=${setMulti} size=${thumbSize} onOpen=${(id) => (setCur(id), setMode('loupe'))} onPick=${(id) => setCur(id)} />`}
      ${mode === 'loupe' && a && html`<${Loupe} a=${a} onPrev=${() => step(-1)} onNext=${() => step(1)} />`}
      ${mode === 'compare' && a && cmp && html`<${Compare} left=${a} right=${data.assets.find((x) => x.id === cmp)} onSwap=${() => { const c = cmp; setCmp(a.id); setCur(c); }} onPick=${(id, v) => select([id], { pick: v })} />`}
      ${mode === 'groups' && html`<${Groups} p=${p} assets=${data.assets} onOpen=${(g) => (setGroupId(g.id), setCur(g.ids[0]), setMode('grid'))} />`}
      ${!a && mode !== 'groups' && html`<div class="empty" style="margin:20px">${all.length ? 'Bu filtrede kare yok.' : html`Henüz kare yok. <a href=${`#/proje/${p.id}/ozet`}>İçe al</a>`}</div>`}
    </section>
    <aside class="right">${a && html`<${Inspector} a=${a} p=${p} data=${data} select=${select} setAsset=${setAsset} reload=${reload} />`}</aside>
    <div class="bottom">
      <div class="filmbar"><button class="btn ghost small" onClick=${() => step(-1)} aria-label="Önceki">←</button><span class="counter">${list.length ? idx + 1 : 0} / ${list.length}</span><button class="btn ghost small" onClick=${() => step(1)} aria-label="Sonraki">→</button>${a && html`<span>${a.name}</span><span class="dim">${a.meta.takenAt ? fmtDateTime(a.meta.takenAt) : 'Çekim saati bilinmiyor'}</span>`}</div>
      <${Film} list=${list} cur=${a?.id} onPick=${setCur} />
    </div>
  </div>`;

  async function dedupe() {
    const prev = await post(`/api/projects/${p.id}/dedupe-preview`);
    if (!prev.length) return toast('Birebir kopya yok');
    const ok = await confirmDialog({
      title: 'Birebir kopyaları ele',
      body: html`<p>Aşağıdaki ${prev.length} dosya aynı baytları taşıyan kopya olarak “Elendi” işaretlenecek. Dosyalar silinmez; işlem geri alınabilir.</p><ul class="small">${prev.slice(0, 30).map((x) => html`<li>${x.name} = ${x.dupOfName}</li>`)}</ul>`,
      ok: 'Ele',
    });
    if (ok) await select(prev.map((x) => x.id), { pick: 'rejected' });
  }
}

// yalnız kapsayıcıyı kaydırır; pencereyi kaydırmaz
function scrollInto(box, el, axis) {
  if (!box || !el) return;
  if (axis === 'x') {
    const l = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
    box.scrollLeft = Math.max(0, l);
  } else {
    const t = el.offsetTop - box.offsetTop;
    if (t < box.scrollTop) box.scrollTop = t;
    else if (t + el.clientHeight > box.scrollTop + box.clientHeight) box.scrollTop = t + el.clientHeight - box.clientHeight;
  }
}

function badges(a) {
  return html`<span class="tl">
      ${a.pick === 'picked' && html`<span class="pill picked">✓ Seçildi</span>`}
      ${a.pick === 'rejected' && html`<span class="pill rejected">✕ Elendi</span>`}
      ${a.favorite && html`<span class="pill fav">★</span>`}
    </span>
    <span class="tr">
      ${a.flags?.length > 0 && html`<span class="pill warn" title=${a.flags.map((f) => f.label).join(', ')}>Kontrol et</span>`}
      ${a.dupOf && html`<span class="pill info">Kopya</span>`}
      ${a.status === 'missing' && html`<span class="pill rejected">Kaynak yok</span>`}
    </span>
    <span class="bl">
      ${(a.kind === 'raw' || a.pairId) && html`<span class="pill">${a.pairId ? 'RAW+JPG' : 'RAW'}</span>`}
      ${a.coverCandidate && html`<span class="pill">Kapak?</span>`}
      ${a.coverPick && html`<span class="pill fav">Kapak</span>`}
      ${a.storyPick && html`<span class="pill">Story</span>`}
    </span>`;
}

function Grid({ list, cur, multi, setMulti, size, onOpen, onPick }) {
  const ref = useRef();
  useEffect(() => {
    scrollInto(ref.current, ref.current?.querySelector('.thumb.cur'), 'y');
  }, [cur]);
  // büyük listede yalnız görünen kısım + tampon çizilir
  const [limit, setLimit] = useState(200);
  useEffect(() => setLimit(200), [list.length]);
  return html`<div class="gridview" ref=${ref} style=${{ '--tw': size + 'px' }} onScroll=${(e) => { const el = e.target; if (el.scrollTop + el.clientHeight > el.scrollHeight - 600 && limit < list.length) setLimit(limit + 200); }}>
    ${list.slice(0, limit).map(
      (a) => html`<button class=${cls('thumb', a.id === cur && 'cur', multi.has(a.id) && 'sel', a.pick === 'rejected' && 'rejected')}
        onClick=${(e) => {
          if (e.shiftKey || e.metaKey || e.ctrlKey) {
            const s = new Set(multi);
            s.has(a.id) ? s.delete(a.id) : s.add(a.id);
            setMulti(s);
          } else {
            setMulti(new Set());
            onPick(a.id);
          }
        }}
        onDblClick=${() => onOpen(a.id)} title=${a.name + ' — çift tık: büyük görünüm; Shift/Ctrl: çoklu seçim'}>
        <img loading="lazy" src=${`/api/assets/${a.id}/thumb`} alt=${a.name} />
        ${badges(a)}
      </button>`,
    )}
  </div>`;
}

function Film({ list, cur, onPick }) {
  const ref = useRef();
  useEffect(() => {
    scrollInto(ref.current, ref.current?.querySelector('.thumb.cur'), 'x');
  }, [cur]);
  const i = Math.max(0, list.findIndex((a) => a.id === cur));
  const win = list.slice(Math.max(0, i - 40), i + 40);
  return html`<div class="film" ref=${ref}>${win.map((a) => html`<button class=${cls('thumb', a.id === cur && 'cur', a.pick === 'rejected' && 'rejected')} onClick=${() => onPick(a.id)} title=${a.name}><img loading="lazy" src=${`/api/assets/${a.id}/thumb`} alt="" />${a.pick === 'picked' && html`<span class="tl"><span class="pill picked">✓</span></span>`}</button>`)}</div>`;
}

function Loupe({ a, onPrev, onNext }) {
  const [zoom, setZoom] = useState(false);
  const ref = useRef();
  useEffect(() => setZoom(false), [a.id]);
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e)) return;
      if (e.key.toLowerCase() === 'z' && !e.ctrlKey && !e.metaKey) setZoom((z) => !z);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (zoom && ref.current) {
      const el = ref.current;
      setTimeout(() => {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
        el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
      }, 50);
    }
  }, [zoom]);
  const drag = useRef(null);
  return html`<div class=${cls('loupe', zoom && 'zoom')} ref=${ref}
      onMouseDown=${(e) => zoom && (drag.current = { x: e.clientX, y: e.clientY, l: ref.current.scrollLeft, t: ref.current.scrollTop })}
      onMouseMove=${(e) => { if (drag.current) { ref.current.scrollLeft = drag.current.l - (e.clientX - drag.current.x); ref.current.scrollTop = drag.current.t - (e.clientY - drag.current.y); } }}
      onMouseUp=${() => (drag.current = null)} onMouseLeave=${() => (drag.current = null)}>
    <img src=${zoom ? `/api/assets/${a.id}/full` : `/api/assets/${a.id}/preview`} alt=${a.name} onDblClick=${() => setZoom(!zoom)} />
    ${!zoom && html`<button class="btn nav-btn" style="left:8px" onClick=${onPrev} aria-label="Önceki">←</button><button class="btn nav-btn" style="right:8px" onClick=${onNext} aria-label="Sonraki">→</button>`}
    <div style="position:absolute;left:10px;bottom:10px" class="row gap"><button class="btn small" onClick=${() => setZoom(!zoom)}>${zoom ? 'Sığdır' : '1:1 piksel (Z)'}</button>${a.meta.rawPreview && html`<span class="badge warn">RAW önizlemesi</span>`}</div>
  </div>`;
}

function Compare({ left, right, onSwap, onPick }) {
  // iki tarafta aynı bölgeye yakınlaşma: ortak ölçek ve kaydırma
  const [v, setV] = useState({ s: 0, x: 0, y: 0 }); // s=0 → sığdır
  const [dims, setDims] = useState({ w: 1, h: 1 });
  const box = useRef();
  const drag = useRef(null);
  const fit = () => {
    const el = box.current;
    if (!el) return 0.1;
    return Math.min(el.clientWidth / dims.w, el.clientHeight / dims.h);
  };
  const scale = v.s || fit();
  const setScale = (s, cx, cy) => {
    const el = box.current;
    const old = scale;
    const px = cx ?? el.clientWidth / 2;
    const py = cy ?? el.clientHeight / 2;
    const nx = px - ((px - v.x) * s) / old;
    const ny = py - ((py - v.y) * s) / old;
    setV({ s, x: nx, y: ny });
  };
  useEffect(() => {
    setV({ s: 0, x: 0, y: 0 });
    setDims({ w: left.meta.width || 1, h: left.meta.height || 1 });
  }, [left.id, right?.id]);
  if (!right) return null;
  const side = (a, label) => html`<div class="side" onWheel=${(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setScale(Math.max(0.05, Math.min(4, scale * (e.deltaY < 0 ? 1.15 : 0.87))), e.clientX - r.left, e.clientY - r.top); }}
      onMouseDown=${(e) => (drag.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y })}
      onMouseMove=${(e) => drag.current && setV({ s: scale, x: drag.current.vx + e.clientX - drag.current.x, y: drag.current.vy + e.clientY - drag.current.y })}
      onMouseUp=${() => (drag.current = null)} onMouseLeave=${() => (drag.current = null)}>
    <div class="cap"><span class="badge">${label}: ${a.name}</span>
      <button class=${cls('btn small', a.pick === 'picked' && 'on')} onClick=${() => onPick(a.id, a.pick === 'picked' ? 'undecided' : 'picked')}>${a.pick === 'picked' ? '✓ Seçildi' : 'Seç'}</button>
      <button class=${cls('btn small', a.pick === 'rejected' && 'on')} onClick=${() => onPick(a.id, 'rejected')}>Ele</button></div>
    <img src=${v.s >= 0.5 ? `/api/assets/${a.id}/full` : `/api/assets/${a.id}/preview`} style=${{ width: dims.w * scale + 'px', transform: `translate(${v.s ? v.x : (box.current?.clientWidth - dims.w * scale) / 2 || 0}px, ${v.s ? v.y : (box.current?.clientHeight - dims.h * scale) / 2 || 0}px)` }} alt="" draggable="false" />
  </div>`;
  return html`<div class="col" style="flex:1;min-height:0">
    <div class="toolbar"><span class="small muted">Eşzamanlı yakınlaşma — tekerlek veya düğme; sürükleyerek kaydırın.</span><span class="grow"></span>
      <button class="btn small" onClick=${() => setV({ s: 0, x: 0, y: 0 })}>Sığdır</button>
      <button class="btn small" onClick=${() => setScale(1)}>1:1 piksel</button>
      <button class="btn small" onClick=${() => setScale(Math.min(4, scale * 1.5))}>+</button>
      <button class="btn small" onClick=${() => setScale(Math.max(0.05, scale / 1.5))}>−</button>
      <button class="btn small" onClick=${onSwap}>Yer değiştir</button></div>
    <div class="compare" ref=${box}>${side(left, 'Sol')}${side(right, 'Sağ')}</div>
  </div>`;
}

function Groups({ p, assets, onOpen }) {
  const byId = new Map(assets.map((a) => [a.id, a]));
  return html`<div class="groups">
    ${(p.bursts || []).map((g) => {
      const items = g.ids.map((id) => byId.get(id)).filter(Boolean);
      const rep = items.find((x) => x.pick === 'picked') || items.find((x) => x.favorite) || items[0];
      if (!rep) return null;
      const sel = items.filter((x) => x.pick === 'picked').length;
      const span = g.span ? (g.span[0] === g.span[1] ? fmtDateTime(g.span[0]) : `${fmtDateTime(g.span[0])} – ${new Date(g.span[1]).toLocaleTimeString('tr-TR')}`) : 'Zaman bilinmiyor';
      return html`<button class="group" onClick=${() => onOpen(g)} style="padding:0;text-align:left;color:inherit">
        <div class="rep"><img loading="lazy" src=${`/api/assets/${rep.id}/thumb`} alt="" /><span class="tl" style="position:absolute;top:4px;left:4px"><span class="pill">${items.length} kare</span>${sel > 0 && html`<span class="pill picked">${sel} seçili</span>`}</span></div>
        <div class="meta"><span>${span}</span><span class="muted">${g.camera.split('|')[0]}${g.confidence !== 'yüksek' ? ' · güven: ' + g.confidence : ''}</span>${g.overlaps?.length > 0 && html`<span class="badge warn">Başka kamerayla aynı zaman — gruplama onayınızda</span>`}</div>
      </button>`;
    })}
  </div>`;
}

function Inspector({ a, p, data, select, setAsset, reload }) {
  const group = p.bursts?.find((b) => b.ids.includes(a.id));
  const pos = group ? group.ids.indexOf(a.id) : -1;
  const pair = a.pairId ? data.assets.find((x) => x.pairId === a.pairId && x.id !== a.id) : null;
  const dupOf = a.dupOf ? data.assets.find((x) => x.id === a.dupOf) : null;
  const [note, setNote] = useState(a.note || '');
  const [label, setLabel] = useState(a.label || '');
  useEffect(() => {
    setNote(a.note || '');
    setLabel(a.label || '');
  }, [a.id]);
  const m = a.meta;
  return html`<div class="col gap">
    <div class="pickbar">
      ${['picked', 'rejected', 'undecided'].map((k) => html`<button class=${cls('btn small', k, a.pick === k && 'on')} onClick=${() => select([a.id], { pick: k })}>${{ picked: '1 · Seç', rejected: '2 · Ele', undecided: '0 · Kararsız' }[k]}</button>`)}
    </div>
    <div class="row gap wrap">
      <button class=${cls('chip', a.favorite && 'on')} onClick=${() => select([a.id], { favorite: !a.favorite })}>★ Favori (F)</button>
      <button class=${cls('chip', a.coverCandidate && 'on')} onClick=${() => select([a.id], { coverCandidate: !a.coverCandidate })}>Kapak adayı (K)</button>
    </div>
    <div class="card" style="padding:10px">
      <h4>Story ve kapak</h4>
      <p class="muted small">Feed seçimi Story’ye otomatik atanmaz. Her format kendi kadrajını taşır.</p>
      <div class="row gap wrap">
        <button class=${cls('btn small', a.storyPick && 'on')} onClick=${() => setAsset({ storyPick: !a.storyPick })}>${a.storyPick ? '✓ Story’de (S)' : 'Bu kareyi Story’de kullan (S)'}</button>
        <button class=${cls('btn small', a.coverPick && 'on')} onClick=${() => setAsset({ coverPick: !a.coverPick })}>${a.coverPick ? '✓ Reels kapağı (V)' : 'Bu kareyi kapak olarak kullan (V)'}</button>
      </div>
    </div>
    ${a.flags?.length > 0 && html`<div class="alert"><span class="ic">!</span><div><b>Kontrol et</b> (isteğe bağlı): ${a.flags.map((f) => f.label).join(', ')}<div class="small muted">${a.qualityMethod}. Kasıtlı bulanıklık, loş ışık ve spot estetiği sizin kararınızdır; işaret seçimi paketten çıkarmaz.</div></div></div>`}
    ${dupOf && html`<div class="alert info"><span class="ic">=</span><div>Birebir kopya: <b>${dupOf.name}</b> ile aynı baytlar (SHA-256). Benzer kare değil.</div></div>`}
    ${a.wrongExt && html`<div class="alert"><span class="ic">!</span><div>${a.wrongExt}</div></div>`}
    ${pair && html`<div class="card" style="padding:10px">
      <h4>RAW + JPEG çifti</h4>
      <p class="small">${a.name} ↔ ${pair.name}</p>
      <p class="muted small">Seçim için düşük boyutlu önizleme, işleme için ana kaynak kullanılır.</p>
      <label class="field inline"><span>İşleme kaynağı</span><select value=${a.processRole || 'raw'} onChange=${(e) => setAsset({ processRole: e.target.value })}><option value="raw">RAW (Adobe köprüsü)</option><option value="jpeg">JPEG</option></select></label>
    </div>`}
    <dl class="kv">
      <dt>Dosya</dt><dd>${a.name}</dd>
      <dt>Boyut</dt><dd>${fmtBytes(a.size)}</dd>
      <dt>Çözünürlük</dt><dd>${m.width && m.height ? `${m.width}×${m.height}` : 'Bilinmiyor'}${m.rawPreview ? ' (RAW önizlemesi)' : ''}${m.rawSize ? ` · sensör ${m.rawSize.join('×')}` : ''}</dd>
      <dt>Çekim saati</dt><dd>${m.takenAt ? fmtDateTime(m.takenAt) : 'Bilinmiyor'}</dd>
      <dt>Kamera</dt><dd>${m.camera || 'Bilinmiyor'}</dd>
      <dt>Objektif</dt><dd>${m.lens || 'Bilinmiyor'}</dd>
      <dt>Yön (EXIF)</dt><dd>${m.orientation || 1}${m.orientation > 1 ? ' — başta normalize edildi' : ''}</dd>
      <dt>Renk profili</dt><dd>${m.icc || 'Yok (sRGB varsayılır)'}</dd>
      ${m.exposure && html`<dt>Pozlama</dt><dd>${m.exposure.t ? (m.exposure.t < 1 ? `1/${Math.round(1 / m.exposure.t)}` : m.exposure.t) + ' sn' : ''} ${m.exposure.f ? 'f/' + m.exposure.f : ''} ${m.exposure.iso ? 'ISO ' + m.exposure.iso : ''}</dd>`}
      <dt>Seri</dt><dd>${group ? `${pos + 1}. kare / ${group.ids.length}` : 'Tek kare'}</dd>
    </dl>
    ${group && html`<div class="row gap wrap">
      ${pos > 0 && html`<button class="btn small" onClick=${async () => (await post(`/api/projects/${p.id}/bursts`, { split: a.id }), reload())}>Seriyi buradan ayır</button>`}
      ${p.burst.splits.includes(a.id) && html`<button class="btn small" onClick=${async () => (await post(`/api/projects/${p.id}/bursts`, { unsplit: a.id }), reload())}>Önceki seriyle birleştir</button>`}
      ${(() => { const gi = p.bursts.indexOf(group); const prev = p.bursts[gi - 1]; return prev && html`<button class="btn small" onClick=${async () => (await post(`/api/projects/${p.id}/bursts`, { merge: [prev.ids[0], a.id] }), reload())}>Önceki grupla birleştir</button>`; })()}
    </div>`}
    <label class="field"><span>Etiket (PDF’de kısa ad olarak görünür)</span><input value=${label} onInput=${(e) => setLabel(e.target.value)} onBlur=${() => label !== (a.label || '') && select([a.id], { label })} /></label>
    <label class="field"><span>Not (iç kullanım)</span><textarea value=${note} onInput=${(e) => setNote(e.target.value)} onBlur=${() => note !== (a.note || '') && setAsset({ note })}></textarea></label>
    <div class="row gap wrap">
      <a class="btn small" href=${`/api/assets/${a.id}/original`} target="_blank">Orijinali aç</a>
      <button class="btn small" onClick=${async () => { const r = await post(`/api/assets/${a.id}/reveal`); toast(r.note); }}>Konumu göster</button>
      <a class="btn small" href=${`#/proje/${p.id}/kadraj?kare=${a.id}`}>Kadraja git →</a>
    </div>
  </div>`;
}
