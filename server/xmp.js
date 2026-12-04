// XMP içeriği VERİ olarak işlenir: dış varlık/entity çözülmez, betik çalıştırılmaz.
// Develop preset ile tek fotoğrafa ait yan dosya (sidecar) ayırt edilir; renk/ton dışı ayarlar uyarılır.
import { sha256Buffer, newId, nowIso, UserError } from './util.js';

const META_KEYS = new Set(['Version', 'ProcessVersion', 'PresetType', 'Cluster', 'UUID', 'SupportsAmount', 'SupportsAmount2', 'SupportsColor', 'SupportsMonochrome', 'SupportsHighDynamicRange', 'SupportsNormalDynamicRange', 'SupportsSceneReferred', 'SupportsOutputReferred', 'RequiresRGBTables', 'CameraModelRestriction', 'Copyright', 'ContactInfo', 'Name', 'ShortName', 'SortName', 'Group', 'Description', 'HasSettings', 'AlreadyApplied', 'RawFileName', 'Look', 'LookName', 'LookAmount', 'LookUUID', 'LookParameters', 'Amount']);

// İzin verilen renk ve ton ayarları
const COLOR_PATTERNS = [
  /^WhiteBalance$/, /^Temperature$/, /^Tint$/, /^IncrementalTemperature$/, /^IncrementalTint$/,
  /^Exposure(2012)?$/, /^Contrast(2012)?$/, /^Highlights2012$/, /^Shadows(2012)?$/, /^Whites2012$/, /^Blacks2012$/, /^Brightness$/, /^FillLight$/, /^HighlightRecovery$/,
  /^Vibrance$/, /^Saturation$/, /^Parametric/, /^ToneCurve/, /^CurveRefineSaturation$/,
  /^HueAdjustment/, /^SaturationAdjustment/, /^LuminanceAdjustment/, /^GrayMixer/,
  /^SplitToning/, /^ColorGrade/, /^CameraProfile$/, /^CameraProfileDigest$/, /^ConvertToGrayscale$/, /^Shadow ?Tint$/, /^ShadowTint$/,
  /^RedHue$/, /^RedSaturation$/, /^GreenHue$/, /^GreenSaturation$/, /^BlueHue$/, /^BlueSaturation$/, /^ToneMapStrength$/, /^HDREditMode$/, /^OverrideLookVignette$/,
];

const STRUCT_GROUPS = [
  { key: 'kirpma', label: 'Kırpma / döndürme', re: /^(Crop(Top|Left|Bottom|Right|Angle|ConstrainToWarp|Width|Height|Unit)|HasCrop)$/ },
  { key: 'perspektif', label: 'Perspektif / Upright', re: /^(Perspective|Upright)/ },
  { key: 'optik', label: 'Optik geometri (lens profili, bozulma)', re: /^(LensProfile|LensManual|AutoLateralCA|ChromaticAberration|Defringe|VignetteAmount|VignetteMidpoint)/ },
  { key: 'maske', label: 'Maske / yerel düzeltme', re: /^(MaskGroupBasedCorrections|PaintBasedCorrections|GradientBasedCorrections|CircularGradientBasedCorrections|RangeMask|Masks?)$/ },
  { key: 'rotus', label: 'Rötuş / leke giderme / kırmızı göz', re: /^(Retouch|SpotRemoval|RedEye|HealingAreas)/ },
  { key: 'detay', label: 'Keskinleştirme / doku / gürültü', re: /^(Sharpness|Sharpen|Texture|Clarity(2012)?|Dehaze|LuminanceSmoothing|LuminanceNoise|ColorNoise|NoiseReduction|Enhance)/ },
  { key: 'efekt', label: 'Grenli doku / kırpma sonrası vinyet', re: /^(Grain|PostCropVignette)/ },
];

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

