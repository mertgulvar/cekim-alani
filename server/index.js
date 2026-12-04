#!/usr/bin/env node
// ÇEKİM ALANI başlatıcısı: yerel sunucuyu 127.0.0.1'de açar ve tarayıcıyı başlatır.
//   node server/index.js [--port 4370] [--kutuphane <klasör>] [--acma]
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App, defaultLibraryDir, saveLibraryChoice, APP_VERSION } from './app.js';
import { ensureTemplates } from './templates.js';
import { createServer } from './http.js';
import { UserError, exists } from './util.js';

const args = process.argv.slice(2);
const arg = (name, def = null) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(name);

export async function start({ port = 4370, libraryDir = null, open = true, quiet = false } = {}) {
  const dir = libraryDir || defaultLibraryDir();
  fs.mkdirSync(dir, { recursive: true });
  const ctl = {
    app: new App(dir),
    port,
    async switchLibrary(newDir) {
      if (!newDir) throw new UserError('Kütüphane klasörü gerekli');
      const abs = path.resolve(newDir);
      if (!(await exists(path.join(abs, 'katalog', 'catalog.json')))) throw new UserError('Bu klasörde ÇEKİM ALANI kataloğu yok');
      this.app.close();
      this.app = new App(abs);
      ensureTemplates(this.app.db);
      this.app.save();
      saveLibraryChoice(abs);
      return { libraryDir: abs };
    },
  };
  ensureTemplates(ctl.app.db);
  ctl.app.save();
  const { server } = createServer(ctl, { port });
  // port doluysa sıradakini dene
  let p = port;
  await new Promise((resolve, reject) => {
    const tryListen = () => {
      server.once('error', (e) => {
        if (e.code === 'EADDRINUSE' && p < port + 20) {
          p++;
          tryListen();
        } else reject(e);
      });
      server.listen(p, '127.0.0.1', resolve);
    };
    tryListen();
  });
  ctl.port = p;
  const url = `http://127.0.0.1:${p}/`;
  if (!quiet) {
    console.log(`\n  ÇEKİM ALANI ${APP_VERSION}`);
    console.log(`  Adres:      ${url}`);
    console.log(`  Kütüphane:  ${ctl.app.dir}`);
    console.log('  Kapatmak için bu pencerede Ctrl+C.\n');
  }
  if (open) openBrowser(url);
  const shutdown = () => {
    try {
      ctl.app.close();
    } catch (e) {
      console.error(e);
    }
    server.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return { server, ctl, url, port: p };
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  execFile(cmd[0], cmd[1], () => {});
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  start({
    port: Number(arg('--port', process.env.PORT || 4370)),
    libraryDir: arg('--kutuphane'),
    open: !flag('--acma') && !process.env.CI,
  }).catch((e) => {
    console.error('Başlatılamadı:', e.message);
    process.exit(1);
  });
}
