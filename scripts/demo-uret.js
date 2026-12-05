#!/usr/bin/env node
// Sentetik DEMO projelerini kütüphaneye üretir (uygulamadaki “Örnek projeyi aç” ile aynı).
//   node scripts/demo-uret.js [--kutuphane <klasör>]
import { App, defaultLibraryDir } from '../server/app.js';
import { ensureTemplates } from '../server/templates.js';
import { createDemo } from '../server/demo.js';

const i = process.argv.indexOf('--kutuphane');
const dir = i >= 0 ? process.argv[i + 1] : defaultLibraryDir();
const app = new App(dir);
ensureTemplates(app.db);
console.log('Kütüphane:', dir, '— sentetik kareler üretiliyor (~1 dk)…');
const r = await createDemo(app, { which: 'hepsi', wait: true });
app.store.flush();
console.log('Hazır. DEMO projeleri:', r.projects.length);
app.close();
