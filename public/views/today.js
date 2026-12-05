import { html, useState, useEffect, get, post, patch, go, toast, errorToast, watchJob, fmtDate, fmtDateTime, fmtBytes, relDay, cls, store, copyText, todayYmd } from '../lib.js';
import { newProjectDialog, ProjectCard } from './projects.js';
import { firstSetupDialog } from './settings.js';

export function TodayView() {
  const [d, setD] = useState(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      setD(await get('/api/today'));
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const addTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await post('/api/tasks', { title, top: true, dueDate: todayYmd() });
      setTitle('');
      toast('Görev bugüne eklendi', 'ok');
      load();
    } catch (err) {
      errorToast(err);
    }
  };
  const openDemo = async () => {
    setBusy(true);
    try {
      const job = await post('/api/demo', { which: 'hepsi' });
      toast('Örnek projeler hazırlanıyor (6000×4000 sentetik kareler, ~1 dk)…');
      const done = await watchJob(job);
      const pid = done.result.projects[0];
      go(`#/proje/${pid}/secki?tur=1`);
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  if (!d) return html`<div class="page"><p class="muted">Yükleniyor…</p></div>`;
  const firstRun = !d.projects.length && !store.boot?.settings?.onboardingDone;
  return html`<div class="page">
    <div class="row between wrap" style="margin-bottom:6px">
      <h1>Bugün <span class="muted" style="font-weight:400;font-size:15px">${fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></h1>
      ${d.hasDemo && html`<button class="btn ghost small" onClick=${async () => (await post('/api/demo/hide', { hidden: !d.demoHidden }), load())}>${d.demoHidden ? 'Örnek projeleri göster' : 'Örnek projeleri gizle'}</button>`}
    </div>
    <div class="hero-actions">
      <button class="btn primary big" onClick=${() => newProjectDialog()}>+ Yeni teslim</button>
      <form class="quickadd" style="flex:1;min-width:260px" onSubmit=${addTask}>
        <input placeholder="Görev ekle — yaz ve Enter (ör. “Maçtan 20 kare seç”)" value=${title} onInput=${(e) => setTitle(e.target.value)} aria-label="Görev ekle" />
      </form>
      ${d.recentProject && html`<a class="btn big" href=${`#/proje/${d.recentProject.id}/secki`}>↩ Son projeye dön: <b>${d.recentProject.name}</b></a>`}
    </div>

    ${firstRun &&
    html`<div class="card" style="border-color:#7a5d1d;margin-bottom:16px">
      <h2>Kısa kullanım provası</h2>
      <p class="muted">Örnek proje kendi sentetik 6000×4000 karelerini üretir (gerçek medyanız kullanılmaz, her şey <span class="badge demo">DEMO</span> etiketlidir). Görev ekleyin, iki seri kareyi karşılaştırın, 4:5 kadrajı değiştirin, 9:16 kapağı işaretleyin, örnek ZIP’i dışa aktarın, önceki paketi açın ve arşiv orijinalini geri çıkarın.</p>
      <div class="row gap wrap">
        <button class="btn primary" disabled=${busy} onClick=${openDemo}>${busy ? 'Hazırlanıyor…' : 'Örnek projeyi aç'}</button>
        <button class="btn" onClick=${() => firstSetupDialog().then(load)}>Gerçek projeye başla — arşiv klasörü, çıktı dizini, XMP kütüphanesi</button>
        <button class="btn ghost" onClick=${async () => (await patch('/api/settings', { onboardingDone: true }), (store.boot.settings.onboardingDone = true), load())}>Şimdilik geç</button>
      </div>
    </div>`}

    <div class="grid g3">
      <section class="card" style="grid-column: span 2">
        <h2>Bugün ne yapacağım?</h2>
        ${d.top.length ? html`<div class="top3">${d.top.map((t) => html`<a href=${t.link}><span class="grow">${t.text}</span><span class=${cls('badge', t.kind === 'alert' ? 'warn' : 'info')}>${t.kind === 'alert' ? 'Sistem' : 'Görev'}</span></a>`)}</div>` : html`<p class="muted">Acil iş yok. Yeni bir teslim başlatabilirsiniz.</p>`}
        <div class="grid g2" style="margin-top:12px">
          <div>
            <h4>Bugün teslim · Geciken</h4>
            ${[...d.overdue, ...d.dueToday].length ? html`<div class="list">${[...d.overdue, ...d.dueToday].map((t) => html`<${TaskLine} t=${t} late=${t.dueDate < d.date} onChange=${load} />`)}</div>` : html`<p class="muted small">Bugün için görev yok.</p>`}
          </div>
          <div>
            <h4>Yaklaşan 7 gün</h4>
            ${d.upcoming.length ? html`<div class="list">${d.upcoming.slice(0, 8).map((t) => html`<${TaskLine} t=${t} onChange=${load} />`)}</div>` : html`<p class="muted small">Yaklaşan görev yok.</p>`}
          </div>
        </div>
      </section>
      <section class="card sys">
        <h2>Sistem uyarıları</h2>
        <p class="muted small">Uygulamanın gerçek dosya kayıtlarından türetilir; her sorun bir kez gösterilir.</p>
        ${d.alerts.length ? d.alerts.map((a) => html`<a class="sys-item" href=${a.link}><span class="ic">${a.level === 'warn' ? '!' : 'i'}</span><span class="grow">${a.text}</span>→</a>`) : html`<p class="muted small">✓ Bekleyen sistem uyarısı yok.</p>`}
        <hr />
        <h4>Arşiv durumu</h4>
        ${d.archive.configured
          ? html`<div class="row gap"><span class=${cls('statusdot', d.archive.connected ? 'ok' : 'bad')}></span><span>${d.archive.text}</span></div>
              <p class="muted small">${d.archive.complete} doğrulanmış orijinal · ${fmtBytes(d.archive.bytes)}${d.archive.free != null ? ` · boş ${fmtBytes(d.archive.free)}` : ''}</p>`
          : html`<p class="muted small">Arşiv klasörü seçilmedi. <a href="#/ayarlar">Seç</a></p>`}
      </section>
    </div>

    <div class="grid g3" style="margin-top:12px">
      <section class="card">
        <h4>Üzerinde çalışılan</h4>
        ${d.doing.length ? d.doing.map((t) => html`<${TaskLine} t=${t} onChange=${load} />`) : html`<p class="muted small">Yok</p>`}
        <h4 style="margin-top:10px">Bekleyen onay</h4>
        ${d.waiting.length ? d.waiting.map((t) => html`<${TaskLine} t=${t} onChange=${load} />`) : html`<p class="muted small">Yok</p>`}
      </section>
      <section class="card">
        <h4>Son teslim paketi</h4>
        ${d.lastDelivery
          ? html`<div class="col gap">
              <a href=${`#/proje/${d.lastDelivery.projectId}/teslim?paket=${d.lastDelivery.id}`}><b>${d.lastDelivery.zipName}</b></a>
              <span class="muted small">${d.lastDelivery.projectName} · v${d.lastDelivery.version} · ${fmtDateTime(d.lastDelivery.createdAt)}</span>
              <span class="small">${d.lastDelivery.message}</span>
              <div class="row gap"><a class="btn small" href=${`/api/deliveries/${d.lastDelivery.id}/download`}>ZIP’i indir</a><button class="btn small" onClick=${() => copyText(d.lastDelivery.message)}>Teslim mesajını kopyala</button></div>
            </div>`
          : html`<p class="muted small">Henüz teslim yok.</p>`}
      </section>
      <section class="card">
        <h4>Şablondan yeni teslim</h4>
        <p class="muted small">Kaynak yolu, adlandırma, çıktı formatı, varsayılan preset ve hedefler kopyalanır; önceki medya, kişi onayı ve notlar taşınmaz.</p>
        <div class="row gap wrap">${d.templates.map((t) => html`<button class="chip" onClick=${() => newProjectDialog({ templateId: t.id })}>${t.name}</button>`)}</div>
      </section>
    </div>

    <h2 style="margin-top:22px">Projeler</h2>
    ${d.projects.length ? html`<div class="grid g3">${d.projects.slice(0, 9).map((p) => html`<${ProjectCard} p=${p} />`)}</div>` : html`<div class="empty">Henüz proje yok. <b>+ Yeni teslim</b> ile başlayın ya da örnek projeyi açın.</div>`}
  </div>`;
}

export function TaskLine({ t, late, onChange }) {
  const toggle = async () => {
    try {
      const r = await patch(`/api/tasks/${t.id}`, { status: t.status === 'done' ? 'todo' : 'done' });
      if (r.generated) toast(`Sonraki tekrar oluşturuldu: ${relDay(r.generated.dueDate)}`, 'ok');
      onChange?.();
    } catch (e) {
      errorToast(e);
    }
  };
  return html`<div class="li">
    <input type="checkbox" checked=${t.status === 'done'} onChange=${toggle} aria-label=${'Tamamla: ' + t.title} />
    <a class="grow" href=${`#/isler?gorev=${t.id}`} style="color:var(--text)">${t.priority === 'high' && html`<span class="prio-high">! </span>`}${t.title}</a>
    ${t.dueDate && html`<span class=${cls('badge', late ? 'bad' : '')}>${relDay(t.dueDate)}${t.dueTime ? ' ' + t.dueTime : ''}</span>`}
  </div>`;
}