export function parseXmp(buf) {
  let text = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf);
  if (text.length > 5 * 1024 * 1024) throw new UserError('XMP dosyası beklenenden büyük');
  if (/<!ENTITY/i.test(text)) throw new UserError('XMP içinde ENTITY tanımı var — güvenlik nedeniyle işlenmedi');
  if (!/x:xmpmeta|rdf:RDF/.test(text)) throw new UserError('Bu dosya XMP değil (x:xmpmeta / rdf:RDF bulunamadı)');
  const settings = {};
  // öznitelik biçimi: crs:Key="value"
  for (const m of text.matchAll(/\scrs:([A-Za-z0-9_]+)="([^"]*)"/g)) settings[m[1]] = decodeEntities(m[2]);
  // öğe biçimi: <crs:Key>value</crs:Key>
  for (const m of text.matchAll(/<crs:([A-Za-z0-9_]+)>([^<]*)<\/crs:\1>/g)) if (m[2].trim()) settings[m[1]] = decodeEntities(m[2].trim());
  // dizi/alternatif öğeler: <crs:Key> <rdf:Seq|Alt|Bag> <rdf:li>…</rdf:li> … </crs:Key>
  for (const m of text.matchAll(/<crs:([A-Za-z0-9_]+)>\s*<rdf:(Seq|Alt|Bag)>([\s\S]*?)<\/rdf:\2>\s*<\/crs:\1>/g)) {
    const items = [...m[3].matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/g)].map((x) => decodeEntities(x[1].trim()));
    settings[m[1]] = m[2] === 'Alt' ? items[0] : items;
  }
  // karmaşık yapılar (maskeler, rötuş): yalnız varlıkları kaydedilir
  for (const m of text.matchAll(/<crs:([A-Za-z0-9_]+)>\s*<rdf:(Seq|Bag)>\s*<rdf:li\s+rdf:parseType="Resource"|<crs:([A-Za-z0-9_]+)>\s*<rdf:(Seq|Bag)>\s*<rdf:li>\s*<rdf:Description/g)) {
    const k = m[1] || m[3];
    if (k && settings[k] === undefined) settings[k] = '[yapı]';
  }
  const hasSidecarSignals = /crs:RawFileName=|<tiff:|tiff:Make=|exif:DateTimeOriginal|xmpMM:DocumentID|photoshop:DateCreated/.test(text);
  const presetSignals = settings.PresetType != null || /<crs:Name>|crs:Name=/.test(text) || settings.UUID != null && settings.SupportsAmount != null;
  let docType = 'unknown';
  if (presetSignals && !settings.RawFileName) docType = 'preset';
  else if (hasSidecarSignals || settings.RawFileName) docType = 'sidecar';
  else if (Object.keys(settings).length) docType = 'settings-only';
  const name = typeof settings.Name === 'string' ? settings.Name : null;
  return { docType, settings, name };
}

export function classifySettings(settings) {
  const color = [];
  const structural = {};
  const ignored = [];
  const unknown = [];
  for (const [k, v] of Object.entries(settings)) {
    if (META_KEYS.has(k)) {
      ignored.push(k);
      continue;
    }
    const g = STRUCT_GROUPS.find((g) => g.re.test(k));
    if (g) {
      // etkisiz değerleri (0, False) yapısal değişiklik sayma
      const inert = v === '0' || v === '+0' || v === 'False' || v === 'false' || v === '' || (k === 'HasCrop' && v !== 'True') || (/^Crop(Top|Left)$/.test(k) && Number(v) === 0) || (/^Crop(Bottom|Right)$/.test(k) && Number(v) === 1) || (k === 'CropAngle' && Number(v) === 0);
      if (!inert) {
        structural[g.key] = structural[g.key] || { label: g.label, keys: [] };
        structural[g.key].keys.push(k);
      }
      continue;
    }
    if (COLOR_PATTERNS.some((re) => re.test(k))) color.push(k);
    else unknown.push(k);
  }
  return { color, structural, ignored, unknown };
}

