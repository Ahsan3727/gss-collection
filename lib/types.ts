import { z } from 'zod';
import { DEAL_DISCOUNT_TYPES, DEAL_MODES } from '@/lib/deals-shared';
import { DEFAULT_KIND_SLUGS, KIND_SIZE_MODES } from '@/lib/kinds-shared';

export type {
  ActiveDailyDeal,
  DealBadgeInfo,
  DealDiscountType,
  DealMode,
  DealRecord,
  DealStatus,
} from '@/lib/deals-shared';
export type { KindOption, KindRecord, KindSizeMode, ProductKindInfo } from '@/lib/kinds-shared';

export const DEFAULT_CATEGORY_SLUGS = ['ladies', 'gents', 'gems'] as const;
export const PRODUCT_CATEGORIES = DEFAULT_CATEGORY_SLUGS;
export const CATEGORY_TARGET_TYPES = ['collection', 'page'] as const;
export const PRODUCT_KINDS = DEFAULT_KIND_SLUGS;
export const HOME_KIND_FILTERS = ['all', ...DEFAULT_KIND_SLUGS] as const;
export const PRODUCT_STATUSES = ['active', 'draft', 'archived'] as const;
export const PAY_METHODS = ['cod', 'bank'] as const;
export const PAY_STATUSES = ['pending', 'paid', 'refunded'] as const;
export const FULFIL_STATUSES = [
  'unfulfilled',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
] as const;
export const DISCOUNT_TYPES = ['pct', 'fixed', 'ship'] as const;

export type ProductCategory = string;
export type CategoryTargetType = (typeof CATEGORY_TARGET_TYPES)[number];
export type ProductKind = string;
export type HomeKindFilter = string;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type PayMethod = (typeof PAY_METHODS)[number];
export type PayStatus = (typeof PAY_STATUSES)[number];
export type FulfilStatus = (typeof FULFIL_STATUSES)[number];
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const ProductVariantSchema = z.object({
  sku: z.string(),
  stone: z.string(),
  size: z.string(),
  price: z.number().nonnegative(),
  compareAt: z.number().positive().optional(),
  stock: z.number().int().nonnegative(),
});

export type ProductVariant = z.infer<typeof ProductVariantSchema>;

export const ProductKindInfoSchema = z.object({
  name: z.string(),
  cardLabel: z.string(),
  detailLabel: z.string(),
  detailNote: z.string(),
  sizeMode: z.enum(KIND_SIZE_MODES),
});

export const DealBadgeInfoSchema = z.object({
  dealId: z.string(),
  title: z.string(),
  badgeLabel: z.string(),
  discountType: z.enum(DEAL_DISCOUNT_TYPES),
  discountValue: z.number(),
  endsAt: z.string(),
  mode: z.enum(DEAL_MODES),
  maxClaims: z.number(),
  claimedQty: z.number(),
  remainingClaims: z.number().optional(),
  allowPromoStacking: z.boolean(),
  showInAnnouncement: z.boolean(),
});

export const ProductRecordSchema = z.object({
  _id: z.string().optional(),
  id: z.string(),
  handle: z.string(),
  title: z.string(),
  setting: z.string(),
  family: z.string().optional(),
  band: z.string().optional(),
  cat: z.string().min(1),
  kind: z.string().optional(),
  kindInfo: ProductKindInfoSchema.optional(),
  dealInfo: DealBadgeInfoSchema.optional(),
  aud: z.enum(['women', 'men', 'unisex']).optional(),
  stones: z.array(z.string()),
  base: z.number(),
  stoneDeltas: z.record(z.number()).optional(),
  compareAt: z.number().optional(),
  sizes: z.array(z.string()),
  variants: z.array(ProductVariantSchema).optional(),
  inventory: z.record(z.number()).optional(),
  tags: z.array(z.string()).optional(),
  photos: z.array(z.string()).optional(),
  desc: z.string().optional(),
  weight: z.number().optional(),
  width: z.number().optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  sold: z.number().optional(),
  createdAt: z.string().optional(),
});

export type ProductRecord = z.infer<typeof ProductRecordSchema>;

