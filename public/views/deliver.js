import { html, useState, useEffect, useRef, get, post, patch, toast, errorToast, watchJob, fmtDateTime, fmtBytes, cls, copyText, downloadPost, confirmDialog, promptDialog, pickFolder, setQuery, FORMAT_LABEL } from '../lib.js';

const STATE = {
  ready: ['Hazır', 'ok'],
  crop: ['Kadraj onayı bekliyor', 'warn'],
  adobe: ['Adobe ara dosyası bekleniyor', 'info'],
  blocked: ['Engelli', 'bad'],
};
const LINK = { kadraj: 'kadraj', renk: 'kadraj?panel=renk', kaynak: 'ozet?kaynak=1', teslim: 'teslim' };

export function DeliverView({ data, p, reload, setProject, route }) {
  const [chk, setChk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [opt, setOpt] = useState({ includePdf: true, includeKurgu: false, perPage: 12, orientation: 'portrait', note: '' });
  const [last, setLast] = useState(null);
  const load = async (deep = false) => {
    try {
      setChk(await get(`/api/projects/${p.id}/check${deep ? '?derin=1' : ''}`));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, [p.id, data.assets]);
  const hasVideoMarkers = data.assets.some((a) => a.kind === 'video' && a.markers?.length);
  const pack = async (partial) => {
    if (!chk) return;
    const waiting = chk.rows.filter((r) => r.state !== 'ready');
    if (waiting.length && !partial) {
      const ok = await confirmDialog({
        title: 'Bekleyen çıktılar var',
        body: html`<p>${waiting.length} çıktı hazır değil. Kısmi teslimde bu kareler pakete girmez, ZIP adı <b>_KISMI</b> ile biter ve teslim kaydında ayrıca listelenir.</p><ul class="small">${waiting.slice(0, 12).map((r) => html`<li>${r.name} · ${FORMAT_LABEL[r.format]} — ${r.issues.map((i) => i.text).join('; ')}</li>`)}</ul>`,
        ok: 'Kısmi teslim oluştur',
      });
      if (!ok) return;
      partial = true;
    }
    setBusy(true);
    try {
      const job = await post(`/api/projects/${p.id}/package`, { partial, includePdf: opt.includePdf, includeKurgu: opt.includeKurgu && hasVideoMarkers, pdfOptions: { perPage: opt.perPage, orientation: opt.orientation }, note: opt.note });
      const done = await watchJob(job);
      setLast(done.result);
      toast(`ZIP hazır ve doğrulandı: ${done.result.zipName}`, 'ok', 8000);
      reload();
    } catch (e) {
      if (!e.job) errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  if (!chk) return html`<div class="page"><p class="muted">Teslim denetimi yapılıyor…</p></div>`;
  const per = chk.per;
  const sel = route.query.paket;
  return html`<div class="page wide">
    <div class="grid g3">
      <section class="card" style="grid-column: span 2">
        <div class="row between wrap"><h2>Teslim denetimi</h2>
          <div class="row gap"><button class="btn small" onClick=${() => load(true)}>Dosyaları yeniden doğrula</button></div></div>
        <p style="font-size:15px"><b>${chk.summaryText}</b></p>
        <div class="grid g4" style="margin:10px 0">
          ${['feed', 'carousel', 'story', 'cover'].map((f) => per[f].total || per[f].target ? html`<div class="stat"><span class="muted small">${FORMAT_LABEL[f]}</span><b style="font-size:20px">${per[f].ready}${per[f].target ? html`<span class="muted" style="font-size:13px"> / hedef ${per[f].target}</span>` : ''}</b><span class="small muted">${per[f].total} satır${per[f].waitingCrop ? ` · ${per[f].waitingCrop} kadraj` : ''}${per[f].waitingAdobe ? ` · ${per[f].waitingAdobe} Adobe` : ''}${per[f].blocked ? ` · ${per[f].blocked} engel` : ''}</span></div>` : '')}
        </div>
        ${chk.colorMode !== 'adobe' && html`<div class="alert info"><span class="ic">i</span><div>Renk modu: <b>${chk.colorMode === 'demo' ? 'Demo yaklaşık renk' : 'Renk uygulanmadı'}</b>. Paket adı bunu belirtir. <a href=${`#/proje/${p.id}/kadraj?panel=renk`}>Renk ayarı</a></div></div>`}
        ${chk.carouselWarnings.map((w) => html`<div class="alert"><span class="ic">!</span><div>${w}</div></div>`)}
        <div class="scroll" style="max-height:46vh;margin-top:8px">
          <table class="t">
            <thead><tr><th></th><th>Kare</th><th>Format</th><th>Durum</th><th>Çıktı</th><th></th></tr></thead>
            <tbody>
              ${chk.rows.map((r) => html`<tr>
                <td><img src=${`/api/assets/${r.assetId}/thumb`} alt="" style="width:46px;height:34px;object-fit:cover;border-radius:3px" /></td>
                <td>${r.name}</td>
                <td class="small">${FORMAT_LABEL[r.format]}</td>
                <td><span class=${cls('badge', STATE[r.state][1])}>${STATE[r.state][0]}</span>${r.issues.map((i) => html`<div class="small muted">${i.text}</div>`)}</td>
                <td class="small">${r.outputState === 'ok' ? html`<span class="badge ok">✓ ${r.output.width}×${r.output.height} doğrulandı</span>` : r.outputState === 'bad' ? html`<span class="badge bad">Dosya hatalı</span>` : r.state === 'ready' ? html`<span class="muted">paketlemede üretilir</span>` : '—'}</td>
                <td>${r.issues[0] && html`<a class="btn small" href=${`#/proje/${p.id}/${LINK[r.issues[0].link] || 'kadraj'}${LINK[r.issues[0].link]?.includes('?') ? '&' : '?'}kare=${r.assetId}&format=${r.format === 'carousel' ? 'feed' : r.format}`}>Düzelt →</a>`}</td>
              </tr>`)}
            </tbody>
          </table>
          ${!chk.rows.length && html`<div class="empty">Teslim edilecek kare yok. <a href=${`#/proje/${p.id}/secki`}>Seçki</a></div>`}
        </div>
      </section>
      <section class="card">
        <h2>Paketle</h2>
        <label class="row gap"><input type="checkbox" checked=${opt.includePdf} onChange=${(e) => setOpt({ ...opt, includePdf: e.target.checked })} /> Seçki PDF’i ekle</label>
        ${opt.includePdf && html`<div class="row gap" style="margin:4px 0 6px 22px">
          <select value=${opt.perPage} onChange=${(e) => setOpt({ ...opt, perPage: Number(e.target.value) })}><option value="6">6 / sayfa</option><option value="12">12 / sayfa</option><option value="20">20 / sayfa</option></select>
          <select value=${opt.orientation} onChange=${(e) => setOpt({ ...opt, orientation: e.target.value })}><option value="portrait">Dikey A4</option><option value="landscape">Yatay A4</option></select></div>`}
        <label class="row gap"><input type="checkbox" checked=${opt.includeKurgu} disabled=${!hasVideoMarkers} onChange=${(e) => setOpt({ ...opt, includeKurgu: e.target.checked })} /> Kurgu referans listesi ekle ${!hasVideoMarkers && html`<span class="muted small">(video işareti yok)</span>`}</label>
        <label class="field" style="margin-top:8px"><span>Teslim notu (iç kayıt)</span><input value=${opt.note} onInput=${(e) => setOpt({ ...opt, note: e.target.value })} /></label>
        <div class="col gap" style="margin-top:10px">
          <button class="btn primary big" disabled=${busy || !chk.rows.length} onClick=${() => pack(false)}>${busy ? 'Paketleniyor…' : chk.allReady ? 'ZIP oluştur' : 'ZIP oluştur…'}</button>
          ${!chk.allReady && chk.rows.some((r) => r.state === 'ready') && html`<button class="btn" disabled=${busy} onClick=${() => pack(true)}>Kısmi teslim (yalnız hazır olanlar)</button>`}
          <button class="btn" onClick=${() => downloadPost(`/api/projects/${p.id}/contact-sheet`, { perPage: opt.perPage, orientation: opt.orientation, includeNotes: true }, 'secki.pdf')}>Yalnız seçki PDF’i indir</button>
        </div>
        <p class="muted small">ZIP yerel diske yazılır, yeniden açılıp her dosya (ölçü, sRGB, EXIF yönü, GPS yok) doğrulandıktan sonra “hazır” denir. Kaynak dosya yolları ZIP içine yazılmaz.</p>
        ${last && html`<div class="alert ok"><span class="ic">✓</span><div><b>${last.zipName}</b><br />${last.members} dosya · ${last.reused} çıktı önbellekten${last.partial ? ' · KISMİ' : ''}<div class="row gap" style="margin-top:6px"><a class="btn small" href=${`/api/deliveries/${last.deliveryId}/download`}>İndir</a><button class="btn small" onClick=${() => copyText(last.message)}>Mesajı kopyala</button></div></div></div>`}
      </section>
    </div>

    <div class="grid g2" style="margin-top:12px">
      <${Naming} p=${p} setProject=${setProject} />
      <${CarouselDesk} data=${data} p=${p} setProject=${setProject} />
    </div>

    <section class="card" style="margin-top:12px">
      <h2>Teslim geçmişi</h2>
      ${data.deliveries.length ? html`<div class="col gap">${data.deliveries.map((d) => html`<${DeliveryRow} d=${d} p=${p} open=${sel === d.id} reload=${reload} data=${data} />`)}</div>` : html`<p class="muted">Henüz paket yok.</p>`}
    </section>
    <${Revisions} data=${data} p=${p} reload=${reload} />
  </div>`;
}

function Naming({ p, setProject }) {
  const [n, setN] = useState(p.naming);
  const [plan, setPlan] = useState(null);
  const t = useRef();
  useEffect(() => {
    clearTimeout(t.current);
    t.current = setTimeout(async () => {
      try {
        setPlan(await post(`/api/projects/${p.id}/names`, { naming: n }));
      } catch (e) {
        errorToast(e);
      }
    }, 250);
  }, [JSON.stringify(n)]);
  const set = (k, v) => setN({ ...n, [k]: v });
  const changed = JSON.stringify(n) !== JSON.stringify(p.naming);
  return html`<section class="card">
    <h2>Toplu adlandırma</h2>
    <div class="grid g2">
      <label class="field"><span>Desen</span><select value=${n.pattern} onChange=${(e) => set('pattern', e.target.value)}>
        <option value="original">Orijinal adı koru</option><option value="event_seq">Etkinlik + sıra</option><option value="date_event_seq">Tarih + etkinlik + sıra</option><option value="custom">Özel şablon</option></select></label>
      <label class="field"><span>Etkinlik kodu</span><input value=${n.eventCode} onInput=${(e) => set('eventCode', e.target.value)} /></label>
      ${n.pattern === 'custom' && html`<label class="field" style="grid-column:span 2"><span>Özel şablon — {ETKINLIK} {TARIH} {SIRA} {FORMAT} {ORIJINAL}</span><input class="mono" value=${n.customTemplate} onInput=${(e) => set('customTemplate', e.target.value)} /></label>`}
      <label class="field"><span>Ayraç</span><select value=${n.separator} onChange=${(e) => set('separator', e.target.value)}><option value="_">_ alt çizgi</option><option value="-">- tire</option></select></label>
      <label class="field"><span>Sıra hanesi</span><select value=${n.seqPad} onChange=${(e) => set('seqPad', Number(e.target.value))}><option value="2">01</option><option value="3">001</option><option value="4">0001</option></select></label>
    </div>
    <div class="row gap wrap small">
      <label class="row gap"><input type="checkbox" checked=${n.ascii} onChange=${(e) => set('ascii', e.target.checked)} /> Türkçe karakterleri ASCII’ye çevir (ş→s)</label>
      <label class="row gap"><input type="checkbox" checked=${n.carouselPrefix} onChange=${(e) => set('carouselPrefix', e.target.checked)} /> Carousel dosyalarına sıra öneki</label>
    </div>
    ${plan && html`<p class="muted small">${plan.rule}</p>
      ${plan.conflicts?.length > 0 && html`<div class="alert"><span class="ic">!</span><div>${plan.conflicts.length} ad çakışması — benzersiz etiket eklendi.</div></div>`}
      <div class="scroll" style="max-height:220px"><table class="t small"><thead><tr><th>Klasör</th><th>Yeni ad</th><th>Kaynak</th></tr></thead>
      <tbody>${plan.items.slice(0, 80).map((it) => html`<tr><td class="mono">${it.folder}</td><td class="mono">${it.name}</td><td class="muted">${it.originalName}</td></tr>`)}</tbody></table></div>`}
    <div class="row end gap" style="margin-top:8px">
      ${changed && html`<button class="btn ghost" onClick=${() => setN(p.naming)}>Geri al</button>`}
      <button class="btn primary" disabled=${!changed} onClick=${async () => { setProject(await patch(`/api/projects/${p.id}`, { naming: n })); toast('Adlandırma kaydedildi', 'ok'); }}>Kaydet</button>
    </div>
  </section>`;
}

function CarouselDesk({ data, p, setProject }) {
  const cars = p.carousels || [];
  const car = cars.find((c) => c.id === p.activeCarouselId) || cars[0];
  const byId = new Map(data.assets.map((a) => [a.id, a]));
  const pool = data.assets.filter((a) => a.pick === 'picked' && a.kind !== 'video');
  const [drag, setDrag] = useState(null);
  const [slide, setSlide] = useState(0);
  if (!car) return null;
  const save = async (items, extra = {}) => {
    const next = cars.map((c) => (c.id === car.id ? { ...c, items, ...extra } : c));
    setProject(await patch(`/api/projects/${p.id}`, { carousels: next }));
  };
  const items = car.items.filter((id) => byId.has(id));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const n = [...items];
    [n[i], n[j]] = [n[j], n[i]];
    save(n);
  };
  const cur = byId.get(items[Math.min(slide, items.length - 1)]);
  return html`<section class="card">
    <div class="row between wrap"><h2>Carousel masası</h2>
      <div class="row gap">
        <select value=${car.id} onChange=${async (e) => setProject(await patch(`/api/projects/${p.id}`, { activeCarouselId: e.target.value }))}>${cars.map((c) => html`<option value=${c.id}>${c.name} (${c.items.length})</option>`)}</select>
        <button class="btn small" onClick=${async () => { const name = await promptDialog({ title: 'Yeni carousel', label: 'Ad', value: `Carousel ${cars.length + 1}` }); if (name) { const id = 'car_' + Date.now().toString(36); setProject(await patch(`/api/projects/${p.id}`, { carousels: [...cars, { id, name, items: [], coverFirst: true }], activeCarouselId: id })); } }}>+ Yeni</button>
      </div></div>
    <p class="muted small">Carousel slaytları feed 4:5 kadrajını kullanır. En fazla 20 slayt. Teslimde aktif carousel paketlenir.</p>
    <div class="grid g2">
      <div>
        <div class="carousel-list">
          ${items.map((id, i) => {
            const a = byId.get(id);
            return html`<div class=${cls('carousel-item', drag === i && 'dragging')} draggable="true" onDragStart=${() => setDrag(i)} onDragOver=${(e) => e.preventDefault()} onDrop=${() => { if (drag == null || drag === i) return; const n = [...items]; const [x] = n.splice(drag, 1); n.splice(i, 0, x); setDrag(null); save(n); }} onDragEnd=${() => setDrag(null)} onClick=${() => setSlide(i)}>
              <b>${i + 1}</b><img src=${`/api/assets/${id}/thumb`} alt="" /><span class="small">${a.name}${!a.crops.feed?.ready ? html` <span class="badge warn">kadraj</span>` : ''}</span>
              <span class="row"><button class="btn ghost small" aria-label="Yukarı" onClick=${(e) => (e.stopPropagation(), move(i, -1))}>↑</button><button class="btn ghost small" aria-label="Aşağı" onClick=${(e) => (e.stopPropagation(), move(i, 1))}>↓</button><button class="btn ghost small" aria-label="Çıkar" onClick=${(e) => (e.stopPropagation(), save(items.filter((x) => x !== id)))}>×</button></span>
            </div>`;
          })}
        </div>
        ${!items.length && html`<p class="muted small">Aşağıdan seçili kareleri ekleyin.</p>`}
        <details style="margin-top:8px"><summary class="small">Seçili karelerden ekle (${pool.filter((a) => !items.includes(a.id)).length})</summary>
          <div class="row wrap gap" style="margin-top:6px">${pool.filter((a) => !items.includes(a.id)).map((a) => html`<button class="thumb" style="width:70px;height:56px" title=${a.name} disabled=${items.length >= 20} onClick=${() => save([...items, a.id])}><img src=${`/api/assets/${a.id}/thumb`} alt=${a.name} /></button>`)}</div>
        </details>
      </div>
      <div class="col gap" style="align-items:center">
        <div class="phone"><div class="screen">
          <div style="height:36px;display:flex;align-items:center;padding:0 10px;font-size:11px;color:#ddd">● hesap_adı</div>
          ${cur ? html`<img class="slide" src=${`/api/assets/${cur.id}/render/feed?olcek=0.25&v=${cur.crops.feed?.version || 0}`} alt="" />` : html`<div class="slide" style="background:#111"></div>`}
          <div style="text-align:center;font-size:11px;color:#aaa;padding:4px">${items.length ? `${Math.min(slide, items.length - 1) + 1} / ${items.length}` : ''}</div>
        </div></div>
        <div class="row gap"><button class="btn small" onClick=${() => setSlide(Math.max(0, slide - 1))}>‹</button><button class="btn small" onClick=${() => setSlide(Math.min(items.length - 1, slide + 1))}>›</button></div>
        <span class="small muted">Telefon önizlemesi — gerçek oran, arayüz yaklaşık.</span>
      </div>
    </div>
  </section>`;
}

function DeliveryRow({ d, p, open, reload, data }) {
  const [o, setO] = useState(open);
  const [v, setV] = useState(null);
  const ref = useRef();
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'center' });
  }, []);
  const verify = async (pathArg) => {
    try {
      const r = await post(`/api/deliveries/${d.id}/verify`, pathArg ? { path: pathArg } : {});
      setV(r);
      toast(r.ok ? 'ZIP doğrulandı' : 'ZIP doğrulanamadı: ' + (r.problems || []).slice(0, 2).join(', '), r.ok ? 'ok' : 'error');
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const restore = async () => {
    if (!(await confirmDialog({ title: `v${d.version} seçkisine dön`, body: 'Bu paketin seçimi, kadrajları ve carousel sırası projeye geri yüklenir. Sonra yeni sürüm olarak paketleyebilirsiniz. Mevcut seçim değişir.', ok: 'Geri yükle' }))) return;
    try {
      const r = await post(`/api/deliveries/${d.id}/restore`);
      toast(`${r.restored} kare v${r.version} durumuna döndü`, 'ok');
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const c = d.counts || {};
  return html`<div class="card flat" ref=${ref} style=${open ? 'border-color:var(--accent)' : ''}>
    <div class="row between wrap gap">
      <div class="col"><b class="mono">${d.zipName}</b><span class="small muted">v${d.version} · ${fmtDateTime(d.createdAt)} · ${c.members ?? '?'} dosya${d.presetName ? ' · ' + d.presetName : ''}${d.isDemo ? ' · DEMO' : ''}</span></div>
      <div class="row gap wrap">
        ${d.partial && html`<span class="badge warn">KISMİ</span>`}
        ${d.stale ? html`<span class="badge bad" title=${d.staleReason}>Denetim geçersiz</span>` : d.verifyOk ? html`<span class="badge ok">✓ doğrulandı</span>` : html`<span class="badge bad">doğrulanmadı</span>`}
        <a class="btn small" href=${`/api/deliveries/${d.id}/download`}>İndir</a>
        <button class="btn small" onClick=${() => copyText(d.message)}>Mesajı kopyala</button>
        <button class="btn small" onClick=${() => setO(!o)}>${o ? 'Kapat' : 'Ayrıntı'}</button>
      </div>
    </div>
    ${o && html`<div class="col gap" style="margin-top:8px">
      <p class="small">${d.message}</p>
      ${d.staleReason && html`<div class="alert"><span class="ic">!</span><div>${d.staleReason}</div></div>`}
      ${d.changed && html`<p class="small muted">Önceki sürüme göre: +${d.changed.added?.length || 0} eklendi, −${d.changed.removed?.length || 0} çıkarıldı, ${d.changed.changed?.length || 0} değişti · ${d.reused || 0} çıktı yeniden kullanıldı</p>`}
      ${d.excluded?.length > 0 && html`<details class="small"><summary>Dışarıda bırakılan ${d.excluded.length} çıktı</summary>${d.excluded.map((x) => html`<div>${x.name} · ${FORMAT_LABEL[x.format]} — ${x.reason}</div>`)}</details>`}
      <details class="small"><summary>ZIP içeriği (${d.members.length})</summary><div class="mono" style="max-height:200px;overflow:auto">${d.members.map((m) => html`<div>${m.name}</div>`)}</div></details>
      <div class="row gap wrap">
        <button class="btn small" onClick=${() => verify()}>Yeniden doğrula</button>
        <button class="btn small" onClick=${async () => { const r = await pickFolder({ title: 'ZIP’in yeni konumu', files: false, note: 'ZIP’in bulunduğu klasörü seçin; ad değişmediyse bulunur.' }); if (r) verify(r.path.replace(/\/$/, '') + '/' + d.zipName); }}>ZIP taşındı — yeni konumu göster</button>
        <a class="btn small" href=${`/api/deliveries/${d.id}/mapping`}>İç eşleşme listesi (CSV)</a>
        <button class="btn small" onClick=${restore}>Bu sürümü aç → yeni sürüm hazırla</button>
      </div>
      ${v && !v.ok && html`<div class="alert bad"><span class="ic">!</span><div>${(v.problems || []).join(', ')}</div></div>`}
    </div>`}
  </div>`;
}

function Revisions({ data, p, reload }) {
  const [text, setText] = useState('');
  const [aid, setAid] = useState('');
  const [fmt, setFmt] = useState('feed');
  const opts = data.assets.filter((a) => a.pick === 'picked' || a.storyPick || a.coverPick);
  const add = async (e) => {
    e.preventDefault();
    try {
      await post('/api/revisions', { projectId: p.id, deliveryId: data.deliveries[0]?.id || null, assetId: aid || opts[0]?.id, format: fmt, text });
      setText('');
      reload();
    } catch (err) {
      errorToast(err);
    }
  };
  const lbl = { waiting: ['Bekliyor', 'warn'], fixed: ['Düzeltildi', 'info'], approved: ['Onaylandı', 'ok'] };
  return html`<section class="card" style="margin-top:12px">
    <h2>Revizyon kuyruğu</h2>
    <form class="row gap wrap" onSubmit=${add}>
      <select value=${aid} onChange=${(e) => setAid(e.target.value)}>${opts.map((a) => html`<option value=${a.id}>${a.name}</option>`)}</select>
      <select value=${fmt} onChange=${(e) => setFmt(e.target.value)}><option value="feed">Feed</option><option value="story">Story</option><option value="cover">Kapak</option></select>
      <input class="grow" placeholder="ör. Oyuncunun ayağı kesilmiş, biraz geniş kadraj" value=${text} onInput=${(e) => setText(e.target.value)} />
      <button class="btn" disabled=${!text.trim() || !opts.length}>Ekle</button>
    </form>
    <table class="t" style="margin-top:8px"><tbody>
      ${data.revisions.map((r) => {
        const a = data.assets.find((x) => x.id === r.assetId);
        return html`<tr>
          <td><img src=${`/api/assets/${r.assetId}/thumb`} alt="" style="width:46px;height:34px;object-fit:cover" /></td>
          <td>${a?.name}<div class="small muted">${FORMAT_LABEL[r.format]} · ${fmtDateTime(r.createdAt)}</div></td>
          <td>${r.text}${r.after && html`<div class="small muted">Kadraj sürümü ${r.before?.version ?? '—'} → ${r.after.version}</div>`}</td>
          <td><span class=${cls('badge', lbl[r.status][1])}>${lbl[r.status][0]}</span></td>
          <td class="row gap">
            <a class="btn small" href=${`#/proje/${p.id}/kadraj?kare=${r.assetId}&format=${r.format === 'carousel' ? 'feed' : r.format}`}>Kadraja git</a>
            ${r.status === 'waiting' && html`<button class="btn small" onClick=${async () => (await patch(`/api/revisions/${r.id}`, { status: 'fixed' }), reload())}>Düzeltildi</button>`}
            ${r.status === 'fixed' && html`<button class="btn small" onClick=${async () => (await patch(`/api/revisions/${r.id}`, { status: 'approved' }), reload())}>Onaylandı</button>`}
          </td></tr>`;
      })}
    </tbody></table>
    ${!data.revisions.length && html`<p class="muted small">Revizyon yok.</p>`}
  </section>`;
}
