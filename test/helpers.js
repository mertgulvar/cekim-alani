import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function tmpDir(name = 'ca') {
  return fs.mkdtempSync(path.join(os.tmpdir(), name + '-'));
}

/** Görünen (yön düzeltilmiş) görüntü: düz zemin + bilinen konumda renkli işaret kareleri. */
export async function markerImage(W, H, markers) {
  const rects = markers
    .map((m) => `<rect x="${m.x * W}" y="${m.y * H}" width="${m.w * W}" height="${m.h * H}" fill="${m.color}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#808080"/>${rects}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
}

/** Görünen görüntüyü, EXIF yönü `o` uygulandığında aynı görünecek şekilde saklar. */
export async function storeWithOrientation(displayPng, o, file) {
  let s = sharp(displayPng);
  switch (o) {
    case 2: s = s.flop(); break;
    case 3: s = s.rotate(180); break;
    case 4: s = s.flip(); break;
    case 5: s = sharp(await sharp(displayPng).rotate(90).toBuffer()).flop(); break; // transpoz kendi tersidir
    case 6: s = s.rotate(270); break;
    case 7: s = sharp(await sharp(displayPng).rotate(90).toBuffer()).flip(); break; // ters transpoz kendi tersidir
    case 8: s = s.rotate(90); break;
    default: break;
  }
  const buf = await s.toBuffer();
  await sharp(buf).withMetadata({ orientation: o }).jpeg({ quality: 95 }).toFile(file);
  return file;
}

export async function pixelAt(buf, xNorm, yNorm) {
  const img = sharp(buf);
  const m = await img.metadata();
  const x = Math.min(m.width - 1, Math.floor(xNorm * m.width));
  const y = Math.min(m.height - 1, Math.floor(yNorm * m.height));
  const { data } = await sharp(buf).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  return [data[0], data[1], data[2]];
}

export function isRed([r, g, b]) { return r > 180 && g < 80 && b < 80; }
export function isBlue([r, g, b]) { return b > 180 && r < 80 && g < 80; }
