// Ortak arayüz yardımcıları: API, yönlendirme, biçimlendirme, iş takibi, bildirimler.
import { h, render } from '/vendor/preact.js';
import { useState, useEffect, useRef, useCallback, useMemo } from '/vendor/hooks.js';
import htm from '/vendor/htm.js';

export const html = htm.bind(h);
export { h, render, useState, useEffect, useRef, useCallback, useMemo };

// --- API -------------------------------------------------------------------
export async function api(method, url, body) {
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, opt);
  } catch {
    throw new Error('Yerel sunucuya ulaşılamadı. Uygulama penceresi (terminal) açık mı?');
  }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const e = new Error((data && data.error) || `Hata ${res.status}`);
    e.status = res.status;
    e.details = data && data.details;
    throw e;
  }
  return data;
}
export const get = (u) => api('GET', u);
export const post = (u, b = {}) => api('POST', u, b);
export const patch = (u, b = {}) => api('PATCH', u, b);
export const put = (u, b = {}) => api('PUT', u, b);
export const del = (u) => api('DELETE', u);

// --- küçük küresel durum ---------------------------------------------------
const listeners = new Set();
export const store = {
  boot: null,
  toasts: [],
  jobs: {},
  dialogs: [],
  version: 0,
};
export function setStore(patchObj) {
  Object.assign(store, patchObj);
  store.version++;
  for (const l of listeners) l();
}
export function useStore() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return store;
}

let toastId = 0;
export function toast(text, kind = 'info', ms = 4500) {
  const id = ++toastId;
  setStore({ toasts: [...store.toasts, { id, text, kind }] });
  if (ms) setTimeout(() => setStore({ toasts: store.toasts.filter((t) => t.id !== id) }), ms);
  return id;
}
export function errorToast(e) {
  toast(e.message || String(e), 'error', 8000);
}

