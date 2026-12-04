// Bugün ekranı, sistem uyarıları (tekrarsız), global arama ve depolama özeti.
import path from 'node:path';
import { matchesQuery, dirSize, diskFree } from './util.js';
import { todayInTz, addDays, listTasks } from './tasks.js';
import { projectAssets } from './projects.js';
import { deliveryCheck, lastDelivery } from './delivery.js';
import { archiveStatus, searchArchive } from './archive.js';

export async function projectSummary(app, p, { withCheck = false } = {}) {
  const assets = projectAssets(app, p.id);
  const photos = assets.filter((a) => a.kind !== 'video' && !a.hiddenInPair);
  const picked = photos.filter((a) => a.pick === 'picked' && !a.dupOf).length;
  const cropIssues = photos.filter((a) => (a.pick === 'picked' || a.storyPick || a.coverPick) && Object.values(a.crops || {}).some((c) => !c.ready)).length;
  const missing = assets.filter((a) => a.status === 'missing').length;
  const ld = lastDelivery(app, p.id);
  const s = {
    id: p.id,
    name: p.name,
    type: p.type,
    brand: p.brand,
    eventDate: p.eventDate,
    dueDate: p.dueDate,
    status: p.status,
    isDemo: !!p.isDemo,
    counts: {
      media: assets.length,
      photos: photos.length,
      videos: assets.filter((a) => a.kind === 'video').length,
      picked,
      cropIssues,
      missing,
      outputs: photos.reduce((n, a) => n + Object.values(a.outputs || {}).filter((o) => o.verified?.ok).length, 0),
    },
    targets: p.targets,
    lastDelivery: ld ? { id: ld.id, version: ld.version, createdAt: ld.createdAt, zipName: ld.zipName, stale: ld.stale } : null,
    updatedAt: p.updatedAt,
    lastOpenedAt: p.lastOpenedAt,
  };
  if (withCheck && assets.length) {
    try {
      const c = await deliveryCheck(app, p.id);
      s.check = { per: c.per, summaryText: c.summaryText, allReady: c.allReady };
    } catch {
      /* yok say */
    }
  }
  return s;
}

