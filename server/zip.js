// ZIP yazma ve dosyadan yeniden doğrulama. Üye sayısı bildirimden değil, yazılan ZIP'ten okunur.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import yazl from 'yazl';
import yauzl from 'yauzl';
import { safeRelative } from './util.js';

/** entries: [{ name, file?|buffer? }] — yarım ZIP .part uzantısıyla yazılır, bitince yeniden adlandırılır. */
export async function writeZip(outFile, entries) {
  const part = outFile + '.part';
  const zip = new yazl.ZipFile();
  const names = new Set();
  for (const e of entries) {
    if (!safeRelative(e.name)) throw new Error(`Güvensiz ZIP yolu: ${e.name}`);
    if (names.has(e.name)) throw new Error(`Yinelenen ZIP üyesi: ${e.name}`);
    names.add(e.name);
    const opts = { mtime: new Date(), compress: !/\.(jpe?g|png|mp4|mov|zip|pdf)$/i.test(e.name) };
    if (e.buffer) zip.addBuffer(e.buffer, e.name, opts);
    else zip.addFile(e.file, e.name, opts);
  }
  zip.end();
  await new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(part);
    zip.outputStream.pipe(ws).on('close', resolve).on('error', reject);
    zip.outputStream.on('error', reject);
  });
  const fh = await fsp.open(part, 'r+');
  await fh.sync();
  await fh.close();
  await fsp.rename(part, outFile);
  return outFile;
}

/** ZIP'i açar ve her üyeyi { name, size, buffer? } olarak döndürür. */
export function readZip(file, { withData = false, filter = null } = {}) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true }, (err, zf) => {
      if (err) return reject(err);
      const out = [];
      zf.on('error', reject);
      zf.on('end', () => resolve(out));
      zf.on('entry', (entry) => {
        const isDir = /\/$/.test(entry.fileName);
        const rec = { name: entry.fileName, size: entry.uncompressedSize, isDir };
        if (!safeRelative(entry.fileName.replace(/\/$/, ''))) rec.unsafe = true;
        if (isDir || !withData || (filter && !filter(entry.fileName))) {
          out.push(rec);
          zf.readEntry();
          return;
        }
        zf.openReadStream(entry, (e2, rs) => {
          if (e2) return reject(e2);
          const chunks = [];
          rs.on('data', (c) => chunks.push(c));
          rs.on('end', () => {
            rec.buffer = Buffer.concat(chunks);
            out.push(rec);
            zf.readEntry();
          });
          rs.on('error', reject);
        });
      });
      zf.readEntry();
    });
  });
}