/** İşi izler; bitince sonucu döndürür. İlerleme küresel iş panelinde görünür. */
export async function watchJob(job, { quiet = false } = {}) {
  if (!job || !job.id) return job;
  setStore({ jobs: { ...store.jobs, [job.id]: job } });
  for (;;) {
    await sleep(job.status === 'running' ? 400 : 0);
    let j;
    try {
      j = await get(`/api/jobs/${job.id}`);
    } catch (e) {
      await sleep(1000);
      continue;
    }
    setStore({ jobs: { ...store.jobs, [j.id]: j } });
    if (j.status !== 'running' && j.status !== 'queued') {
      setTimeout(() => {
        const { [j.id]: _, ...rest } = store.jobs;
        setStore({ jobs: rest });
      }, j.status === 'done' ? 2500 : 12000);
      if (j.status === 'failed' && !quiet) toast(`${j.title}: ${j.error}`, 'error', 10000);
      if (j.status === 'failed') {
        const e = new Error(j.error);
        e.job = j;
        throw e;
      }
      return j;
    }
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- yönlendirme --------------------------------------------------------------
export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '') || 'bugun';
  const [p, q = ''] = raw.split('?');
  const parts = p.split('/').filter(Boolean).map(decodeURIComponent);
  const query = Object.fromEntries(new URLSearchParams(q));
  return { parts, query, raw };
}
export function useRoute() {
  const [r, setR] = useState(parseHash());
  useEffect(() => {
    const on = () => setR(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
export function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
export function setQuery(patchQ) {
  const r = parseHash();
  const q = new URLSearchParams({ ...r.query, ...patchQ });
  for (const [k, v] of [...q.entries()]) if (v === '' || v === 'null' || v === 'undefined') q.delete(k);
  const s = q.toString();
  history.replaceState(null, '', `#/${r.parts.map(encodeURIComponent).join('/')}${s ? '?' + s : ''}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// --- biçimlendirme ------------------------------------------------------------
const tz = () => store.boot?.settings?.timezone || 'Europe/Istanbul';
export function fmtDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return 'Bilinmiyor';
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00Z') : new Date(iso);
  if (isNaN(d)) return 'Bilinmiyor';
  return d.toLocaleDateString('tr-TR', { timeZone: iso.length === 10 ? 'UTC' : tz(), ...opts });
}
export function fmtDateTime(iso) {
  if (!iso) return 'Bilinmiyor';
  return new Date(iso).toLocaleString('tr-TR', { timeZone: tz(), day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
export function fmtBytes(n) {
  if (n == null || isNaN(n)) return 'Bilinmiyor';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}
export function fmtUs(us) {
  if (us == null) return '—';
  const totalMs = Math.round(us / 1000);
  const ms = totalMs % 1000;
  const s = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60;
  const hh = Math.floor(totalMs / 3600000);
  return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
export function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(new Date());
}
export function addDaysYmd(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function relDay(ymd) {
  if (!ymd) return '';
  const t = todayYmd();
  if (ymd === t) return 'Bugün';
  if (ymd === addDaysYmd(t, 1)) return 'Yarın';
  if (ymd === addDaysYmd(t, -1)) return 'Dün';
  return fmtDate(ymd, { day: 'numeric', month: 'short', weekday: 'short' });
}

const TR_FOLD = { ç: 'c', ş: 's', ö: 'o', ğ: 'g', ü: 'u', ı: 'i' };
export function foldTr(s) {
  return String(s ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çşöğüı]/g, (c) => TR_FOLD[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
}
export function matches(text, q) {
  const f = foldTr(q).trim();
  if (!f) return true;
  const t = foldTr(text);
  return f.split(/\s+/).every((p) => t.includes(p));
}

export function cls(...xs) {
  return xs.filter(Boolean).join(' ');
}

/** Metin alanında yazarken kısayolların çalışmaması için. */
export function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Panoya kopyalandı', 'ok');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('Panoya kopyalandı', 'ok');
  }
}

export function download(url) {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadPost(url, body, fallbackName) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    let msg = `Hata ${res.status}`;
    try {
      msg = (await res.json()).error;
    } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
  const name = m ? decodeURIComponent(m[1]) : fallbackName;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

// --- iletişim kutuları ----------------------------------------------------
export function openDialog(render, opts = {}) {
  return new Promise((resolve) => {
    setStore({ dialogs: [...(store.dialogs || []), { render, resolve, ...opts }] });
  });
}
/** En üstteki iletişim kutusunu kapatır (iç içe açılan klasör seçici önceki kutuyu silmez). */
export function closeDialog(value) {
  const list = store.dialogs || [];
  const d = list[list.length - 1];
  setStore({ dialogs: list.slice(0, -1) });
  if (d) d.resolve(value);
}

export function confirmDialog({ title, body, ok = 'Tamam', cancel = 'Vazgeç', danger = false }) {
  return openDialog(
    () => html`<div class="dialog-body">
      <h2>${title}</h2>
      <div class="dialog-text">${body}</div>
      <div class="row end gap">
        <button class="btn ghost" onClick=${() => closeDialog(false)}>${cancel}</button>
        <button class=${cls('btn', danger ? 'danger' : 'primary')} onClick=${() => closeDialog(true)} autofocus>${ok}</button>
      </div>
    </div>`,
  );
}

export function promptDialog({ title, label, value = '', ok = 'Kaydet' }) {
  let v = value;
  return openDialog(
    () => html`<form class="dialog-body" onSubmit=${(e) => (e.preventDefault(), closeDialog(v))}>
      <h2>${title}</h2>
      <label class="field"><span>${label}</span><input autofocus value=${value} onInput=${(e) => (v = e.target.value)} /></label>
      <div class="row end gap">
        <button type="button" class="btn ghost" onClick=${() => closeDialog(null)}>Vazgeç</button>
        <button class="btn primary">${ok}</button>
      </div>
    </form>`,
  );
}

/** Sunucu tarafı klasör seçici (tarayıcı yerel yolları veremediği için). */
export function pickFolder({ title = 'Klasör seç', start = '', note = '', files = false } = {}) {
  return openDialog(() => html`<${FolderPicker} title=${title} start=${start} note=${note} files=${files} />`);
}

function FolderPicker({ title, start, note, files }) {
  const [data, setData] = useState(null);
  const [path, setPath] = useState(start || '');
  const [err, setErr] = useState('');
  const load = async (p) => {
    try {
      const d = await get('/api/fs/list' + (p ? `?path=${encodeURIComponent(p)}` : ''));
      setData(d);
      setPath(d.path);
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  };
  useEffect(() => {
    load(start);
  }, []);
  return html`<div class="dialog-body folder-picker">
    <h2>${title}</h2>
    ${note && html`<p class="muted">${note}</p>`}
    <form class="row gap" onSubmit=${(e) => (e.preventDefault(), load(path))}>
      <input class="grow mono" value=${path} onInput=${(e) => setPath(e.target.value)} aria-label="Klasör yolu" />
      <button class="btn">Git</button>
    </form>
    ${err && html`<p class="err">${err}</p>`}
    ${data &&
    html`<div class="fp-roots">${data.roots.map((r) => html`<button class="chip" onClick=${() => load(r.path)}>${r.name}</button>`)}</div>
      <div class="fp-list">
        ${data.parent && html`<button class="fp-item" onClick=${() => load(data.parent)}>⬑ Üst klasör</button>`}
        ${data.dirs.map((d) => html`<button class="fp-item" onDblClick=${() => load(d.path)} onClick=${() => load(d.path)}>📁 ${d.name}</button>`)}
        ${!data.dirs.length && html`<p class="muted pad">Alt klasör yok</p>`}
        ${files && data.xmpFiles?.map((f) => html`<button class="fp-item file" onClick=${() => closeDialog({ path: f.path, file: true })}>🎨 ${f.name}</button>`)}
      </div>
      <p class="muted small">Bu klasörde: ${data.counts.photo} fotoğraf · ${data.counts.raw} RAW · ${data.counts.video} video${data.counts.xmp ? ` · ${data.counts.xmp} XMP` : ''}</p>`}
    <div class="row end gap">
      <button class="btn ghost" onClick=${() => closeDialog(null)}>Vazgeç</button>
      <button class="btn primary" disabled=${!data} onClick=${() => closeDialog({ path: data.path })}>Bu klasörü seç</button>
    </div>
  </div>`;
}

export const PICK_LABEL = { undecided: 'Kararsız', picked: 'Seçildi', rejected: 'Elendi' };
export const FORMAT_LABEL = { feed: 'Feed 4:5', carousel: 'Carousel 4:5', story: 'Story 9:16', cover: 'Reels kapağı 9:16' };
export const CROP_STATUS = {
  suggested: { text: 'Öneri', icon: '◐', cls: 'info' },
  needs_review: { text: 'Kontrol gerekli', icon: '!', cls: 'warn' },
  needs_decision: { text: 'Kadraj kararı bekliyor', icon: '⚠', cls: 'bad' },
  manual: { text: 'Elle düzenlendi — onay bekliyor', icon: '✎', cls: 'warn' },
  approved: { text: 'Onaylandı', icon: '✓', cls: 'ok' },
};
export const METHOD_LABEL = {
  'kisi-algilama': 'Kişi algılama',
  'elle-isaret': 'Elle işaretlenen hedef',
  'demo-isaret': 'Demo: sentetik konu kutusu (algılama değil)',
  'merkez-onizleme': 'Merkez önizlemesi (algılama yok)',
  'yakin-kare': 'Yakın kareden uygulandı',
};