export async function today(app) {
  const tz = app.settings.timezone;
  const t0 = todayInTz(tz);
  const t7 = addDays(t0, 7);
  const tasks = listTasks(app);
  const open = tasks.filter((t) => t.status !== 'done');
  const projects = Object.values(app.db.projects).filter((p) => !(app.settings.demoHidden && p.isDemo));
  const summaries = [];
  for (const p of projects.filter((p) => p.status !== 'archived')) summaries.push(await projectSummary(app, p, { withCheck: true }));
  // sistem uyarıları — her sorun yalnız bir kez, ilgili ekrana bağlantıyla
  const alerts = [];
  const seen = new Set();
  const push = (a) => {
    if (seen.has(a.key)) return;
    seen.add(a.key);
    alerts.push(a);
  };
  const arch = await archiveStatus(app);
  if (arch.configured && !arch.connected) push({ key: 'arsiv-bagli-degil', level: 'warn', text: 'Arşiv diski bağlı değil', link: '#/arsiv', impact: 2 });
  if (!arch.configured) push({ key: 'arsiv-secilmedi', level: 'info', text: 'Arşiv klasörü henüz seçilmedi', link: '#/ayarlar', impact: 1 });
  if (arch.incomplete) push({ key: 'arsiv-yarim', level: 'warn', text: `${arch.incomplete} arşiv kopyası tamamlanmadı`, link: '#/arsiv?durum=yarim', impact: 3 });
  for (const s of summaries) {
    if (!s.check) continue;
    const per = s.check.per;
    const label = s.name;
    for (const f of ['feed', 'story', 'cover', 'carousel']) {
      const x = per[f];
      if (x.target && x.ready < x.target) {
        const miss = x.target - x.ready;
        const word = { feed: 'fotoğraf', story: 'Story', cover: 'kapak', carousel: 'carousel slaytı' }[f];
        push({ key: `${s.id}-eksik-${f}`, level: 'warn', text: `${label}: ${miss} ${word} eksik (${x.ready}/${x.target} hazır)`, link: `#/proje/${s.id}/teslim`, impact: 4, projectId: s.id, format: f });
      }
    }
    const crop = ['feed', 'story', 'cover', 'carousel'].reduce((n, f) => n + per[f].waitingCrop, 0);
    if (crop) push({ key: `${s.id}-kadraj`, level: 'warn', text: `${label}: ${crop} kare kadraj onayı bekliyor`, link: `#/proje/${s.id}/kadraj?filtre=bekleyen`, impact: 5, projectId: s.id });
    const adobe = ['feed', 'story', 'cover', 'carousel'].reduce((n, f) => n + per[f].waitingAdobe, 0);
    if (adobe) push({ key: `${s.id}-adobe`, level: 'info', text: `${label}: ${adobe} kare Adobe ara dosyası bekliyor`, link: `#/proje/${s.id}/kadraj?panel=renk`, impact: 3, projectId: s.id });
    if (s.counts.missing) push({ key: `${s.id}-kaynak`, level: 'warn', text: `${label}: ${s.counts.missing} kaynak bulunamadı`, link: `#/proje/${s.id}/ozet?kaynak=1`, impact: 4, projectId: s.id });
    if (s.lastDelivery?.stale) push({ key: `${s.id}-eski-paket`, level: 'warn', text: `${label}: son paket eski preset sürümüyle — yeniden paketleyin`, link: `#/proje/${s.id}/teslim`, impact: 3 });
    if (arch.configured && s.counts.photos && !s.isDemo) {
      const notArchived = projectAssets(app, s.id).filter((a) => a.kind !== 'video' && !a.archiveObjectId).length;
      if (notArchived) push({ key: `${s.id}-arsivsiz`, level: 'info', text: `${label}: ${notArchived} orijinal arşive kopyalanmamış`, link: `#/proje/${s.id}/ozet?arsiv=1`, impact: 2 });
    }
  }
  const overdue = open.filter((t) => t.dueDate && t.dueDate < t0);
  const dueToday = open.filter((t) => t.dueDate === t0);
  const upcoming = open.filter((t) => t.dueDate && t.dueDate > t0 && t.dueDate <= t7).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
  const doing = open.filter((t) => t.status === 'doing');
  const waiting = open.filter((t) => t.status === 'waiting');
  // üç yüksek etkili iş: geciken/bugün yüksek öncelikli görevler + en etkili uyarılar
  const top = [
    ...[...overdue, ...dueToday].filter((t) => t.priority === 'high').map((t) => ({ kind: 'task', id: t.id, text: t.title, link: `#/isler?gorev=${t.id}`, impact: 6 })),
    ...alerts.map((a) => ({ kind: 'alert', id: a.key, text: a.text, link: a.link, impact: a.impact })),
    ...[...overdue, ...dueToday].filter((t) => t.priority !== 'high').map((t) => ({ kind: 'task', id: t.id, text: t.title, link: `#/isler?gorev=${t.id}`, impact: 3.5 })),
  ]
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 3);
  const recentProject = app.settings.lastProjectId && app.db.projects[app.settings.lastProjectId] ? summaries.find((s) => s.id === app.settings.lastProjectId) || (await projectSummary(app, app.db.projects[app.settings.lastProjectId])) : null;
  const deliveries = Object.values(app.db.deliveries).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return {
    date: t0,
    tz,
    top,
    overdue,
    dueToday,
    upcoming,
    doing,
    waiting,
    alerts,
    archive: arch,
    recentProject,
    projects: summaries.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    lastDelivery: deliveries[0] ? { ...pickDelivery(deliveries[0]), projectName: app.db.projects[deliveries[0].projectId]?.name } : null,
    recentDeliveries: deliveries.slice(0, 5).map((d) => ({ ...pickDelivery(d), projectName: app.db.projects[d.projectId]?.name })),
    templates: Object.values(app.db.templates).map((t) => ({ id: t.id, name: t.name, builtIn: t.builtIn })),
    demoHidden: app.settings.demoHidden,
    hasDemo: Object.values(app.db.projects).some((p) => p.isDemo),
  };
}

export function pickDelivery(d) {
  return { id: d.id, projectId: d.projectId, version: d.version, zipName: d.zipName, createdAt: d.createdAt, counts: d.counts, partial: d.partial, stale: d.stale, message: d.message, verifyOk: d.verify?.ok, isDemo: d.isDemo, colorMode: d.colorMode };
}