/** Kaynak bazında uyumluluk: RAW'a özgü profil/WB değerleri JPEG'de kullanılamaz. */
export function compatibilityFor(preset, asset) {
  const s = preset.settings || {};
  const isRaw = asset.kind === 'raw' || asset.processRole === 'raw' && asset.pairId;
  const problems = [];
  if (!isRaw) {
    if (s.CameraProfile && !/^(Embedded|Gömülü)$/i.test(s.CameraProfile) && !/^Adobe (Color|Monochrome|Landscape|Portrait|Vivid|Neutral)/.test(s.CameraProfile)) {
      problems.push(`Kamera profili "${s.CameraProfile}" JPEG/TIFF kaynakta kullanılamaz`);
    }
    if (s.Temperature != null && s.IncrementalTemperature == null) problems.push('Mutlak beyaz dengesi (Temperature) yalnız RAW’da geçerli; JPEG için IncrementalTemperature gerekir');
  }
  if (s.CameraModelRestriction && asset.meta?.camera && !asset.meta.camera.includes(s.CameraModelRestriction)) {
    problems.push(`Preset yalnız ${s.CameraModelRestriction} için`);
  }
  return { ok: problems.length === 0, problems, sourceType: isRaw ? 'RAW' : 'JPEG/TIFF' };
}

export function addPreset(app, { fileName, content }) {
  if (!content) throw new UserError('XMP içeriği boş');
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  const parsed = parseXmp(buf);
  const cls = classifySettings(parsed.settings);
  const sha = sha256Buffer(buf);
  const existing = Object.values(app.db.presets).find((p) => p.sha256 === sha);
  if (existing) return existing;
  const id = newId('xmp_');
  const warnings = [];
  if (parsed.docType === 'sidecar') warnings.push('Bu dosya tek bir fotoğrafa ait XMP yan dosyası; Adobe bunu Develop preset olarak tanımaz. Lightroom’da ayarları “Yeni Ön Ayar” olarak (yalnız renk/ton kutuları işaretli) dışa aktarın.');
  if (parsed.docType === 'unknown') warnings.push('Belge türü tanınmadı; renk ayarı bulunamadı.');
  if (Object.keys(cls.structural).length) warnings.push('Bu ayarlar görüntünün yapısını etkileyebilir: ' + Object.values(cls.structural).map((g) => g.label).join(', '));
  const rec = {
    id,
    name: parsed.name || fileName?.replace(/\.xmp$/i, '') || 'Adsız preset',
    fileName: fileName || 'preset.xmp',
    sha256: sha,
    shortId: sha.slice(0, 8),
    docType: parsed.docType,
    settings: parsed.settings,
    colorKeys: cls.color,
    structural: cls.structural,
    unknownKeys: cls.unknown,
    warnings,
    usable: parsed.docType === 'preset' || parsed.docType === 'settings-only',
    isDemo: /demo/i.test(fileName || '') || /DEMO/.test(parsed.name || ''),
    content: buf.toString('utf8'), // küçük metin dosyası; görüntü değil
    addedAt: nowIso(),
  };
  app.db.presets[id] = rec;
  app.save();
  return rec;
}

/**
 * Renk odaklı kopya: yalnız dokümante edilmiş yapısal anahtarları çıkarır ve YENİ ad/sürüm verir.
 * Aynı preset olarak sunulmaz ("— renk odaklı" eki ve yeni özet).
 */
export function colorOnlyVariant(app, presetId) {
  const p = app.db.presets[presetId];
  if (!p) throw new UserError('Preset bulunamadı', 404);
  const remove = new Set(Object.values(p.structural).flatMap((g) => g.keys));
  if (!remove.size) throw new UserError('Bu presette yapısal ayar yok');
  let text = p.content;
  for (const k of remove) {
    text = text.replace(new RegExp(`\\s+crs:${k}="[^"]*"`, 'g'), '');
    text = text.replace(new RegExp(`<crs:${k}>[\\s\\S]*?<\\/crs:${k}>`, 'g'), '');
  }
  text = text.replace(/(<crs:Name>\s*<rdf:Alt>\s*<rdf:li[^>]*>)([^<]*)/, (_, a, n) => `${a}${n} — renk odaklı`);
  return addPreset(app, { fileName: p.fileName.replace(/\.xmp$/i, '') + '_renk-odakli.xmp', content: text });
}
