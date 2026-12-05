import { html, render, useState, useEffect, useRef, useStore, useRoute, get, post, setStore, store, cls, go, closeDialog, openDialog, isTyping, toast, errorToast } from './lib.js';
import { TodayView } from './views/today.js';
import { TasksView } from './views/tasks.js';
import { ProjectsView, newProjectDialog } from './views/projects.js';
import { ProjectView } from './views/project.js';
import { ArchiveView } from './views/archive.js';
import { SettingsView } from './views/settings.js';
import { SearchView } from './views/search.js';

export const SHORTCUTS = [
  ['← / →', 'Önceki / sonraki kare'],
  ['1', 'Seç'],
  ['2', 'Eleme işareti'],
  ['0', 'Kararsız (sıfırla)'],
  ['F', 'Favori'],
  ['K', 'Kapak adayı'],
  ['S', 'Bu kareyi Story’de kullan / çıkar'],
  ['V', 'Bu kareyi Reels kapağı yap / çıkar'],
  ['C', 'Karşılaştır (iki kare, eşzamanlı yakınlaşma)'],
  ['G', 'Izgara / büyük görünüm'],
  ['Z', 'Büyük görünümde 1:1 piksel'],
  ['Ctrl/⌘ + Z', 'Seçimi geri al'],
  ['Ctrl/⌘ + Shift + Z', 'Yinele'],
  ['P', 'Sağ paneli aç / kapat'],
  ['Enter', 'Kadrajı onayla ve sonrakine geç (kadraj ekranında)'],
  ['O / R', 'Kadraj ekranında orijinali göster / öneriye dön'],
  ['I / O / M', 'Videoda giriş / çıkış / tek an işareti'],
  ['?', 'Bu listeyi göster'],
  ['/', 'Global arama'],
];