export const CartItemSchema = z.object({
  productId: z.string().min(1),
  handle: z.string().min(1),
  title: z.string().min(1),
  stone: z.string().min(1),
  size: z.string().min(1),
  price: z.number().nonnegative(),
  regularPrice: z.number().nonnegative().optional(),
  isDeal: z.boolean().optional(),
  photo: z.string().optional(),
  qty: z.number().int().min(1).max(10),
  maxStock: z.number().int().nonnegative().optional(),
  sku: z.string().optional(),
});

export type CartItem = z.infer<typeof CartItemSchema>;

export const OrderItemSchema = z.object({
  productId: z.string(),
  sku: z.string().optional(),
  handle: z.string(),
  title: z.string(),
  stone: z.string(),
  size: z.string(),
  qty: z.number().int().min(1),
  price: z.number().nonnegative(),
  photo: z.string().optional(),
});

export type OrderItemRecord = z.infer<typeof OrderItemSchema>;

export const OrderRecordSchema = z.object({
  _id: z.string().optional(),
  orderNo: z.string(),
  items: z.array(OrderItemSchema),
  subtotal: z.number(),
  discount: z.number(),
  discountCode: z.string().optional(),
  shipping: z.number(),
  shippingLabel: z.string(),
  total: z.number(),
  payMethod: z.enum(PAY_METHODS),
  payStatus: z.enum(PAY_STATUSES),
  fulfil: z.enum(FULFIL_STATUSES),
  tracking: z
    .object({
      carrier: z.string().optional(),
      number: z.string().optional(),
    })
    .optional(),
  contact: z.object({
    email: z.string(),
    phone: z.string(),
  }),
  address: z.object({
    name: z.string(),
    line1: z.string(),
    line2: z.string().optional(),
    city: z.string(),
    state: z.string().optional(),
    zip: z.string().optional(),
    country: z.string(),
  }),
  note: z.string().optional(),
  timeline: z.array(z.object({ at: z.string(), text: z.string() })).optional(),
  adminNotes: z.array(z.object({ at: z.string(), text: z.string() })).optional(),
  restocked: z.boolean().optional(),
  createdAt: z.string(),
});

export type OrderRecord = z.infer<typeof OrderRecordSchema>;

export const ShippingMethodSchema = z.object({
  id: z.string(),
  label: z.string(),
  eta: z.string(),
  price: z.number().nonnegative(),
});

export type ShippingMethod = z.infer<typeof ShippingMethodSchema>;

export const HERO_LIMITS = {
  eyebrowMax: 80,
  headlineMin: 3,
  headlineMax: 120,
  descriptionMax: 320,
  imageAltMax: 140,
  linkHrefMax: 160,
} as const;

export function isSafeStoreImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return trimmed.startsWith('https://res.cloudinary.com/');
}

export const isSafeHeroImageUrl = isSafeStoreImageUrl;

export function isSafeHeroLinkHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed === '') return true;
  return trimmed.startsWith('/') && !trimmed.startsWith('//');
}

export const PageImageSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Image URL is required')
    .max(500)
    .refine((val) => isSafeStoreImageUrl(val) && val !== '', 'Page images must use Cloudinary or a local / path'),
  caption: z.string().trim().max(140).optional(),
});

export type PageImage = z.infer<typeof PageImageSchema>;

export const RING_SIZE_LIMITS = {
  sizeMax: 16,
  noteMax: 80,
  fitTipMax: 300,
  maxEntriesPerChart: 20,
} as const;

export const RingSizeEntrySchema = z.object({
  size: z
    .string()
    .trim()
    .min(1, 'Size label is required')
    .max(RING_SIZE_LIMITS.sizeMax, `Size label must be ${RING_SIZE_LIMITS.sizeMax} characters or fewer`)
    .regex(/^[a-zA-Z0-9.+-]+$/, 'Size label may only contain letters, numbers, dots, + or -'),
  note: z.string().trim().max(RING_SIZE_LIMITS.noteMax).optional(),
});

export type RingSizeEntry = z.infer<typeof RingSizeEntrySchema>;

