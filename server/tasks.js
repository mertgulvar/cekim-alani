// Kişisel iş listesi: hızlı ekleme, durumlar, kontrol listesi, tekrar, elle sıra, toplu işlem.
import { newId, nowIso, UserError } from './util.js';
import { baseTask } from './projects.js';

export const TASK_STATUS = { todo: 'Yapılacak', doing: 'Üzerinde çalışıyorum', waiting: 'Bekliyor', done: 'Tamamlandı' };
export const PRIORITY = { high: 'Yüksek', normal: 'Normal', low: 'Düşük' };

/** Proje saat diliminde bugünün tarihi YYYY-MM-DD (gece yarısı sınırı bu dilime göre). */
export function todayInTz(tz = 'Europe/Istanbul', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return parts; // en-CA → YYYY-MM-DD
}

export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function weekday(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 pazar
}

/**
 * Sonraki tekrar tarihi.
 * recurrence:
 *   { type:'weekly', weekdays:[1,4] }          — haftalık (belirli günler)
 *   { type:'monthday', day:15 }                — her ayın belirli günü
 *   { type:'after', days:3 }                   — tamamlandıktan N gün sonra
 */
export function nextDueDate(task, completedYmd) {
  const r = task.recurrence;
  if (!r) return null;
  const base = task.dueDate || completedYmd;
  if (r.type === 'after') return addDays(completedYmd, Math.max(1, Number(r.days) || 1));
  if (r.type === 'weekly') {
    const days = (r.weekdays?.length ? r.weekdays : [weekday(base)]).map(Number);
    for (let i = 1; i <= 7; i++) {
      const c = addDays(base, i);
      if (days.includes(weekday(c))) return c;
    }
  }
  if (r.type === 'monthday') {
    const day = Math.min(28, Math.max(1, Number(r.day) || 1));
    const [y, m] = base.split('-').map(Number);
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    // bu ayın günü henüz geçmediyse bu ay
    const thisMonth = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (thisMonth > base) return thisMonth;
    return `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return null;
}

export function createTask(app, body) {
  const title = String(body.title || '').trim();
  if (!title) throw new UserError('Görev başlığı boş');
  const id = newId('tsk_');
  const t = baseTask({ ...body, id, title });
  if (body.status && TASK_STATUS[body.status]) t.status = body.status;
  app.db.tasks[id] = t;
  if (body.top) app.db.taskOrder.unshift(id);
  else app.db.taskOrder.push(id);
  app.save();
  return t;
}

const EDITABLE = ['title', 'priority', 'dueDate', 'dueTime', 'tags', 'projectId', 'note', 'checklist', 'url', 'waitingReason', 'recurrence', 'links'];

export function updateTask(app, id, patch) {
  const t = app.db.tasks[id];
  if (!t) throw new UserError('Görev bulunamadı', 404);
  for (const k of EDITABLE) if (patch[k] !== undefined) t[k] = patch[k];
  if (patch.title !== undefined && !String(patch.title).trim()) throw new UserError('Görev başlığı boş');
  if (patch.projectId && !app.db.projects[patch.projectId]) throw new UserError('Proje bulunamadı');
  let generated = null;
  if (patch.status && patch.status !== t.status) {
    if (!TASK_STATUS[patch.status]) throw new UserError('Geçersiz durum');
    const was = t.status;
    t.status = patch.status;
    if (patch.status === 'done') {
      t.completedAt = nowIso();
      generated = maybeGenerateNext(app, t);
    } else if (was === 'done') {
      t.completedAt = null; // geri alma — üretilmiş sonraki tekrar korunur, ikinci kez üretilmez
    }
    if (patch.status !== 'waiting') t.waitingReason = patch.waitingReason ?? t.waitingReason;
  }
  t.updatedAt = nowIso();
  app.save();
  return { task: t, generated };
}

function maybeGenerateNext(app, t) {
  if (!t.recurrence || t.nextGeneratedId) return null;
  const tz = app.settings.timezone;
  const next = nextDueDate(t, todayInTz(tz));
  if (!next) return null;
  const id = newId('tsk_');
  const seriesId = t.seriesId || t.id;
  t.seriesId = seriesId;
  const n = baseTask({
    id,
    title: t.title,
    priority: t.priority,
    dueDate: next,
    dueTime: t.dueTime,
    tags: [...t.tags],
    projectId: t.projectId,
    note: t.note,
    checklist: t.checklist.map((c) => ({ ...c, id: newId('chk_'), done: false })),
    url: t.url,
    recurrence: structuredClone(t.recurrence),
    seriesId,
  });
  app.db.tasks[id] = n;
  const pos = app.db.taskOrder.indexOf(t.id);
  app.db.taskOrder.splice(pos + 1, 0, id);
  t.nextGeneratedId = id;
  return n;
}

export function deleteTask(app, id) {
  if (!app.db.tasks[id]) throw new UserError('Görev bulunamadı', 404);
  // tekrar serisinin diğer kayıtları silinmez
  delete app.db.tasks[id];
  app.db.taskOrder = app.db.taskOrder.filter((x) => x !== id);
  app.save();
  return { ok: true };
}

export function reorderTasks(app, ids) {
  const set = new Set(ids);
  const rest = app.db.taskOrder.filter((id) => !set.has(id));
  app.db.taskOrder = [...ids.filter((id) => app.db.tasks[id]), ...rest];
  app.save();
  return { ok: true };
}

export function bulkTasks(app, ids, patch) {
  let affected = 0;
  const generated = [];
  for (const id of ids) {
    if (!app.db.tasks[id]) continue;
    const r = updateTask(app, id, patch);
    affected++;
    if (r.generated) generated.push(r.generated.id);
  }
  return { affected, generated };
}

export function listTasks(app) {
  const order = new Map(app.db.taskOrder.map((id, i) => [id, i]));
  return Object.values(app.db.tasks).sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));
}

/** .ics dışa aktarma (tek görev veya bir hafta). */
export function tasksToIcs(tasks, tz = 'Europe/Istanbul') {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CEKIM ALANI//TR', 'CALSCALE:GREGORIAN'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  for (const t of tasks) {
    if (!t.dueDate) continue;
    const d = t.dueDate.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${t.id}@cekim-alani`, `DTSTAMP:${stamp}`);
    if (t.dueTime) {
      const tm = t.dueTime.replace(':', '') + '00';
      lines.push(`DTSTART;TZID=${tz}:${d}T${tm}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d}`);
    }
    lines.push(`SUMMARY:${esc(t.title)}`);
    if (t.note) lines.push(`DESCRIPTION:${esc(t.note)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
