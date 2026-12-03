import {
  KIND_LIMITS,
  KIND_SIZE_MODES,
  RESERVED_KIND_SLUGS,
  slugifyKind,
  type KindSizeMode,
} from '@/lib/kinds-shared';

export { KIND_LIMITS, KIND_SIZE_MODES, slugifyKind, type KindSizeMode };

export interface KindWriteInput {
  name: string;
  slug: string;
  sizeMode: KindSizeMode;
  fixedSize: string;
  sizes: string[];
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sortOrder: number;
  active: boolean;
}

const SIZE_TOKEN_RE = /^[a-zA-Z0-9-]+$/;

function parseSizeList(raw: unknown): { tokens: string[] } | { error: string } {
  const parts = Array.isArray(raw)
    ? raw.map((item) => String(item).trim())
    : typeof raw === 'string'
      ? raw.split(',').map((item) => item.trim())
      : [];

  const tokens: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    if (part.length > KIND_LIMITS.sizeTokenMax) {
      return {
        error: `Each size label must be ${KIND_LIMITS.sizeTokenMax} characters or fewer.`,
      };
    }
    if (!SIZE_TOKEN_RE.test(part)) {
      return {
        error: 'Size labels may only use letters, numbers, and hyphens (no spaces or dots).',
      };
    }
    const lower = part.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      tokens.push(lower);
    }
  }

  if (tokens.length === 0) {
    return { error: 'Enter at least one size (for example: 16, 18, 20).' };
  }
  if (tokens.length > KIND_LIMITS.maxSizes) {
    return { error: `List at most ${KIND_LIMITS.maxSizes} sizes.` };
  }
  return { tokens };
}

export function parseKindWrite(body: unknown): { data: KindWriteInput } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Kind details are required.' };
  }

  const input = body as Record<string, unknown>;
  const name = String(input.name || '').trim();
  const slug = slugifyKind(String(input.slug || name));
  const sizeMode = String(input.sizeMode || 'fixed').trim();
  const rawFixedSize = String(input.fixedSize || '').trim();
  const cardLabel = String(input.cardLabel ?? '').trim();
  const detailLabel = String(input.detailLabel ?? '').trim();
  const detailNote = String(input.detailNote ?? '').trim();
  const rawSort = input.sortOrder === undefined || input.sortOrder === '' ? 0 : Number(input.sortOrder);

  if (name.length < KIND_LIMITS.nameMin) {
    return { error: `Kind name must be at least ${KIND_LIMITS.nameMin} characters.` };
  }
  if (name.length > KIND_LIMITS.nameMax) {
    return { error: `Kind name must be ${KIND_LIMITS.nameMax} characters or fewer.` };
  }
  if (slug.length < KIND_LIMITS.slugMin || !/^[a-z0-9-]+$/.test(slug)) {
    return {
      error: 'Kind identifier must be at least 2 lowercase letters, numbers, or hyphens.',
    };
  }
  if (RESERVED_KIND_SLUGS.has(slug)) {
    return { error: `"${slug}" is reserved for category filters. Choose another identifier.` };
  }
  if (!KIND_SIZE_MODES.includes(sizeMode as KindSizeMode)) {
    return { error: 'Sizing mode must be ring-chart, fixed, or list.' };
  }

  const mode = sizeMode as KindSizeMode;
  let fixedSize = '';
  let sizes: string[] = [];

  if (mode === 'fixed') {
    if (!rawFixedSize) {
      return { error: 'Fixed size label is required (for example: adj or one).' };
    }
    if (rawFixedSize.length > KIND_LIMITS.fixedSizeMax || !SIZE_TOKEN_RE.test(rawFixedSize)) {
      return {
        error: `Fixed size must be 1–${KIND_LIMITS.fixedSizeMax} letters, numbers, or hyphens (no spaces or dots).`,
      };
    }
    fixedSize = rawFixedSize.toLowerCase();
  } else if (mode === 'list') {
    const parsedSizes = parseSizeList(input.sizes);
    if ('error' in parsedSizes) return { error: parsedSizes.error };
    sizes = parsedSizes.tokens;
  }

  if (cardLabel.length > KIND_LIMITS.cardLabelMax) {
    return { error: `Card label must be ${KIND_LIMITS.cardLabelMax} characters or fewer.` };
  }
  if (detailLabel.length > KIND_LIMITS.detailLabelMax) {
    return { error: `Product page label must be ${KIND_LIMITS.detailLabelMax} characters or fewer.` };
  }
  if (detailNote.length > KIND_LIMITS.detailNoteMax) {
    return { error: `Details note must be ${KIND_LIMITS.detailNoteMax} characters or fewer.` };
  }
  if (!Number.isFinite(rawSort)) {
    return { error: 'Sort order must be a valid number.' };
  }

  return {
    data: {
      name,
      slug,
      sizeMode: mode,
      fixedSize,
      sizes,
      cardLabel: cardLabel || name,
      detailLabel,
      detailNote,
      sortOrder: Math.max(-999, Math.min(999, Math.round(rawSort))),
      active: input.active === undefined ? true : Boolean(input.active),
    },
  };
}
