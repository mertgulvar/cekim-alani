import { html, useState, useEffect, useRef, useMemo, get, post, patch, del, go, toast, errorToast, watchJob, fmtDate, fmtDateTime, fmtBytes, cls, store, pickFolder, confirmDialog, promptDialog, setQuery, download, openDialog, closeDialog } from '../lib.js';
import { CullView } from './cull.js';
import { CropView } from './crop.js';
import { EditView } from './edit.js';
import { DeliverView } from './deliver.js';
import { refreshBoot } from '../app.js';

const TABS = [
  ['ozet', 'Özet'],
  ['secki', 'Seçki'],
  ['kadraj', 'Kadraj ve renk'],
  ['kurgu', 'Kurgu'],
  ['teslim', 'Teslim'],
];

export function ProjectView({ id, tab, route }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const load = async () => {
    try {
      const d = await get(`/api/projects/${id}`);
      setData(d);
      setErr(null);
    } catch (e) {
      setErr(e.message);
    }
  };
  useEffect(() => {
    load();
  }, [id]);
  if (err) return html`<div class="page"><div class="empty">${err} <a href="#/projeler">Projeler</a></div></div>`;
  if (!data) return html`<div class="page"><p class="muted">Proje açılıyor…</p></div>`;
  const p = data.project;
  // yerel güncelleme (tüm projeyi yeniden çekmeden)
  const updateAssets = (list) => {
    const map = new Map(list.map((a) => [a.id, a]));
    setData((d) => ({ ...d, assets: d.assets.map((a) => map.get(a.id) || a) }));
  };
  const setProject = (pp) => setData((d) => ({ ...d, project: { ...d.project, ...pp } }));
  const ctx = { data, p, reload: load, updateAssets, setProject, route };
  const photos = data.assets.filter((a) => a.kind !== 'video' && !a.hiddenInPair && !a.dupOf);
  const picked = photos.filter((a) => a.pick === 'picked').length;
  const needCrop = photos.filter((a) => (a.pick === 'picked' || a.storyPick || a.coverPick) && Object.values(a.crops).some((c) => !c.ready)).length;
  const missing = data.assets.filter((a) => a.status === 'missing').length;
  const steps = [
    ['ozet', 'İçe al', data.assets.length ? `${data.assets.length} medya` : 'bekliyor'],
    ['secki', 'Seç', `${picked}${p.targets.feed ? '/' + p.targets.feed : ''}`],
    ['kadraj', 'Kadraj ve renk', needCrop ? `${needCrop} bekliyor` : ''],
    ['teslim', 'Paketle', data.deliveries[0] ? `v${data.deliveries[0].version}` : ''],
  ];
  return html`<div>
    <div class="phead">
      <div class="row between wrap gap">
        <div class="row gap">
          <h1 style="margin:0">${p.name}</h1>
          ${p.isDemo && html`<span class="badge demo">DEMO — sentetik veri</span>`}
          <span class="badge">${p.type}</span>
          ${missing > 0 && html`<a class="badge bad" href=${`#/proje/${p.id}/ozet?kaynak=1`}>${missing} kaynak bulunamadı</a>`}
        </div>
        <div class="row gap small muted">
          ${p.eventDate && html`<span>Etkinlik ${fmtDate(p.eventDate)}</span>`}
          ${p.dueDate && html`<span>· Teslim ${fmtDate(p.dueDate)}</span>`}
          <span>· Renk: ${p.colorMode === 'adobe' ? 'Adobe XMP' : p.colorMode === 'demo' ? 'Demo yaklaşık' : 'Renk uygulanmadı'}</span>
        </div>
      </div>
      <div class="steps" aria-label="İş adımları">
        ${steps.map(
          ([k, label, pend], i) => html`${i > 0 && html`<span class="arrow">→</span>`}<a class=${cls('step', tab === k && 'on')} href=${`#/proje/${p.id}/${k}`} style="color:inherit;text-decoration:none"><span class="n">${i + 1}</span>${label}${pend && html`<span class=${cls('pend', !/bekliyor/.test(pend) && 'muted')}>${pend}</span>`}</a>`,
        )}
      </div>
      <nav class="tabs" aria-label="Proje bölümleri">${TABS.map(([k, l]) => html`<a class=${cls('tab', tab === k && 'on')} href=${`#/proje/${p.id}/${k}`}>${l}</a>`)}</nav>
    </div>
    ${tab === 'ozet' && html`<${SummaryTab} ...${ctx} />`}
    ${tab === 'secki' && html`<${CullView} ...${ctx} />`}
    ${tab === 'kadraj' && html`<${CropView} ...${ctx} />`}
    ${tab === 'kurgu' && html`<${EditView} ...${ctx} />`}
    ${tab === 'teslim' && html`<${DeliverView} ...${ctx} />`}
  </div>`;
}