function hasUniqueSizes(entries: RingSizeEntry[]): boolean {
  const seen = new Set<string>();
  for (const item of entries) {
    const key = item.size.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export const RingSizesConfigSchema = z.object({
  ladies: z
    .array(RingSizeEntrySchema)
    .min(1, 'Add at least one size for Ladies Rings')
    .max(RING_SIZE_LIMITS.maxEntriesPerChart)
    .refine(hasUniqueSizes, 'Ladies ring sizes must be unique'),
  gents: z
    .array(RingSizeEntrySchema)
    .min(1, 'Add at least one size for Gents Rings')
    .max(RING_SIZE_LIMITS.maxEntriesPerChart)
    .refine(hasUniqueSizes, 'Gents ring sizes must be unique'),
  fitTip: z.string().trim().max(RING_SIZE_LIMITS.fitTipMax),
});

export type RingSizesConfig = z.infer<typeof RingSizesConfigSchema>;

export const DEFAULT_RING_SIZES: RingSizesConfig = {
  ladies: [
    { size: '5', note: '' },
    { size: '6', note: '' },
    { size: '7', note: '' },
    { size: '8', note: '' },
    { size: '9', note: '' },
  ],
  gents: [
    { size: '7', note: '' },
    { size: '8', note: '' },
    { size: '9', note: '' },
    { size: '10', note: '' },
    { size: '11', note: '' },
    { size: '12', note: '' },
  ],
  fitTip: 'If you fall between sizes, we recommend selecting the larger size for wider bands.',
};

export const HeroSettingsSchema = z.object({
  eyebrow: z.string().trim().max(HERO_LIMITS.eyebrowMax),
  headline: z
    .string()
    .trim()
    .min(HERO_LIMITS.headlineMin, `Headline must be at least ${HERO_LIMITS.headlineMin} characters`)
    .max(HERO_LIMITS.headlineMax, `Headline must be ${HERO_LIMITS.headlineMax} characters or fewer`),
  description: z
    .string()
    .trim()
    .max(HERO_LIMITS.descriptionMax, `Description must be ${HERO_LIMITS.descriptionMax} characters or fewer`),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isSafeHeroImageUrl, 'Hero image must be uploaded via Cloudinary or use a local /images/ path'),
  imageAlt: z.string().trim().max(HERO_LIMITS.imageAltMax).optional(),
  linkHref: z
    .string()
    .trim()
    .max(HERO_LIMITS.linkHrefMax)
    .refine(isSafeHeroLinkHref, 'Hero link must be a relative storefront path starting with /')
    .optional(),
  price: z.number().finite().min(0).max(10000000).optional(),
});

export type HeroSettings = z.infer<typeof HeroSettingsSchema>;

export const DEFAULT_HERO: HeroSettings = {
  eyebrow: 'Handcrafted in 925 Sterling Silver',
  headline: 'Natural untreated gemstones, set for a lifetime.',
  description:
    'Individually crafted with hallmarked silver and earth-mined stones. From bold signets to delicate solitaires.',
  imageUrl: '',
  imageAlt: '',
  linkHref: '/collections/all',
  price: 0,
};

export const SOCIAL_PLATFORM_HOSTS = {
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'],
  instagram: ['instagram.com', 'www.instagram.com', 'instagr.am'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'www.fb.com'],
} as const;

export type SocialPlatform = keyof typeof SOCIAL_PLATFORM_HOSTS;

const SOCIAL_HANDLE_RE = /^@?[a-zA-Z0-9._-]{1,80}$/;

/**
 * Normalizes a full URL, protocol-less link (`vt.tiktok.com/...`), or `@handle`
 * into an explicit `https://` platform URL while rejecting unsafe or off-platform URLs.
 */
export function normalizeSocialUrl(raw: string, platform: SocialPlatform): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }

  if (SOCIAL_HANDLE_RE.test(trimmed) && !trimmed.includes('/')) {
    const clean = trimmed.replace(/^@+/, '');
    if (!clean) return null;
    if (platform === 'tiktok') return `https://www.tiktok.com/@${clean}`;
    if (platform === 'instagram') return `https://www.instagram.com/${clean}/`;
    return `https://www.facebook.com/${clean}`;
  }

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/+/, '')}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowedHosts: readonly string[] = SOCIAL_PLATFORM_HOSTS[platform];
    if (!allowedHosts.includes(host)) return null;
    return `https://${parsed.host}${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function socialFieldSchema(platform: SocialPlatform, label: string) {
  return z
    .string()
    .trim()
    .max(300, `${label} link must be 300 characters or fewer`)
    .transform((val, ctx) => {
      const normalized = normalizeSocialUrl(val, platform);
      if (normalized === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Enter a valid ${label} URL or @handle`,
        });
        return z.NEVER;
      }
      return normalized;
    });
}

