import { html, useState, useEffect, get, post, patch, del, go, toast, errorToast, fmtDate, cls, store, openDialog, closeDialog, confirmDialog, promptDialog } from '../lib.js';
import { refreshBoot } from '../app.js';

export function ProjectCard({ p }) {
  const c = p.counts;
  const ready = p.check ? Object.values(p.check.per).reduce((n, x) => n + x.ready, 0) : c.outputs;
  return html`<div class="card pcard" role="link" tabindex="0" onClick=${() => go(`#/proje/${p.id}/ozet`)} onKeyDown=${(e) => e.key === 'Enter' && go(`#/proje/${p.id}/ozet`)}>
    <div class="row between"><b>${p.name}</b>${p.isDemo && html`<span class="badge demo">DEMO</span>`}</div>
    <div class="muted small">${p.type}${p.eventDate ? ' · ' + fmtDate(p.eventDate) : ''}${p.dueDate ? ' · teslim ' + fmtDate(p.dueDate) : ''}</div>
    <div class="nums">
      <span><b>${c.picked}</b> seçili${p.targets?.feed ? ` / ${p.targets.feed}` : ''}</span>
      <span class=${c.cropIssues ? 'prio-high' : ''}><b>${c.cropIssues}</b> sorunlu kadraj</span>
      <span><b>${ready}</b> hazır çıktı</span>
      ${c.missing ? html`<span class="prio-high">${c.missing} kaynak yok</span>` : ''}
    </div>
    ${p.check && html`<div class="small muted">${p.check.summaryText}</div>`}
  </div>`;
}

export async function newProjectDialog(init = {}) {
  const templates = store.boot?.templates || [];
  const st = { name: '', templateId: init.templateId || templates[0]?.id || '', eventDate: '', dueDate: '', brand: '' };
  const res = await openDialog(
    () => html`<form class="dialog-body" onSubmit=${(e) => (e.preventDefault(), closeDialog(st))}>
      <h2>Yeni teslim</h2>
      <label class="field"><span>Etkinlik / proje adı</span><input required autofocus placeholder="ör. Fenerbahçe – Anadolu Efes, 4 Aralık" onInput=${(e) => (st.name = e.target.value)} /></label>
      <label class="field"><span>Şablon</span>
        <select onChange=${(e) => (st.templateId = e.target.value)}>
          ${templates.map((t) => html`<option value=${t.id} selected=${t.id === st.templateId}>${t.name}${t.builtIn ? '' : ' (kendi şablonum)'}</option>`)}
          <option value="">Şablonsuz</option>
        </select>
      </label>
      <div class="grid g3">
        <label class="field"><span>Etkinlik tarihi</span><input type="date" onInput=${(e) => (st.eventDate = e.target.value)} /></label>
        <label class="field"><span>Teslim tarihi</span><input type="date" onInput=${(e) => (st.dueDate = e.target.value)} /></label>
        <label class="field"><span>Ekip / marka (isteğe bağlı)</span><input onInput=${(e) => (st.brand = e.target.value)} /></label>
      </div>
      <p class="muted small">Şablon yalnız ayarları getirir (adlandırma, çıktı ölçüleri, varsayılan preset, hedef adetler, görev listesi). Önceki projenin medyası ve onayları taşınmaz.</p>
      <div class="row end gap"><button type="button" class="btn ghost" onClick=${() => closeDialog(null)}>Vazgeç</button><button class="btn primary">Oluştur ve içe almaya geç</button></div>
    </form>`,
  );
  if (!res) return;
  try {
    const p = await post('/api/projects', { name: res.name, templateId: res.templateId || null, eventDate: res.eventDate || null, dueDate: res.dueDate || null, brand: res.brand });
    go(`#/proje/${p.id}/ozet?ice=1`);
  } catch (e) {
    errorToast(e);
  }
}

