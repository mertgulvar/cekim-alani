// Hazır proje şablonları. Sabit logo, sabit metin veya önceden tanımlanmış kişi içermez.
import { newId, nowIso } from './util.js';

export const DEFAULT_VIDEO_CATEGORIES = ['Açılış', 'Oyun anı', 'Tepki', 'B-roll', 'Alıntı', 'Kapanış', 'Kapak karesi'];

export const BUILTIN_TEMPLATES = [
  {
    key: 'mac-gunu',
    name: 'Maç Günü',
    type: 'Maç günü',
    naming: { pattern: 'event_seq', eventCode: 'FB_MAC', separator: '_', ascii: false, seqPad: 2, carouselPrefix: true, customTemplate: '' },
    jpegQuality: 92,
    targets: { feed: 20, carousel: 0, story: 3, cover: 1 },
    colorMode: 'crop_only',
    defaultPresetId: null,
    guides: { safeArea: true, profileGrid: true, center45: true, center34: false },
    videoCategories: DEFAULT_VIDEO_CATEGORIES,
    sourcePath: '',
    tasks: ['Medyayı içe al', '20 kare seç', 'Feed kadrajlarını onayla', 'Story karelerini seç', 'ZIP teslim paketini al', 'Teslim mesajını gönder'],
  },
  {
    key: 'alcak-tekme',
    name: 'Alçak Tekme Röportaj',
    type: 'Röportaj',
    naming: { pattern: 'custom', eventCode: 'ALCAK_TEKME', separator: '_', ascii: false, seqPad: 2, carouselPrefix: false, customTemplate: '{ETKINLIK}_{FORMAT}_{SIRA}' },
    jpegQuality: 92,
    targets: { feed: 0, carousel: 0, story: 0, cover: 1 },
    colorMode: 'crop_only',
    defaultPresetId: null,
    guides: { safeArea: true, profileGrid: true, center45: true, center34: true },
    videoCategories: DEFAULT_VIDEO_CATEGORIES,
    sourcePath: '',
    tasks: ['Röportaj kliplerini bağla', 'Alıntı zamanlarını işaretle', 'Kapak karesi seç', 'Dikey kurgu listesini çıkar'],
  },
  {
    key: 'konser',
    name: 'Konser',
    type: 'Konser',
    naming: { pattern: 'date_event_seq', eventCode: 'KONSER', separator: '_', ascii: false, seqPad: 2, carouselPrefix: true, customTemplate: '' },
    jpegQuality: 92,
    targets: { feed: 12, carousel: 0, story: 0, cover: 1 },
    colorMode: 'crop_only',
    defaultPresetId: null,
    guides: { safeArea: true, profileGrid: false, center45: true, center34: false },
    videoCategories: DEFAULT_VIDEO_CATEGORIES,
    sourcePath: '',
    tasks: ['Orijinalleri arşivle', 'Setlerden kare seç', 'XMP renk önizle', '9:16 kapak hazırla'],
  },
];

export function ensureTemplates(db) {
  for (const t of BUILTIN_TEMPLATES) {
    const exists = Object.values(db.templates).some((x) => x.builtinKey === t.key);
    if (!exists) {
      const id = newId('tpl_');
      db.templates[id] = { id, builtinKey: t.key, builtIn: true, createdAt: nowIso(), ...structuredClone(t) };
      delete db.templates[id].key;
    }
  }
}

/** Projeden şablon kaydet: yalnız ayarlar kopyalanır; medya, kişi onayı ve teslim notu taşınmaz. */
export function templateFromProject(p, name) {
  return {
    id: newId('tpl_'),
    builtIn: false,
    createdAt: nowIso(),
    name,
    type: p.type,
    naming: structuredClone(p.naming),
    jpegQuality: p.jpegQuality,
    targets: structuredClone(p.targets),
    colorMode: p.colorMode,
    defaultPresetId: p.presetId || null,
    guides: structuredClone(p.guides),
    videoCategories: [...(p.videoCategories || DEFAULT_VIDEO_CATEGORIES)],
    sourcePath: p.sourcePaths?.[0] || '',
    tasks: [],
  };
}
