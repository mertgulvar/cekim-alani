import { html, useState, useEffect, get, errorToast, cls, useRoute, setQuery } from '../lib.js';

const TYPES = [
  ['', 'Tümü'],
  ['gorev', 'Görevler'],
  ['proje', 'Projeler'],
  ['not', 'Notlar ve brief'],
  ['medya', 'Proje medyası'],
  ['arsiv', 'Arşiv'],
  ['teslim', 'Teslim paketleri'],
];

export function SearchView() {
  const route = useRoute();
  const [q, setQ] = useState(route.query.q || '');
  const [tur, setTur] = useState(route.query.tur || '');
  const [res, setRes] = useState(null);
  useEffect(() => {
    if (!q.trim()) return setRes([]);
    const t = setTimeout(async () => {
      try {
        setRes(await get(`/api/search?q=${encodeURIComponent(q)}${tur ? '&tur=' + tur : ''}`));
        setQuery({ q, tur });
      } catch (e) {
        errorToast(e);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q, tur]);
  const groups = {};
  for (const r of res || []) (groups[r.typeLabel] = groups[r.typeLabel] || []).push(r);
  return html`<div class="page">
    <h1>Ara</h1>
    <input autofocus placeholder="Görev, proje, not, dosya adı, etiket, teslim paketi… (I/İ/ı/i ve ş/s farkı gözetilmez)" value=${q} onInput=${(e) => setQ(e.target.value)} style="width:100%;font-size:16px;padding:10px" aria-label="Ara" />
    <div class="row gap wrap" style="margin:10px 0">${TYPES.map(([k, l]) => html`<button class=${cls('chip', tur === k && 'on')} onClick=${() => setTur(k)}>${l}</button>`)}</div>
    ${res && !res.length && q.trim() && html`<div class="empty">Sonuç yok.</div>`}
    ${Object.entries(groups).map(([label, list]) => html`<section class="card" style="margin-bottom:10px">
      <h4>${label} <span class="muted">(${list.length})</span></h4>
      <div class="list">${list.map((r) => html`<a class="li" href=${r.link} style="color:var(--text)"><span class="grow">${r.title}</span><span class="muted small">${r.sub}</span></a>`)}</div>
    </section>`)}
  </div>`;
}