export function ProjectsView() {
  const [list, setList] = useState(null);
  const [tplEdit, setTplEdit] = useState(null);
  const load = async () => {
    try {
      setList(await get('/api/projects'));
      await refreshBoot();
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const templates = store.boot?.templates || [];
  return html`<div class="page">
    <div class="row between"><h1>Projeler</h1><button class="btn primary" onClick=${() => newProjectDialog()}>+ Yeni teslim</button></div>
    ${!list ? html`<p class="muted">Yükleniyor…</p>` : list.length ? html`<div class="grid g3">${list.map((p) => html`<${ProjectCard} p=${p} />`)}</div>` : html`<div class="empty">Proje yok.</div>`}
    <h2 style="margin-top:26px">Teslim şablonları</h2>
    <p class="muted">Hazır şablonlar: Maç Günü, Alçak Tekme Röportaj, Konser. Sabit logo, metin veya kişi içermez. Kopyalayıp kendi şablonunuzu yapın.</p>
    <div class="grid g3">
      ${templates.map(
        (t) => html`<div class="card">
          <div class="row between"><b>${t.name}</b>${t.builtIn ? html`<span class="badge">hazır</span>` : html`<span class="badge accent">kendi şablonum</span>`}</div>
          <div class="muted small">Adlandırma: ${t.naming?.eventCode} · ${{ original: 'Orijinal ad', event_seq: 'Etkinlik + sıra', date_event_seq: 'Tarih + etkinlik + sıra', custom: 'Özel' }[t.naming?.pattern]} · JPEG ${t.jpegQuality}</div>
          <div class="muted small">Hedef: ${t.targets?.feed} feed · ${t.targets?.story} Story · ${t.targets?.cover} kapak${t.targets?.carousel ? ` · ${t.targets.carousel} carousel` : ''}</div>
          <div class="muted small">${t.tasks?.length || 0} hazır görev</div>
          <div class="row gap" style="margin-top:8px">
            <button class="btn small" onClick=${() => newProjectDialog({ templateId: t.id })}>Bu şablonla başla</button>
            <button class="btn small" onClick=${async () => {
              const name = await promptDialog({ title: 'Şablonu çoğalt', label: 'Yeni şablon adı', value: `${t.name} (benim)` });
              if (name) {
                await post('/api/templates', { fromTemplateId: t.id, name });
                load();
              }
            }}>Çoğalt</button>
            ${!t.builtIn && html`<button class="btn small" onClick=${() => setTplEdit(t)}>Düzenle</button>`}
            ${!t.builtIn && html`<button class="btn ghost small" onClick=${async () => (await confirmDialog({ title: 'Şablonu sil', body: t.name, ok: 'Sil', danger: true })) && (await del(`/api/templates/${t.id}`), load())}>Sil</button>`}
          </div>
        </div>`,
      )}
    </div>
    ${tplEdit && html`<${TemplateEditor} t=${tplEdit} onClose=${() => (setTplEdit(null), load())} />`}
  </div>`;
}

function TemplateEditor({ t, onClose }) {
  const [v, setV] = useState(structuredClone(t));
  const set = (k, val) => setV({ ...v, [k]: val });
  const setN = (k, val) => setV({ ...v, naming: { ...v.naming, [k]: val } });
  const setT = (k, val) => setV({ ...v, targets: { ...v.targets, [k]: Number(val) || 0 } });
  const save = async () => {
    try {
      await patch(`/api/templates/${t.id}`, v);
      toast('Şablon kaydedildi', 'ok');
      onClose();
    } catch (e) {
      errorToast(e);
    }
  };
  return html`<div class="card" style="margin-top:14px">
    <h2>Şablonu düzenle</h2>
    <div class="grid g3">
      <label class="field"><span>Ad</span><input value=${v.name} onInput=${(e) => set('name', e.target.value)} /></label>
      <label class="field"><span>Tür</span><input value=${v.type} onInput=${(e) => set('type', e.target.value)} /></label>
      <label class="field"><span>Kaynak klasör (isteğe bağlı)</span><input class="mono" value=${v.sourcePath} onInput=${(e) => set('sourcePath', e.target.value)} /></label>
      <label class="field"><span>Etkinlik kodu</span><input value=${v.naming.eventCode} onInput=${(e) => setN('eventCode', e.target.value)} /></label>
      <label class="field"><span>Adlandırma</span><select value=${v.naming.pattern} onChange=${(e) => setN('pattern', e.target.value)}><option value="original">Orijinal adı koru</option><option value="event_seq">Etkinlik + sıra</option><option value="date_event_seq">Tarih + etkinlik + sıra</option><option value="custom">Özel şablon</option></select></label>
      <label class="field"><span>Özel şablon ({ETKINLIK} {TARIH} {SIRA} {FORMAT} {ORIJINAL})</span><input value=${v.naming.customTemplate} onInput=${(e) => setN('customTemplate', e.target.value)} /></label>
      <label class="field"><span>JPEG kalitesi</span><input type="number" min="60" max="100" value=${v.jpegQuality} onInput=${(e) => set('jpegQuality', Number(e.target.value))} /></label>
      <label class="field"><span>Feed hedefi</span><input type="number" min="0" value=${v.targets.feed} onInput=${(e) => setT('feed', e.target.value)} /></label>
      <label class="field"><span>Story hedefi</span><input type="number" min="0" value=${v.targets.story} onInput=${(e) => setT('story', e.target.value)} /></label>
      <label class="field"><span>Kapak hedefi</span><input type="number" min="0" value=${v.targets.cover} onInput=${(e) => setT('cover', e.target.value)} /></label>
      <label class="field"><span>Carousel hedefi</span><input type="number" min="0" value=${v.targets.carousel} onInput=${(e) => setT('carousel', e.target.value)} /></label>
      <label class="field"><span>Varsayılan preset</span><select value=${v.defaultPresetId || ''} onChange=${(e) => set('defaultPresetId', e.target.value || null)}><option value="">Yok</option>${(store.boot?.presets || []).map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></label>
    </div>
    <label class="field"><span>Hazır görevler (her satır bir görev)</span><textarea value=${(v.tasks || []).join('\n')} onInput=${(e) => set('tasks', e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))}></textarea></label>
    <label class="field"><span>Video işaret kategorileri (virgülle)</span><input value=${(v.videoCategories || []).join(', ')} onInput=${(e) => set('videoCategories', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></label>
    <div class="row end gap"><button class="btn ghost" onClick=${onClose}>Vazgeç</button><button class="btn primary" onClick=${save}>Kaydet</button></div>
  </div>`;
}
