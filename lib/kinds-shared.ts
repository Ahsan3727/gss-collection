export const KIND_SIZE_MODES = ['ring-chart', 'fixed', 'list'] as const;

export type KindSizeMode = (typeof KIND_SIZE_MODES)[number];

export const KIND_LIMITS = {
  nameMin: 2,
  nameMax: 40,
  slugMin: 2,
  slugMax: 40,
  cardLabelMax: 60,
  detailLabelMax: 80,
  detailNoteMax: 200,
  fixedSizeMax: 12,
  sizeTokenMax: 12,
  maxSizes: 20,
} as const;

export const RESERVED_KIND_SLUGS = new Set(['all']);

export const DEFAULT_KIND_SLUGS = ['ring', 'bracelet', 'stone'] as const;

export const DEFAULT_RING_PRESET_FALLBACK = ['5', '6', '7'];

export interface ProductKindInfo {
  name: string;
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sizeMode: KindSizeMode;
}

export interface KindRecord {
  _id?: string;
  slug: string;
  name: string;
  sizeMode: KindSizeMode;
  fixedSize: string;
  sizes: string[];
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sortOrder: number;
  active: boolean;
  system: boolean;
  productCount?: number;
  categoryCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface KindOption {
  slug: string;
  name: string;
  sizeMode: KindSizeMode;
  fixedSize?: string;
  sizes?: string[];
  active?: boolean;
}

export const DEFAULT_KINDS: KindRecord[] = [
  {
    slug: 'ring',
    name: 'Ring',
    sizeMode: 'ring-chart',
    fixedSize: '',
    sizes: [],
    cardLabel: '925 Sterling Silver',
    detailLabel: 'Handcrafted 925 Sterling Silver Ring',
    detailNote: '',
    sortOrder: 1,
    active: true,
    system: true,
  },
  {
    slug: 'bracelet',
    name: 'Bracelet',
    sizeMode: 'fixed',
    fixedSize: 'adj',
    sizes: [],
    cardLabel: 'Natural Stone Bracelet',
    detailLabel: 'Natural Stone Bead Bracelet',
    detailNote: 'Adjustable durable cord designed to fit wrists comfortably (16 cm – 20 cm).',
    sortOrder: 2,
    active: true,
    system: true,
  },
  {
    slug: 'stone',
    name: 'Loose stone',
    sizeMode: 'fixed',
    fixedSize: 'one',
    sizes: [],
    cardLabel: 'Natural Gemstone · Untreated',
    detailLabel: 'Natural Untreated Mineral Specimen',
    detailNote: 'Type: Untreated natural mineral specimen (single piece)',
    sortOrder: 3,
    active: true,
    system: true,
  },
];

const DEFAULT_KIND_MAP = new Map<string, KindRecord>(DEFAULT_KINDS.map((k) => [k.slug, k]));

export function slugifyKind(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, KIND_LIMITS.slugMax);
}

export function normalizeSizeToken(value: string): string {
  return value.toLowerCase().trim().replace(/\s+/g, '');
}

export function formatSizeTokenLabel(size: string): string {
  const lower = size.trim().toLowerCase();
  if (lower === 'adj') return 'Adjustable';
  if (lower === 'one') return 'Single';
  return size;
}

export function inferKindSlug(product: { kind?: string; cat?: string }): string {
  const clean = typeof product.kind === 'string' ? product.kind.trim().toLowerCase() : '';
  if (clean) return clean;
  const catClean = typeof product.cat === 'string' ? product.cat.trim().toLowerCase() : '';
  return catClean === 'gems' ? 'stone' : 'ring';
}

export function matchesHomeKindFilter(
  product: { kind?: string },
  filter: string
): boolean {
  const cleanFilter = (filter || 'all').trim().toLowerCase();
  if (cleanFilter === 'all') return true;
  if (cleanFilter === 'ring') return !product.kind || product.kind === 'ring';
  return product.kind === cleanFilter;
}

export function toProductKindInfo(
  kind: Pick<KindRecord, 'name' | 'cardLabel' | 'detailLabel' | 'detailNote' | 'sizeMode'>
): ProductKindInfo {
  const cardLabel = kind.cardLabel?.trim() || kind.name;
  return {
    name: kind.name,
    cardLabel,
    detailLabel: kind.detailLabel?.trim() || cardLabel,
    detailNote: kind.detailNote?.trim() || '',
    sizeMode: kind.sizeMode,
  };
}

export function resolveKindInfo(product: {
  kindInfo?: ProductKindInfo;
  kind?: string;
  cat?: string;
}): ProductKindInfo {
  if (product.kindInfo) return product.kindInfo;
  const slug = inferKindSlug(product);
  const builtin = DEFAULT_KIND_MAP.get(slug);
  if (builtin) return toProductKindInfo(builtin);
  const title = slug.charAt(0).toUpperCase() + slug.slice(1);
  return {
    name: title,
    cardLabel: '925 Sterling Silver',
    detailLabel: title,
    detailNote: '',
    sizeMode: 'fixed',
  };
}

export function attachKindInfo<
  T extends { kind?: string; cat?: string; kindInfo?: ProductKindInfo },
>(products: T[], kinds: KindRecord[]): (T & { kindInfo: ProductKindInfo })[] {
  if (products.length === 0) return [];
  const bySlug = new Map<string, ProductKindInfo>();
  for (const kind of kinds) {
    bySlug.set(kind.slug.toLowerCase(), toProductKindInfo(kind));
  }
  return products.map((product) => {
    const slug = inferKindSlug(product);
    const kindInfo = bySlug.get(slug) || resolveKindInfo(product);
    return { ...product, kindInfo };
  });
}

export function presetSizesForKind(
  kind: Pick<KindOption, 'sizeMode' | 'fixedSize' | 'sizes'> | undefined,
  ringPreset: string[]
): string[] {
  if (!kind || kind.sizeMode === 'ring-chart') {
    return ringPreset.length > 0 ? [...ringPreset] : [...DEFAULT_RING_PRESET_FALLBACK];
  }
  if (kind.sizeMode === 'list') {
    return kind.sizes && kind.sizes.length > 0 ? [...kind.sizes] : ['one'];
  }
  return [kind.fixedSize?.trim() || 'one'];
}