export const SocialLinksSchema = z.object({
  tiktok: socialFieldSchema('tiktok', 'TikTok'),
  instagram: socialFieldSchema('instagram', 'Instagram'),
  facebook: socialFieldSchema('facebook', 'Facebook'),
});

export type SocialLinks = z.infer<typeof SocialLinksSchema>;

export const DEFAULT_SOCIAL: SocialLinks = {
  tiktok: 'https://vt.tiktok.com/ZSsUUhYPp/',
  instagram: '',
  facebook: '',
};

export const StoreSettingsSchema = z.object({
  storeName: z.string(),
  tagline: z.string(),
  baseCurrency: z.string(),
  freeShippingFrom: z.number().nonnegative(),
  shipping: z.object({
    pk: z.array(ShippingMethodSchema),
    intl: z.array(ShippingMethodSchema),
  }),
  announcements: z.array(z.string()),
  contact: z.object({
    email: z.string(),
    phone: z.string(),
    hours: z.string(),
    address: z.string(),
  }),
  social: SocialLinksSchema.optional(),
  bank: z.object({
    bankName: z.string(),
    accountTitle: z.string(),
    accountNumber: z.string(),
  }),
  hero: HeroSettingsSchema.optional(),
  ringSizes: RingSizesConfigSchema.optional(),
  spotlightId: z.string().optional(),
  moderateReviews: z.boolean(),
});

export type StoreSettingsData = z.infer<typeof StoreSettingsSchema>;

export const DiscountRecordSchema = z.object({
  _id: z.string(),
  code: z.string(),
  type: z.enum(DISCOUNT_TYPES),
  value: z.number(),
  minOrder: z.number(),
  active: z.boolean(),
  uses: z.number(),
  limit: z.number(),
  createdAt: z.string().optional(),
});

export type DiscountRecord = z.infer<typeof DiscountRecordSchema>;

export const MessageRecordSchema = z.object({
  _id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().optional(),
  message: z.string(),
  read: z.boolean(),
  createdAt: z.string(),
});

export type MessageRecord = z.infer<typeof MessageRecordSchema>;

export interface CustomerSummaryRecord {
  _id: string;
  name: string;
  phone: string;
  city: string;
  orderCount: number;
  totalSpent: number;
  lastOrderDate: string;
}

export interface ReviewRecord {
  _id: string;
  productId: string;
  name: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt: string;
}

export interface PageRecord {
  slug: string;
  title: string;
  body: string;
  metaDesc?: string;
  images?: PageImage[];
  updatedAt?: string;
}

export interface CategoryRecord {
  _id?: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  targetType?: CategoryTargetType;
  pageSlug?: string;
  defaultKind: ProductKind;
  homeKindFilter: HomeKindFilter;
  sortOrder: number;
  showInNav: boolean;
  showOnHome: boolean;
  active: boolean;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export function getCategoryHref(cat: {
  slug: string;
  targetType?: CategoryTargetType;
  pageSlug?: string;
}): string {
  if (cat.targetType === 'page' && cat.pageSlug) {
    return `/pages/${cat.pageSlug}`;
  }
  return `/collections/${cat.slug}`;
}

export interface HomeCategoryShowcase {
  handle: string;
  title: string;
  subtitle: string;
  href: string;
  totalCount: number;
  products: ProductRecord[];
  collagePhotos: string[];
}