export function showShortcuts() {
  openDialog(
    () => html`<div class="dialog-body">
      <h2>Klavye kısayolları</h2>
      <p class="muted">Metin alanına yazarken kısayollar devre dışıdır; tarayıcının kendi kısayolları bozulmaz. Her işlem fareyle de yapılabilir.</p>
      <div class="shortcuts">${SHORTCUTS.map(([k, t]) => html`<div><kbd>${k}</kbd></div><div>${t}</div>`)}</div>
      <div class="row end" style="margin-top:14px"><button class="btn" onClick=${() => closeDialog()}>Kapat</button></div>
    </div>`,
  );
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!q.trim()) {
      setRes(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setRes(await get(`/api/search?q=${encodeURIComponent(q)}`));
      } catch (e) {
        setRes([]);
      }
    }, 160);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !isTyping(e)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const groups = {};
  for (const r of res || []) (groups[r.typeLabel] = groups[r.typeLabel] || []).push(r);
  return html`<div class="search" onFocusIn=${() => setOpen(true)} onFocusOut=${() => setTimeout(() => setOpen(false), 200)}>
    <input ref=${ref} type="search" placeholder="Ara: görev, proje, arşiv, not, paket  ( / )" value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && (go(`#/ara?q=${encodeURIComponent(q)}`), setOpen(false))} aria-label="Global arama" />
    ${open && res && html`<div class="search-pop">
      ${!res.length && html`<p class="muted pad">Sonuç yok</p>`}
      ${Object.entries(groups).map(([label, items]) => html`<div><h4 style="margin:6px 8px">${label} · ${items.length}</h4>
        ${items.slice(0, 6).map((r) => html`<a class="res" href=${r.link} onClick=${() => setOpen(false)}><span class="grow">${r.title}</span><span class="muted small">${r.sub}</span></a>`)}</div>`)}
      ${res.length > 0 && html`<a class="res" href=${`#/ara?q=${encodeURIComponent(q)}`}><b>Tüm sonuçlar ve türe göre filtre →</b></a>`}
    </div>`}
  </div>`;
}

function NewMenu() {
  const [open, setOpen] = useState(false);
  return html`<div style="position:relative" onFocusOut=${() => setTimeout(() => setOpen(false), 180)}>
    <button class="btn primary small" onClick=${() => setOpen(!open)} aria-haspopup="menu">+ Yeni</button>
    ${open && html`<div class="search-pop" style="width:240px;left:0;right:auto" role="menu">
      <a class="res" href="#/bugun" onClick=${(e) => (e.preventDefault(), setOpen(false), newProjectDialog())}>Yeni teslim (proje)</a>
      <a class="res" href="#/isler?yeni=1" onClick=${() => setOpen(false)}>Görev ekle</a>
      <a class="res" href="#/arsiv?ekle=1" onClick=${() => setOpen(false)}>Arşive orijinal ekle</a>
    </div>`}
  </div>`;
}

function Jobs() {
  const s = useStore();
  const jobs = Object.values(s.jobs);
  if (!jobs.length) return null;
  return html`<div class="jobs" aria-live="polite">
    ${jobs.map((j) => {
      const pct = j.total ? Math.round((j.done / j.total) * 100) : j.status === 'done' ? 100 : 8;
      return html`<div class="job">
        <div class="row between"><b class="small">${j.title}</b>
          ${j.status === 'running' ? html`<button class="btn ghost small" onClick=${() => post(`/api/jobs/${j.id}/cancel`)}>İptal</button>` : html`<span class=${cls('badge', j.status === 'done' ? 'ok' : j.status === 'failed' ? 'bad' : 'warn')}>${{ done: 'Tamam', failed: 'Hata', cancelled: 'İptal edildi', interrupted: 'Yarıda kaldı' }[j.status] || j.status}</span>`}</div>
        <div class="bar"><i style=${{ width: pct + '%' }}></i></div>
        <div class="muted small">${j.error || j.message || ''}</div>
      </div>`;
    })}
  </div>`;
}

function Toasts() {
  const s = useStore();
  return html`<div class="toasts" role="status">${s.toasts.map((t) => html`<div class=${cls('toastx', t.kind)}>${t.text}</div>`)}</div>`;
}

function Dialog() {
  const s = useStore();
  const list = s.dialogs || [];
  useEffect(() => {
    if (!list.length) return;
    const onKey = (e) => e.key === 'Escape' && closeDialog(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list.length]);
  return list.map(
    (d, i) => html`<div class="overlay" style=${{ zIndex: 100 + i }} onMouseDown=${(e) => e.target === e.currentTarget && i === list.length - 1 && closeDialog(null)}>
      <div class=${cls('dialog', d.wide && 'wide')} role="dialog" aria-modal="true">${d.render()}</div>
    </div>`,
  );
}

function Shell() {
  const route = useRoute();
  const s = useStore();
  const [, setTick] = useState(0);
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || s.dialogs?.length) return;
      if (e.key === '?') {
        e.preventDefault();
        showShortcuts();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s.dialogs?.length]);
  const top = route.parts[0] || 'bugun';
  const navOn = (k) => (top === k || (k === 'projeler' && top === 'proje') ? 'on' : '');
  let view;
  switch (top) {
    case 'bugun':
      view = html`<${TodayView} route=${route} />`;
      break;
    case 'isler':
      view = html`<${TasksView} route=${route} />`;
      break;
    case 'projeler':
      view = html`<${ProjectsView} route=${route} />`;
      break;
    case 'proje':
      view = html`<${ProjectView} key=${route.parts[1]} id=${route.parts[1]} tab=${route.parts[2] || 'ozet'} route=${route} />`;
      break;
    case 'arsiv':
      view = html`<${ArchiveView} route=${route} />`;
      break;
    case 'ayarlar':
      view = html`<${SettingsView} route=${route} />`;
      break;
    case 'ara':
      view = html`<${SearchView} route=${route} />`;
      break;
    default:
      view = html`<div class="page"><div class="empty">Sayfa bulunamadı. <a href="#/bugun">Bugün’e dön</a></div></div>`;
  }
  return html`<div class="shell">
    <header class="topbar">
      <a class="logo" href="#/bugun"><i></i>ÇEKİM ALANI</a>
      <nav class="nav" aria-label="Ana menü">
        <a class=${navOn('bugun')} href="#/bugun">Bugün</a>
        <a class=${navOn('projeler')} href="#/projeler">Projeler</a>
        <a class=${navOn('isler')} href="#/isler">İş Listesi</a>
        <a class=${navOn('arsiv')} href="#/arsiv">Arşiv</a>
      </nav>
      <${NewMenu} />
      <${GlobalSearch} />
      <button class="btn ghost iconbtn hide-sm" title="Klavye kısayolları (?)" onClick=${showShortcuts}>?</button>
      <a class="btn ghost iconbtn" title="Ayarlar" href="#/ayarlar" aria-label="Ayarlar">⚙</a>
    </header>
    <main class="main" id="main">${view}</main>
    <${Jobs} />
    <${Toasts} />
    <${Dialog} />
  </div>`;
}

async function boot() {
  try {
    const b = await get('/api/bootstrap');
    setStore({ boot: b });
  } catch (e) {
    document.getElementById('app').innerHTML = `<div class="boot">Açılamadı: ${e.message}</div>`;
    return;
  }
  render(html`<${Shell} />`, document.getElementById('app'));
}

export async function refreshBoot() {
  setStore({ boot: await get('/api/bootstrap') });
}

window.addEventListener('beforeunload', () => {
  navigator.sendBeacon?.('/api/save');
});

boot();
