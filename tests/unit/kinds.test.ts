import { describe, expect, it } from 'vitest';
import {
  attachKindInfo,
  DEFAULT_KINDS,
  DEFAULT_KIND_SLUGS,
  formatSizeTokenLabel,
  inferKindSlug,
  matchesHomeKindFilter,
  normalizeSizeToken,
  presetSizesForKind,
  resolveKindInfo,
  slugifyKind,
} from '@/lib/kinds-shared';
import { parseKindWrite } from '@/lib/kind-write';
import { parseCategoryWrite } from '@/lib/category-write';
import { parseProductWrite } from '@/lib/product-write';
import { PRODUCT_KINDS } from '@/lib/types';

describe('Product Kinds shared helpers & validators', () => {
  it('keeps PRODUCT_KINDS aligned with DEFAULT_KIND_SLUGS', () => {
    expect(PRODUCT_KINDS).toEqual(DEFAULT_KIND_SLUGS);
    expect(slugifyKind('Silver Necklace & Chain!')).toBe('silver-necklace-chain');
    expect(normalizeSizeToken(' ADJ ')).toBe('adj');
    expect(formatSizeTokenLabel('adj')).toBe('Adjustable');
    expect(formatSizeTokenLabel('one')).toBe('Single');
    expect(formatSizeTokenLabel('18')).toBe('18');
  });

  it('validates parseKindWrite across ring-chart, fixed, list modes and error paths', () => {
    expect('error' in parseKindWrite(null)).toBe(true);
    expect('error' in parseKindWrite({ name: 'A' })).toBe(true);
    expect('error' in parseKindWrite({ name: 'All', slug: 'all', sizeMode: 'fixed', fixedSize: 'one' })).toBe(true);
    expect('error' in parseKindWrite({ name: 'Bad', slug: 'a', sizeMode: 'fixed', fixedSize: 'one' })).toBe(true);
    expect('error' in parseKindWrite({ name: 'Bad', slug: 'bad', sizeMode: 'unknown' })).toBe(true);

    // Fixed mode rules
    expect('error' in parseKindWrite({ name: 'Pin', slug: 'pin', sizeMode: 'fixed', fixedSize: '' })).toBe(true);
    expect(
      'error' in parseKindWrite({ name: 'Pin', slug: 'pin', sizeMode: 'fixed', fixedSize: '5.5' })
    ).toBe(true);
    const validFixed = parseKindWrite({
      name: 'Brooch',
      sizeMode: 'fixed',
      fixedSize: ' One ',
      detailNote: 'Fits coat lapels.',
      sortOrder: 4.6,
    });
    expect('data' in validFixed).toBe(true);
    if ('data' in validFixed) {
      expect(validFixed.data.slug).toBe('brooch');
      expect(validFixed.data.fixedSize).toBe('one');
      expect(validFixed.data.sizes).toEqual([]);
      expect(validFixed.data.cardLabel).toBe('Brooch');
      expect(validFixed.data.sortOrder).toBe(5);
    }

    // List mode rules
    expect('error' in parseKindWrite({ name: 'Chain', slug: 'chain', sizeMode: 'list', sizes: '' })).toBe(true);
    expect(
      'error' in parseKindWrite({ name: 'Chain', slug: 'chain', sizeMode: 'list', sizes: ['5.5'] })
    ).toBe(true);
    expect(
      'error' in
        parseKindWrite({ name: 'Chain', slug: 'chain', sizeMode: 'list', sizes: ['16', 'bad size'] })
    ).toBe(true);
    expect(
      'error' in
        parseKindWrite({ name: 'Chain', slug: 'chain', sizeMode: 'list', sizes: ['verylongsizetoken13'] })
    ).toBe(true);
    expect(
      'error' in
        parseKindWrite({
          name: 'Chain',
          slug: 'chain',
          sizeMode: 'list',
          sizes: Array.from({ length: 21 }, (_, idx) => `s${idx + 1}`),
        })
    ).toBe(true);

    const validList = parseKindWrite({
      name: 'Necklace',
      sizeMode: 'list',
      sizes: '16, 18, 16, 20',
      cardLabel: '925 Silver Chain',
      detailLabel: 'Handcrafted Silver Necklace',
    });
    expect('data' in validList).toBe(true);
    if ('data' in validList) {
      expect(validList.data.sizes).toEqual(['16', '18', '20']);
      expect(validList.data.fixedSize).toBe('');
      expect(validList.data.cardLabel).toBe('925 Silver Chain');
      expect(validList.data.detailLabel).toBe('Handcrafted Silver Necklace');
    }

    const validRing = parseKindWrite({
      name: 'Toe Ring',
      slug: 'toe-ring',
      sizeMode: 'ring-chart',
    });
    expect('data' in validRing).toBe(true);
    if ('data' in validRing) {
      expect(validRing.data.sizes).toEqual([]);
      expect(validRing.data.fixedSize).toBe('');
    }
  });

  it('supports custom validKinds on parseProductWrite and parseCategoryWrite', () => {
    const validProdBase = {
      title: 'Box Chain Necklace',
      handle: 'box-chain-necklace',
      cat: 'chains',
      kind: 'necklace',
      desc: 'Italian sterling silver chain.',
      base: 9500,
      stones: ['onyx'],
      sizes: ['18', '20'],
      photos: ['/images/chain.jpg'],
      status: 'active',
      stock: { 'onyx:18': 2, 'onyx:20': 1 },
    };

    expect('error' in parseProductWrite(validProdBase)).toBe(true);
    expect('data' in parseProductWrite(validProdBase, ['ring', 'necklace'])).toBe(true);

    const catPayload = {
      name: 'Chains',
      defaultKind: 'necklace',
      homeKindFilter: 'necklace',
    };
    expect('error' in parseCategoryWrite(catPayload)).toBe(true);
    expect('data' in parseCategoryWrite(catPayload, ['ring', 'necklace'])).toBe(true);
  });

  it('matches homepage filters, infers kind info, attaches metadata, and computes size presets', () => {
    expect(matchesHomeKindFilter({ kind: undefined }, 'all')).toBe(true);
    expect(matchesHomeKindFilter({ kind: undefined }, 'ring')).toBe(true);
    expect(matchesHomeKindFilter({ kind: 'bracelet' }, 'ring')).toBe(false);
    expect(matchesHomeKindFilter({ kind: 'necklace' }, 'necklace')).toBe(true);

    expect(inferKindSlug({ cat: 'gems' })).toBe('stone');
    expect(inferKindSlug({ cat: 'ladies' })).toBe('ring');
    expect(inferKindSlug({ cat: 'gems', kind: 'bracelet' })).toBe('bracelet');

    // Bracelet inside gems keeps bracelet label instead of gemstone mineral label
    expect(resolveKindInfo({ cat: 'gems', kind: 'bracelet' }).cardLabel).toBe('Natural Stone Bracelet');
    expect(resolveKindInfo({ kind: 'unknown-piece' }).sizeMode).toBe('fixed');

    const enriched = attachKindInfo(
      [{ handle: 'a', kind: 'necklace', cat: 'chains' }],
      [
        ...DEFAULT_KINDS,
        {
          slug: 'necklace',
          name: 'Necklace',
          sizeMode: 'list',
          fixedSize: '',
          sizes: ['18', '20'],
          cardLabel: '925 Silver Necklace',
          detailLabel: '',
          detailNote: '',
          sortOrder: 4,
          active: true,
          system: false,
        },
      ]
    );
    expect(enriched[0].kindInfo).toEqual({
      name: 'Necklace',
      cardLabel: '925 Silver Necklace',
      detailLabel: '925 Silver Necklace',
      detailNote: '',
      sizeMode: 'list',
    });

    expect(presetSizesForKind(DEFAULT_KINDS[0], ['6', '7'])).toEqual(['6', '7']);
    expect(presetSizesForKind(DEFAULT_KINDS[0], [])).toEqual(['5', '6', '7']);
    expect(presetSizesForKind(DEFAULT_KINDS[1], ['6'])).toEqual(['adj']);
    expect(
      presetSizesForKind({ sizeMode: 'list', sizes: ['16', '18'], fixedSize: '' }, ['6'])
    ).toEqual(['16', '18']);
  });
});