// ---------------------------------------------------------------------------
function SummaryTab({ data, p, reload, setProject, route }) {
  const [brief, setBrief] = useState(p.brief || '');
  const [notes, setNotes] = useState(p.notes || '');
  const [lastImport, setLastImport] = useState(null);
  const saveTimer = useRef();
  const savePatch = (body) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        setProject(await patch(`/api/projects/${p.id}`, body));
      } catch (e) {
        errorToast(e);
      }
    }, 500);
  };
  const runImport = async (paths) => {
    try {
      const job = await post(`/api/projects/${p.id}/import`, { paths });
      const done = await watchJob(job);
      setLastImport(done.result);
      reload();
    } catch (e) {
      if (e.job?.result) setLastImport(e.job.result);
      reload();
    }
  };
  const importFolder = async () => {
    const r = await pickFolder({ title: 'Maç / çekim klasörünü seç', note: 'Dosyalar silinmez, taşınmaz, yeniden adlandırılmaz. Proje kaynak konumuna referans tutar.', start: p.sourcePaths?.[0] || '' });
    if (r) runImport([r.path]);
  };
  const [dragOn, setDragOn] = useState(false);
  const uploadFiles = async (files) => {
    if (!files.length) return;
    const batch = 'y' + Date.now();
    let dir = null;
    let i = 0;
    const t = toast(`Yükleniyor 0/${files.length}…`, 'info', 0);
    try {
      for (const f of files) {
        const res = await fetch(`/api/projects/${p.id}/upload?name=${encodeURIComponent(f.name)}&batch=${batch}&lastModified=${f.lastModified}`, { method: 'POST', body: f });
        if (!res.ok) throw new Error((await res.json()).error);
        dir = (await res.json()).dir;
        i++;
        store.toasts = store.toasts.map((x) => (x.id === t ? { ...x, text: `Yükleniyor ${i}/${files.length}…` } : x));
      }
    } catch (e) {
      errorToast(e);
    } finally {
      store.toasts = store.toasts.filter((x) => x.id !== t);
    }
    if (dir) runImport([dir]);
  };
  const missing = data.assets.filter((a) => a.status === 'missing');
  const relink = async (oldRoot) => {
    const r = await pickFolder({ title: 'Kaynak klasörü yeniden bağla', note: `Eski konum: ${oldRoot}. Kadrajlar, seçim ve notlar korunur; eşleme göreli yol + boyut + SHA-256 ile yapılır.` });
    if (!r) return;
    try {
      const res = await post(`/api/projects/${p.id}/relink`, { oldRoot, newRoot: r.path });
      toast(`${res.relinked} kaynak bağlandı${res.mismatched ? `, ${res.mismatched} içerik uyuşmadı` : ''}${res.notFound ? `, ${res.notFound} bulunamadı` : ''}`, res.relinked ? 'ok' : 'error');
      reload();
    } catch (e) {
      errorToast(e);
    }
  };
  const archiveAll = async () => {
    const ids = data.assets.filter((a) => !a.archiveObjectId && !a.derivedFrom).map((a) => a.id);
    if (!ids.length) return toast('Bu projedeki tüm orijinaller zaten arşivde', 'ok');
    try {
      const pf = await post('/api/archive/preflight', { assetIds: ids });
      const ok = await confirmDialog({
        title: 'Orijinalleri arşive kopyala',
        body: html`<p>${ids.length} dosya · gereken alan ~${fmtBytes(pf.needBytes)} · tekrar olarak düşebilecek ${fmtBytes(pf.maybeDuplicateBytes)} · arşiv diskinde boş ${fmtBytes(pf.freeBytes)}</p>${pf.enough === false && html`<p class="err">Arşiv diskinde yeterli alan yok.</p>`}<p class="muted small">Kopya önce geçici alana yazılır, boyut ve SHA-256 kaynakla doğrulanır, sonra tamamlanmış konuma alınır. Kaynak dosyalar değiştirilmez.</p>`,
        ok: 'Kopyala',
      });
      if (!ok) return;
      const job = await post('/api/archive/add', { assetIds: ids, projectId: p.id, mode: 'copy', event: p.name });
      const done = await watchJob(job);
      toast(`Arşiv: ${done.result.copied} kopyalandı, ${done.result.deduped} zaten vardı${done.result.failed ? `, ${done.result.failed} hata` : ''}`, done.result.failed ? 'error' : 'ok');
      reload();
    } catch (e) {
      if (!e.job) errorToast(e);
    }
  };
  const counts = lastImport?.counts;
  const archived = data.assets.filter((a) => a.archiveObjectId).length;
  const T = p.targets;
  return html`<div class="page">
    <div class="grid g3">
      <section class="card" style="grid-column: span 2">
        <h2>İçe al</h2>
        <div class=${cls('drop', dragOn && 'on')} onDragOver=${(e) => (e.preventDefault(), setDragOn(true))} onDragLeave=${() => setDragOn(false)} onDrop=${(e) => (e.preventDefault(), setDragOn(false), uploadFiles([...e.dataTransfer.files]))}>
          <p><b>Klasör seçin</b> (SD kart, harici disk veya bilgisayar) ya da dosyaları buraya bırakın.</p>
          <div class="row gap wrap" style="justify-content:center">
            <button class="btn primary" onClick=${importFolder}>Klasör seç ve içe al</button>
            <label class="btn">Dosya seç (çoklu)<input type="file" multiple class="sr" accept=".jpg,.jpeg,.png,.tif,.tiff,.arw,.cr2,.cr3,.nef,.raf,.dng,.mp4,.mov,.xmp" onChange=${(e) => uploadFiles([...e.target.files])} /></label>
          </div>
          <p class="muted small" style="margin-top:8px">Klasör içe alma kaynakları yerinde bırakır (referans). Bırakılan/seçilen dosyalar kütüphanedeki “yuklenen” klasörüne kopyalanır. Aynı dosyalar ikinci kez işlenmez.</p>
        </div>
        ${counts && html`<div class="alert ${lastImport.errors?.length ? '' : 'ok'}" style="margin-top:10px">
          <span class="ic">${lastImport.errors?.length ? '!' : '✓'}</span>
          <div><b>${counts.found}</b> dosya bulundu · <b>${counts.valid}</b> geçerli · ${counts.duplicate} birebir kopya · ${counts.already} zaten içeride · ${counts.unsupported} desteklenmeyen · ${counts.error} hatalı${counts.raw ? ` · ${counts.raw} RAW` : ''}${counts.video ? ` · ${counts.video} video` : ''}${lastImport.cancelled ? ' · İPTAL EDİLDİ (alınanlar korunur)' : ''}
          ${lastImport.errors?.length > 0 && html`<ul class="small">${lastImport.errors.slice(0, 8).map((e) => html`<li>${e.name}: ${e.error}</li>`)}</ul>`}</div>
        </div>`}
        ${data.assets.length > 0 && html`<div class="row gap wrap" style="margin-top:10px">
          <a class="btn primary" href=${`#/proje/${p.id}/secki`}>Seçkiye geç →</a>
          <span class="muted small">${data.assets.length} medya · ${data.assets.filter((a) => a.kind === 'raw').length} RAW · ${data.assets.filter((a) => a.kind === 'video').length} video · ${data.assets.filter((a) => a.dupOf).length} birebir kopya</span>
        </div>`}
        <h4 style="margin-top:14px">Kaynak konumları</h4>
        ${p.sourcePaths.length ? p.sourcePaths.map((sp) => {
          const miss = missing.filter((a) => a.sourcePath?.startsWith?.(sp)).length;
          return html`<div class="li"><span class="mono grow">${sp}</span>${miss ? html`<span class="badge bad">${miss} kaynak bulunamadı</span><button class="btn small" onClick=${() => relink(sp)}>Klasörü yeniden bağla</button>` : html`<span class="badge ok">erişilebilir</span>`}</div>`;
        }) : html`<p class="muted small">Henüz kaynak yok.</p>`}
        ${missing.length > 0 && html`<div class="alert" style="margin-top:8px"><span class="ic">!</span><div>${missing.length} dosya <b>Kaynak bulunamadı</b>. Disk çıkarılmış olabilir. Küçük önizlemeler ve kararlar korunur; diski takınca <button class="btn small" onClick=${async () => (await post(`/api/projects/${p.id}/check-sources`), reload())}>Yeniden kontrol et</button></div></div>`}
      </section>
      <section class="card">
        <h2>Teslim hedefi</h2>
        <div class="grid g2">
          ${[['feed', 'Feed 4:5'], ['story', 'Story 9:16'], ['cover', 'Reels kapağı'], ['carousel', 'Carousel slaytı']].map(([k, l]) => html`<label class="field"><span>${l}</span><input type="number" min="0" value=${T[k]} onChange=${(e) => savePatch({ targets: { ...T, [k]: Number(e.target.value) || 0 } })} /></label>`)}
        </div>
        <p class="muted small">Hazır adetleri gerçek dosya kayıtlarından hesaplanır. Taslak video notu bitmiş MP4 sayılmaz.</p>
        <hr />
        <h4>Arşiv</h4>
        <p class="small">${archived}/${data.assets.length} orijinal arşivde ${data.archiveLinks ? `· ${data.archiveLinks} bağ` : ''}</p>
        <button class="btn small" onClick=${archiveAll}>Orijinalleri arşive kopyala</button>
      </section>
    </div>

    <div class="grid g2" style="margin-top:12px">
      <section class="card">
        <h2>Brief ve notlar</h2>
        <label class="field"><span>Brief (yapıştırabilirsiniz)</span><textarea rows="4" value=${brief} placeholder="ör. Kapağa yakın plan, formanın logosu açık görünsün, 4:5 carousel 8 kare" onInput=${(e) => (setBrief(e.target.value), savePatch({ brief: e.target.value }))}></textarea></label>
        <label class="field"><span>Çalışma notları</span><textarea rows="3" value=${notes} onInput=${(e) => (setNotes(e.target.value), savePatch({ notes: e.target.value }))}></textarea></label>
        <div class="grid g3">
          <label class="field"><span>Ad</span><input value=${p.name} onChange=${(e) => savePatch({ name: e.target.value })} /></label>
          <label class="field"><span>Etkinlik tarihi</span><input type="date" value=${p.eventDate || ''} onChange=${(e) => savePatch({ eventDate: e.target.value || null })} /></label>
          <label class="field"><span>Teslim tarihi</span><input type="date" value=${p.dueDate || ''} onChange=${(e) => savePatch({ dueDate: e.target.value || null })} /></label>
          <label class="field"><span>Ekip / marka</span><input value=${p.brand || ''} onChange=${(e) => savePatch({ brand: e.target.value })} /></label>
          <label class="field"><span>Proje durumu</span><select value=${p.status} onChange=${(e) => savePatch({ status: e.target.value })}><option value="active">Devam ediyor</option><option value="delivered">Teslim edildi</option><option value="archived">Arşivlendi</option></select></label>
        </div>
      </section>
      <section class="card">
        <${ProjectTasks} p=${p} tasks=${data.tasks} reload=${reload} />
        <hr />
        <${ShotList} p=${p} items=${data.shotlist} reload=${reload} assets=${data.assets} />
      </section>
    </div>

    <section class="card" style="margin-top:12px">
      <h2>Tekrar kullanım</h2>
      <div class="row gap wrap">
        <button class="btn" onClick=${async () => {
          const name = await promptDialog({ title: 'Aynı ayarlarla yeni teslim', label: 'Yeni proje adı', value: p.name.replace(/^DEMO · /, '') + ' (yeni)' });
          if (!name) return;
          const np = await post(`/api/projects/${p.id}/from-template`, { name });
          toast('Ayarlar kopyalandı; medya, onay ve notlar taşınmadı', 'ok');
          go(`#/proje/${np.id}/ozet`);
        }}>Aynı ayarlarla yeni teslim</button>
        <button class="btn" onClick=${async () => {
          const name = await promptDialog({ title: 'Şablon olarak kaydet', label: 'Şablon adı', value: `${p.type} (benim)` });
          if (!name) return;
          await post(`/api/projects/${p.id}/template`, { name });
          await refreshBoot();
          toast('Şablon kaydedildi', 'ok');
        }}>Şablon olarak kaydet</button>
        <button class="btn" onClick=${() => download(`/api/projects/${p.id}/settings.json`)}>Ayarları JSON olarak dışa aktar</button>
        <button class="btn" onClick=${() => download(`/api/projects/${p.id}/archive.zip`)}>Proje arşivini dışa aktar (iç kullanım)</button>
        <span class="grow"></span>
        <button class="btn ghost" onClick=${async () => {
          if (!(await confirmDialog({ title: 'Projeyi katalogdan kaldır', body: 'Kaynak dosyalar, arşiv orijinalleri ve teslim ZIP’leri silinmez. Yalnız bu projenin seçim ve kadraj kayıtları katalogdan çıkar.', ok: 'Kaldır', danger: true }))) return;
          await del(`/api/projects/${p.id}`);
          go('#/projeler');
        }}>Projeyi kaldır</button>
      </div>
    </section>
  </div>`;
}

function ProjectTasks({ p, tasks, reload }) {
  const [t, setT] = useState('');
  return html`<div>
    <div class="row between"><h2>Görevler</h2><a class="small" href=${`#/isler`}>İş Listesi →</a></div>
    <form class="quickadd" onSubmit=${async (e) => { e.preventDefault(); if (!t.trim()) return; await post('/api/tasks', { title: t, projectId: p.id }); setT(''); reload(); }}>
      <input placeholder="Bu projeye görev ekle" value=${t} onInput=${(e) => setT(e.target.value)} />
    </form>
    <div class="list">${tasks.map((x) => html`<div class="li"><input type="checkbox" checked=${x.status === 'done'} onChange=${async () => (await patch(`/api/tasks/${x.id}`, { status: x.status === 'done' ? 'todo' : 'done' }), reload())} aria-label=${x.title} /><a class="grow" href=${`#/isler?gorev=${x.id}`} style=${x.status === 'done' ? 'text-decoration:line-through;color:var(--dim)' : 'color:var(--text)'}>${x.title}</a>${x.dueDate && html`<span class="badge">${fmtDate(x.dueDate)}</span>`}</div>`)}</div>
  </div>`;
}

function ShotList({ p, items, reload }) {
  const [t, setT] = useState('');
  const [kind, setKind] = useState('foto');
  return html`<div>
    <h2>Saha planı</h2>
    <p class="muted small">Çekilecekler listesi — telefonda da açılır. Basit sürüm: sıra, öncelik, tür, konum ve çekildi durumu.</p>
    <form class="row gap" onSubmit=${async (e) => { e.preventDefault(); if (!t.trim()) return; await post(`/api/projects/${p.id}/shotlist`, { title: t, kind }); setT(''); reload(); }}>
      <input class="grow" placeholder="ör. Tünel çıkışı, kaptan yakın plan" value=${t} onInput=${(e) => setT(e.target.value)} />
      <select value=${kind} onChange=${(e) => setKind(e.target.value)}><option value="foto">Foto</option><option value="video">Video</option></select>
      <button class="btn">Ekle</button>
    </form>
    <div class="list">${items.map((s, i) => html`<div class="li">
      <span class="muted">${i + 1}.</span>
      <input type="checkbox" checked=${s.done} onChange=${async () => (await patch(`/api/shotlist/${s.id}`, { done: !s.done }), reload())} aria-label="Çekildi" />
      <span class="grow" style=${s.done ? 'text-decoration:line-through;color:var(--dim)' : ''}>${s.title}</span>
      <span class="badge">${s.kind === 'video' ? 'Video' : 'Foto'}</span>
      <select value=${s.priority} onChange=${async (e) => (await patch(`/api/shotlist/${s.id}`, { priority: e.target.value }), reload())} aria-label="Öncelik"><option value="high">Yüksek</option><option value="normal">Normal</option><option value="low">Düşük</option></select>
      <input placeholder="Konum" value=${s.location} style="width:110px" onChange=${async (e) => (await patch(`/api/shotlist/${s.id}`, { location: e.target.value }), reload())} />
      <button class="btn ghost small" onClick=${async () => (await del(`/api/shotlist/${s.id}`), reload())} aria-label="Sil">✕</button>
    </div>`)}</div>
  </div>`;
}
