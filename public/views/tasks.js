import { html, useState, useEffect, useMemo, get, post, patch, del, toast, errorToast, relDay, cls, store, matches, todayYmd, addDaysYmd, fmtDate, setQuery, confirmDialog, download } from '../lib.js';

const STATUS = { todo: 'Yapılacak', doing: 'Üzerinde çalışıyorum', waiting: 'Bekliyor', done: 'Tamamlandı' };
const PRIO = { high: 'Yüksek', normal: 'Normal', low: 'Düşük' };
const WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export function TasksView({ route }) {
  const [tasks, setTasks] = useState(null);
  const [projects, setProjects] = useState([]);
  const [title, setTitle] = useState('');
  const [f, setF] = useState({ status: 'acik', project: '', q: '', sort: 'manual', tag: '' });
  const [sel, setSel] = useState(new Set());
  const [view, setView] = useState('liste');
  const openId = route.query.gorev || null;
  const load = async () => {
    try {
      const [t, b] = await Promise.all([get('/api/tasks'), get('/api/bootstrap')]);
      setTasks(t);
      setProjects(b.projects);
    } catch (e) {
      errorToast(e);
    }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (route.query.yeni) document.getElementById('qa')?.focus();
  }, [route.query.yeni]);
  const add = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await post('/api/tasks', { title, top: true, projectId: f.project || null });
      setTitle('');
      load();
    } catch (err) {
      errorToast(err);
    }
  };
  const filtered = useMemo(() => {
    if (!tasks) return [];
    let list = tasks.filter((t) => {
      if (f.status === 'acik' && t.status === 'done') return false;
      if (f.status !== 'acik' && f.status !== 'hepsi' && t.status !== f.status) return false;
      if (f.project === '__yok' && t.projectId) return false;
      if (f.project && f.project !== '__yok' && t.projectId !== f.project) return false;
      if (f.tag && !(t.tags || []).includes(f.tag)) return false;
      if (f.q && !matches(`${t.title} ${t.note} ${(t.tags || []).join(' ')} ${t.checklist.map((c) => c.text).join(' ')}`, f.q)) return false;
      return true;
    });
    if (f.sort === 'date') list = [...list].sort((a, b) => (a.dueDate || '9999') < (b.dueDate || '9999') ? -1 : (a.dueDate || '9999') > (b.dueDate || '9999') ? 1 : 0);
    if (f.sort === 'priority') list = [...list].sort((a, b) => ['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority));
    return list;
  }, [tasks, f]);
  // açılan görev filtrede gizliyse yine de göster (aramayla bulunur)
  const opened = openId && tasks ? tasks.find((t) => t.id === openId) : null;
  const shown = opened && !filtered.includes(opened) ? [opened, ...filtered] : filtered;
  const tags = useMemo(() => [...new Set((tasks || []).flatMap((t) => t.tags || []))].sort(), [tasks]);
  const move = async (id, dir) => {
    const ids = tasks.map((t) => t.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setTasks(ids.map((x) => tasks.find((t) => t.id === x)));
    await post('/api/tasks/reorder', { ids });
  };
  const bulk = async (status) => {
    const ids = [...sel];
    if (!(await confirmDialog({ title: 'Toplu durum değişikliği', body: `${ids.length} görev “${STATUS[status]}” olacak.`, ok: 'Uygula' }))) return;
    const r = await post('/api/tasks/bulk', { ids, patch: { status } });
    toast(`${r.affected} görev güncellendi${r.generated.length ? `, ${r.generated.length} tekrar oluşturuldu` : ''}`, 'ok');
    setSel(new Set());
    load();
  };
  const [drag, setDrag] = useState(null);
  const onDrop = async (targetId) => {
    if (!drag || drag === targetId) return;
    const ids = tasks.map((t) => t.id).filter((x) => x !== drag);
    ids.splice(ids.indexOf(targetId), 0, drag);
    setTasks(ids.map((x) => tasks.find((t) => t.id === x)));
    setDrag(null);
    await post('/api/tasks/reorder', { ids });
  };
  return html`<div class="page">
    <div class="row between wrap"><h1>İş Listesi</h1>
      <div class="row gap"><button class=${cls('btn small', view === 'liste' && 'on')} onClick=${() => setView('liste')}>Liste</button><button class=${cls('btn small', view === 'hafta' && 'on')} onClick=${() => setView('hafta')}>Hafta</button><button class=${cls('btn small', view === 'ay' && 'on')} onClick=${() => setView('ay')}>Ay</button></div>
    </div>
    <form class="quickadd" onSubmit=${add} style="margin-bottom:12px">
      <input id="qa" placeholder="Görev yaz ve Enter — proje seçmeden de olur" value=${title} onInput=${(e) => setTitle(e.target.value)} aria-label="Yeni görev" />
      <button class="btn primary">Ekle</button>
    </form>
    ${view !== 'liste'
      ? html`<${Calendar} tasks=${tasks || []} mode=${view} />`
      : html`
    <div class="row gap wrap" style="margin-bottom:8px">
      <input type="search" placeholder="Görevlerde ara" value=${f.q} onInput=${(e) => setF({ ...f, q: e.target.value })} style="width:220px" />
      <select value=${f.status} onChange=${(e) => setF({ ...f, status: e.target.value })} aria-label="Durum filtresi"><option value="acik">Açık olanlar</option><option value="hepsi">Hepsi</option>${Object.entries(STATUS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select>
      <select value=${f.project} onChange=${(e) => setF({ ...f, project: e.target.value })} aria-label="Proje filtresi"><option value="">Tüm projeler</option><option value="__yok">Projesiz (kişisel)</option>${projects.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select>
      ${tags.length > 0 && html`<select value=${f.tag} onChange=${(e) => setF({ ...f, tag: e.target.value })} aria-label="Etiket"><option value="">Tüm etiketler</option>${tags.map((t) => html`<option>${t}</option>`)}</select>`}
      <select value=${f.sort} onChange=${(e) => setF({ ...f, sort: e.target.value })} aria-label="Sıralama"><option value="manual">Elle sıra</option><option value="date">Tarihe göre</option><option value="priority">Önceliğe göre</option></select>
      <span class="muted small">${filtered.length} görev</span>
      ${sel.size > 0 && html`<span class="row gap"><b>${sel.size} seçili:</b>${Object.entries(STATUS).map(([k, v]) => html`<button class="btn small" onClick=${() => bulk(k)}>${v}</button>`)}<button class="btn ghost small" onClick=${() => setSel(new Set())}>Seçimi temizle</button></span>`}
    </div>
    <div class="card" style="padding:4px">
      ${!tasks ? html`<p class="muted pad">Yükleniyor…</p>` : !shown.length ? html`<p class="muted pad">Bu filtrede görev yok. Arama kutusu tüm görevlerde arar.</p>` : shown.map(
        (t) => html`<${TaskRow} key=${t.id} t=${t} open=${openId === t.id} projects=${projects} selected=${sel.has(t.id)}
          onSelect=${(v) => { const s = new Set(sel); v ? s.add(t.id) : s.delete(t.id); setSel(s); }}
          onChanged=${load} onMove=${f.sort === 'manual' ? move : null}
          onDragStart=${() => setDrag(t.id)} onDrop=${() => onDrop(t.id)} />`,
      )}
    </div>`}
  </div>`;
}

function TaskRow({ t, open, projects, selected, onSelect, onChanged, onMove, onDragStart, onDrop }) {
  const toggleOpen = () => setQuery({ gorev: open ? '' : t.id });
  const upd = async (p) => {
    try {
      const r = await patch(`/api/tasks/${t.id}`, p);
      if (r.generated) toast(`Sonraki tekrar oluşturuldu: ${relDay(r.generated.dueDate)}`, 'ok');
      onChanged();
    } catch (e) {
      errorToast(e);
    }
  };
  const today = todayYmd();
  const proj = projects.find((p) => p.id === t.projectId);
  const doneCount = t.checklist.filter((c) => c.done).length;
  return html`<div class=${cls('task', t.status === 'done' && 'done', open && 'open')} draggable=${!!onMove} onDragStart=${onDragStart} onDragOver=${(e) => e.preventDefault()} onDrop=${onDrop}>
    <input type="checkbox" checked=${selected} onChange=${(e) => onSelect(e.target.checked)} aria-label="Toplu seçim" />
    <input type="checkbox" class="drag" checked=${t.status === 'done'} onChange=${() => upd({ status: t.status === 'done' ? 'todo' : 'done' })} aria-label=${'Tamamla: ' + t.title} title="Tamamla / geri al" />
    <div class="grow">
      <div class="title" onClick=${toggleOpen} role="button" tabindex="0" onKeyDown=${(e) => e.key === 'Enter' && toggleOpen()}>${t.priority === 'high' && html`<span class="prio-high">! </span>`}${t.title}</div>
      <div class="meta small muted">
        ${t.status !== 'todo' && t.status !== 'done' && html`<span class=${cls('badge', t.status === 'waiting' ? 'warn' : 'info')}>${STATUS[t.status]}${t.status === 'waiting' && t.waitingReason ? ': ' + t.waitingReason : ''}</span>`}
        ${t.dueDate && html`<span class=${cls('badge', t.dueDate < today && t.status !== 'done' && 'bad')}>${relDay(t.dueDate)}${t.dueTime ? ' ' + t.dueTime : ''}</span>`}
        ${proj && html`<a class="badge accent" href=${`#/proje/${proj.id}/ozet`}>${proj.name}</a>`}
        ${(t.tags || []).map((g) => html`<span class="badge">#${g}</span>`)}
        ${t.checklist.length > 0 && html`<span class="badge">☑ ${doneCount}/${t.checklist.length}</span>`}
        ${t.recurrence && html`<span class="badge" title="Tekrarlı">↻</span>`}
      </div>
    </div>
    <div class="row gap">
      ${onMove && html`<button class="btn ghost small iconbtn" onClick=${() => onMove(t.id, -1)} aria-label="Yukarı taşı">↑</button><button class="btn ghost small iconbtn" onClick=${() => onMove(t.id, 1)} aria-label="Aşağı taşı">↓</button>`}
      <select value=${t.status} onChange=${(e) => upd({ status: e.target.value })} aria-label="Durum" class="hide-sm">${Object.entries(STATUS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select>
    </div>
    ${open && html`<${TaskDetail} t=${t} projects=${projects} upd=${upd} onChanged=${onChanged} />`}
  </div>`;
}

function TaskDetail({ t, projects, upd, onChanged }) {
  const [item, setItem] = useState('');
  const rec = t.recurrence;
  const setRec = (r) => upd({ recurrence: r });
  return html`<div class="taskdetail">
    <div class="grid g3">
      <label class="field"><span>Başlık</span><input value=${t.title} onChange=${(e) => upd({ title: e.target.value })} /></label>
      <label class="field"><span>Son tarih</span><input type="date" value=${t.dueDate || ''} onChange=${(e) => upd({ dueDate: e.target.value || null })} /></label>
      <label class="field"><span>Saat</span><input type="time" value=${t.dueTime || ''} onChange=${(e) => upd({ dueTime: e.target.value || null })} /></label>
      <label class="field"><span>Öncelik</span><select value=${t.priority} onChange=${(e) => upd({ priority: e.target.value })}>${Object.entries(PRIO).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
      <label class="field"><span>Proje</span><select value=${t.projectId || ''} onChange=${(e) => upd({ projectId: e.target.value || null })}><option value="">Projesiz</option>${projects.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></label>
      <label class="field"><span>Etiketler (virgülle)</span><input value=${(t.tags || []).join(', ')} onChange=${(e) => upd({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></label>
    </div>
    ${t.status === 'waiting' && html`<label class="field"><span>Bekleme gerekçesi</span><input value=${t.waitingReason} placeholder="ör. Kulüpten onay bekleniyor" onChange=${(e) => upd({ waitingReason: e.target.value })} /></label>`}
    <label class="field"><span>Kısa not</span><textarea value=${t.note} onChange=${(e) => upd({ note: e.target.value })}></textarea></label>
    <div class="field"><span class="muted small">Kontrol listesi</span>
      ${t.checklist.map((c, i) => html`<label class=${cls('check', c.done && 'done')}><input type="checkbox" checked=${c.done} onChange=${() => upd({ checklist: t.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} /><span class="grow">${c.text}</span><button class="btn ghost small" onClick=${() => upd({ checklist: t.checklist.filter((_, j) => j !== i) })} aria-label="Kaldır">✕</button></label>`)}
      <form class="row gap" onSubmit=${(e) => { e.preventDefault(); if (!item.trim()) return; upd({ checklist: [...t.checklist, { id: 'c' + Date.now(), text: item.trim(), done: false }] }); setItem(''); }}>
        <input class="grow" placeholder="Kontrol ekle ve Enter (ör. “ZIP açılıyor mu?”)" value=${item} onInput=${(e) => setItem(e.target.value)} />
      </form>
    </div>
    <div class="grid g3">
      <label class="field"><span>Referans URL</span><input value=${t.url} onChange=${(e) => upd({ url: e.target.value })} /></label>
      <label class="field"><span>Tekrar</span>
        <select value=${rec?.type || ''} onChange=${(e) => setRec(e.target.value === '' ? null : e.target.value === 'weekly' ? { type: 'weekly', weekdays: [] } : e.target.value === 'monthday' ? { type: 'monthday', day: 1 } : { type: 'after', days: 7 })}>
          <option value="">Tekrar yok</option><option value="weekly">Haftalık</option><option value="monthday">Ayın belirli günü</option><option value="after">Tamamlandıktan sonra</option>
        </select>
      </label>
      <div class="field"><span>Tekrar ayrıntısı</span>
        ${rec?.type === 'weekly' && html`<div class="row gap wrap">${WEEKDAYS.map((d, i) => html`<button class=${cls('chip', rec.weekdays?.includes(i) && 'on')} onClick=${() => setRec({ ...rec, weekdays: rec.weekdays?.includes(i) ? rec.weekdays.filter((x) => x !== i) : [...(rec.weekdays || []), i] })}>${d}</button>`)}</div>`}
        ${rec?.type === 'monthday' && html`<input type="number" min="1" max="28" value=${rec.day} onChange=${(e) => setRec({ ...rec, day: Number(e.target.value) })} />`}
        ${rec?.type === 'after' && html`<div class="row gap"><input type="number" min="1" value=${rec.days} onChange=${(e) => setRec({ ...rec, days: Number(e.target.value) })} style="width:80px" /> gün sonra</div>`}
        ${!rec && html`<span class="muted small">—</span>`}
      </div>
    </div>
    ${t.links?.length > 0 && html`<div class="row gap wrap small">Bağlı: ${t.links.map((l) => html`<a class="badge accent" href=${l.href}>${l.label}</a>`)}</div>`}
    <div class="row gap" style="margin-top:6px">
      ${t.projectId && html`<a class="btn small" href=${`#/proje/${t.projectId}/ozet`}>Projeye dön →</a>`}
      ${t.dueDate && html`<button class="btn small" onClick=${() => download(`/api/tasks.ics?id=${t.id}`)}>.ics</button>`}
      <span class="grow"></span>
      <button class="btn ghost small" onClick=${async () => { await del(`/api/tasks/${t.id}`); setQuery({ gorev: '' }); onChanged(); }}>Görevi sil</button>
    </div>
  </div>`;
}

function Calendar({ tasks, mode }) {
  const [offset, setOffset] = useState(0);
  const [projects, setProjects] = useState([]);
  useEffect(() => {
    get('/api/projects').then(setProjects).catch(() => {});
  }, []);
  const today = todayYmd();
  const [y, m, d] = today.split('-').map(Number);
  let start;
  let days;
  if (mode === 'hafta') {
    const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // pazartesi başlangıç
    start = addDaysYmd(today, -wd + offset * 7);
    days = 7;
  } else {
    const first = new Date(Date.UTC(y, m - 1 + offset, 1));
    const wd = (first.getUTCDay() + 6) % 7;
    start = addDaysYmd(first.toISOString().slice(0, 10), -wd);
    days = 42;
  }
  const monthOf = new Date(Date.UTC(y, m - 1 + offset, 1)).getUTCMonth();
  const cells = Array.from({ length: days }, (_, i) => addDaysYmd(start, i));
  return html`<div>
    <div class="row gap" style="margin-bottom:8px">
      <button class="btn small" onClick=${() => setOffset(offset - 1)}>←</button>
      <button class="btn small" onClick=${() => setOffset(0)}>Bugün</button>
      <button class="btn small" onClick=${() => setOffset(offset + 1)}>→</button>
      <b>${mode === 'hafta' ? `${fmtDate(cells[0])} – ${fmtDate(cells[6])}` : fmtDate(addDaysYmd(start, 10), { month: 'long', year: 'numeric' })}</b>
      ${mode === 'hafta' && html`<button class="btn small" onClick=${() => download(`/api/tasks.ics?hafta=${cells[0]}`)}>Bu haftayı .ics olarak al</button>`}
      <span class="muted small">Bildirimler yalnız uygulama içinde görünür; kapalı uygulamada hatırlatma garantisi yoktur.</span>
    </div>
    <div class="cal">
      ${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((w) => html`<div class="muted small" style="padding:2px 5px">${w}</div>`)}
      ${cells.map((c) => {
        const ts = tasks.filter((t) => t.dueDate === c);
        const ps = projects.filter((p) => p.eventDate === c || p.dueDate === c);
        const out = mode === 'ay' && new Date(c + 'T12:00:00Z').getUTCMonth() !== monthOf;
        return html`<div class=${cls('day', c === today && 'today', out && 'out')}>
          <div class="muted">${Number(c.slice(8))}</div>
          ${ps.map((p) => html`<a class="ev proj" href=${`#/proje/${p.id}/ozet`}>${p.eventDate === c ? '📷 ' : '⏰ '}${p.name}</a>`)}
          ${ts.map((t) => html`<a class="ev" href=${`#/isler?gorev=${t.id}`} style=${t.status === 'done' ? 'text-decoration:line-through;opacity:.6' : ''}>${t.dueTime ? t.dueTime + ' ' : ''}${t.title}</a>`)}
        </div>`;
      })}
    </div>
  </div>`;
}