export function globalSearch(app, q, type = null) {
  const out = [];
  if (!q || !q.trim()) return out;
  const want = (t) => !type || type === t;
  if (want('gorev')) for (const t of listTasks(app)) if (matchesQuery(`${t.title} ${t.note} ${(t.tags || []).join(' ')} ${t.checklist.map((c) => c.text).join(' ')}`, q)) out.push({ type: 'gorev', typeLabel: 'Görev', id: t.id, title: t.title, sub: t.status === 'done' ? 'Tamamlandı' : t.dueDate || '', link: `#/isler?gorev=${t.id}` });
  if (want('proje')) for (const p of Object.values(app.db.projects)) if (matchesQuery(`${p.name} ${p.type} ${p.brand}`, q)) out.push({ type: 'proje', typeLabel: 'Proje', id: p.id, title: p.name, sub: p.type, link: `#/proje/${p.id}/ozet` });
  if (want('not')) {
    for (const p of Object.values(app.db.projects)) if (matchesQuery(`${p.brief} ${p.notes}`, q)) out.push({ type: 'not', typeLabel: 'Not / brief', id: p.id, title: p.name, sub: excerpt(`${p.brief} ${p.notes}`, q), link: `#/proje/${p.id}/ozet` });
    for (const a of Object.values(app.db.assets)) if ((a.note || a.label) && matchesQuery(`${a.note} ${a.label}`, q)) out.push({ type: 'not', typeLabel: 'Kare notu', id: a.id, title: a.name, sub: excerpt(`${a.label} ${a.note}`, q), link: `#/proje/${a.projectId}/secki?kare=${a.id}` });
  }
  if (want('medya')) for (const a of Object.values(app.db.assets)) if (matchesQuery(a.name, q)) out.push({ type: 'medya', typeLabel: a.kind === 'video' ? 'Video' : 'Proje karesi', id: a.id, title: a.name, sub: app.db.projects[a.projectId]?.name + (a.status === 'missing' ? ' · Kaynak bulunamadı' : ''), link: a.kind === 'video' ? `#/proje/${a.projectId}/kurgu?klip=${a.id}` : `#/proje/${a.projectId}/secki?kare=${a.id}` });
  if (want('arsiv')) for (const o of searchArchive(app, { q }).slice(0, 100)) out.push({ type: 'arsiv', typeLabel: 'Arşiv öğesi', id: o.id, title: o.origName, sub: o.status === 'complete' ? 'Doğrulanmış kopya' : o.mode === 'reference' ? 'Arşiv kopyası yok (referans)' : 'Tamamlanmadı', link: `#/arsiv?oge=${o.id}` });
  if (want('teslim')) for (const d of Object.values(app.db.deliveries)) if (matchesQuery(`${d.zipName} ${d.note} ${app.db.projects[d.projectId]?.name}`, q)) out.push({ type: 'teslim', typeLabel: 'Teslim paketi', id: d.id, title: d.zipName, sub: app.db.projects[d.projectId]?.name, link: `#/proje/${d.projectId}/teslim?paket=${d.id}` });
  return out.slice(0, 300);
}

function excerpt(text, q) {
  const t = String(text || '').trim();
  return t.length > 90 ? t.slice(0, 90) + '…' : t;
}

export async function storageSummary(app) {
  const parts = {};
  for (const [k, dir] of [
    ['onbellek', app.paths.cache],
    ['ciktilar', app.paths.outputs],
    ['teslimler', app.paths.deliveries],
    ['adobe', app.paths.adobe],
    ['gecici', app.paths.temp],
    ['yuklenen', app.paths.uploads],
    ['yedekler', app.paths.backups],
  ])
    parts[k] = await dirSize(dir);
  const arch = await archiveStatus(app);
  const lib = await diskFree(app.dir);
  // en çok yer kaplayan projeler (çıktı + teslim)
  const byProject = [];
  for (const p of Object.values(app.db.projects)) {
    const out = await dirSize(path.join(app.paths.outputs, p.id));
    const dels = Object.values(app.db.deliveries).filter((d) => d.projectId === p.id);
    let zip = 0;
    for (const d of dels) zip += d.members?.reduce((n, m) => n + (m.bytes || 0), 0) || 0;
    byProject.push({ id: p.id, name: p.name, bytes: out.bytes + zip });
  }
  byProject.sort((a, b) => b.bytes - a.bytes);
  return { libraryDir: app.dir, parts, archive: arch, libraryDisk: lib, byProject: byProject.slice(0, 5), lowSpace: lib.free != null && lib.free < 2e9 };
}
