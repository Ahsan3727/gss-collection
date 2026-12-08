import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryMongo } from '@/tests/helpers/memory-mongo';

const mockSessionState = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string; name: string; role?: string } },
}));

vi.mock('next-auth', () => ({
  default: vi.fn(),
  getServerSession: vi.fn(async () => mockSessionState.session),
}));

import { Product } from '@/lib/models/Product';
import { Category } from '@/lib/models/Category';
import { Discount } from '@/lib/models/Discount';
import { Message } from '@/lib/models/Message';
import { Page } from '@/lib/models/Page';
import { Review } from '@/lib/models/Review';
import { AdminUser } from '@/lib/models/AdminUser';
import { WebVital } from '@/lib/models/WebVital';
import { RateLimit } from '@/lib/models/RateLimit';
import { Settings } from '@/lib/models/Settings';
import { AuditLog } from '@/lib/models/AuditLog';

import { GET as listProducts, POST as createProduct } from '@/app/api/products/route';
import {
  GET as getProduct,
  PATCH as patchProduct,
  DELETE as archiveProduct,
} from '@/app/api/products/[id]/route';
import { PATCH as patchInventory } from '@/app/api/admin/inventory/route';
import { GET as listAdminReviews } from '@/app/api/admin/reviews/route';
import { POST as createDiscount } from '@/app/api/admin/discounts/route';
import {
  PATCH as patchDiscount,
  DELETE as deleteDiscount,
} from '@/app/api/admin/discounts/[id]/route';
import {
  GET as listInbox,
  DELETE as deleteInbox,
} from '@/app/api/admin/inbox/route';
import { GET as searchProducts } from '@/app/api/search/route';
import { GET as listPages, POST as createPage } from '@/app/api/admin/pages/route';
import { GET as getPage, PATCH as patchPage } from '@/app/api/admin/pages/[slug]/route';
import { GET as listCategories, POST as createCategory } from '@/app/api/admin/categories/route';
import {
  PATCH as patchCategory,
  DELETE as deleteCategory,
} from '@/app/api/admin/categories/[slug]/route';
import { PATCH as patchReview, DELETE as deleteReview } from '@/app/api/reviews/[id]/route';
import { PATCH as patchAdminSettings } from '@/app/api/admin/settings/route';
import { POST as changeAdminPassword } from '@/app/api/admin/password/route';
import { POST as postVitals } from '@/app/api/vitals/route';
import {
  getApprovedReviews,
  getCollectionProducts,
  getCollectionStoneFacets,
  getHomeCategoryShowcases,
  getHomeFeaturedProducts,
  getProductByHandle,
  getRelatedProducts,
  getStaticPageBySlug,
  isValidCollectionHandle,
} from '@/lib/catalogue';
import { getAdminDashboardData, getAdminNavCounts } from '@/lib/admin-dashboard';
import { authOptions } from '@/lib/auth';
import { DEFAULT_RING_SIZES, getStoreSettings, loadSettings } from '@/lib/settings';
import { buildVariantSku } from '@/lib/pricing';

let mongod: MongoMemoryServer;

function jsonReq(url: string, method: string, body?: unknown, ip = '10.10.0.1'): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

beforeAll(async () => {
  mongod = await createMemoryMongo();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.NEXTAUTH_SECRET = 'test-secret-minimum-sixteen-chars';
  process.env.ADMIN_EMAIL = 'admin@gsscollection.pk';
  process.env.ADMIN_PASSWORD = 'BootstrapPassword1!';
  process.env.CLOUDINARY_CLOUD_NAME = 'demo';
  process.env.CLOUDINARY_API_KEY = '123456';
  process.env.CLOUDINARY_API_SECRET = 'secret';

  global.mongooseCache = { conn: null, promise: null };
  await mongoose.connect(process.env.MONGODB_URI);
  global.mongooseCache = { conn: mongoose, promise: Promise.resolve(mongoose) };
});

afterAll(async () => {
  global.mongooseCache = { conn: null, promise: null };
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  mockSessionState.session = null;
  await Promise.all([
    Product.deleteMany({}),
    Category.deleteMany({}),
    Page.deleteMany({}),
    Review.deleteMany({}),
    AdminUser.deleteMany({}),
    WebVital.deleteMany({}),
    RateLimit.deleteMany({}),
    Settings.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

describe('Products, Inventory, Pages, Reviews, Vitals, Catalogue & Auth', () => {
  it('creates, updates, queries via catalogue, adjusts inventory, and archives products', async () => {
    expect(isValidCollectionHandle('all')).toBe(true);
    expect(isValidCollectionHandle('blue-sapphire')).toBe(true);
    expect(isValidCollectionHandle('garnet')).toBe(true);
    expect(isValidCollectionHandle('does-not-exist')).toBe(false);

    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    const validPayload = {
      title: 'Royal Garnet Solitaire',
      handle: 'royal-garnet-solitaire',
      cat: 'ladies',
      kind: 'ring',
      desc: 'Classic solitaire silver ring.',
      base: 9500,
      compareAt: 12000,
      stones: ['garnet'],
      sizes: ['6', '7'],
      photos: ['/images/products/crimson-halo-ring-0.jpg'],
      status: 'active',
      stock: { 'garnet:6': 4, 'garnet:7': 2 },
    };

    const badCreate = await createProduct(jsonReq('http://localhost/api/products', 'POST', { title: '' }));
    expect(badCreate.status).toBe(400);

    const createRes = await createProduct(jsonReq('http://localhost/api/products', 'POST', validPayload));
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const productId = createdJson.product.id;

    // Duplicate handle rejected
    const dupRes = await createProduct(jsonReq('http://localhost/api/products', 'POST', validPayload));
    expect(dupRes.status).toBe(409);

    // Public list & single fetch
    const listRes = await listProducts(new Request('http://localhost/api/products?cat=ladies&sort=price-asc'));
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).products).toHaveLength(1);

    const singleRes = await getProduct(new Request('http://localhost'), { params: Promise.resolve({ id: productId }) });
    expect(singleRes.status).toBe(200);

    // Catalogue SSR helpers
    const home = await getHomeFeaturedProducts();
    expect(home).toHaveLength(1);
    const colSale = await getCollectionProducts('sale', 'garnet', 'price-asc', 1, 12);
    expect(colSale.total).toBe(1);
    const colBest = await getCollectionProducts('best-sellers', undefined, 'best', 1, 12);
    expect(colBest.total).toBe(1);
    const byHandle = await getProductByHandle('royal-garnet-solitaire');
    expect(byHandle?.title).toBe('Royal Garnet Solitaire');
    const related = await getRelatedProducts('ladies', 'other-handle');
    expect(related).toHaveLength(1);
    expect(await getStoreSettings()).toBeTruthy();

    // Inventory PATCH
    const invRes = await patchInventory(
      jsonReq('http://localhost/api/admin/inventory', 'PATCH', {
        productId,
        sku: buildVariantSku('royal-garnet-solitaire', 'garnet', '7'),
        stone: 'garnet',
        size: '7',
        stock: 9,
      })
    );
    expect(invRes.status).toBe(200);
    expect((await invRes.json()).updatedStock).toBe(9);

    const invMissing = await patchInventory(
      jsonReq('http://localhost/api/admin/inventory', 'PATCH', {
        productId: 'nonexistent',
        stone: 'garnet',
        size: '7',
        stock: 1,
      })
    );
    expect(invMissing.status).toBe(404);

    // PATCH product into draft -> logged-out GET hides it with 404
    const patchRes = await patchProduct(
      jsonReq('http://localhost', 'PATCH', {
        ...validPayload,
        status: 'draft',
        handle: 'royal-garnet-draft',
      }),
      { params: Promise.resolve({ id: productId }) }
    );
    expect(patchRes.status).toBe(200);

    mockSessionState.session = null;
    const draftHidden = await getProduct(new Request('http://localhost'), { params: Promise.resolve({ id: productId }) });
    expect(draftHidden.status).toBe(404);

    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };
    const archiveRes = await archiveProduct(new Request('http://localhost'), { params: Promise.resolve({ id: productId }) });
    expect(archiveRes.status).toBe(200);
  });

  it('manages static CMS pages, review moderation, and Web Vitals reporting', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    const pBad = await createPage(jsonReq('http://localhost/api/admin/pages', 'POST', { title: 'Empty' }));
    expect(pBad.status).toBe(400);

    const pCreate = await createPage(
      jsonReq('http://localhost/api/admin/pages', 'POST', {
        slug: 'care-guide',
        title: 'Silver Care Guide',
        body: 'Polish softly with a lint-free silver cloth.',
        metaDesc: 'How to care for sterling silver.',
      })
    );
    expect(pCreate.status).toBe(201);

    const pDup = await createPage(
      jsonReq('http://localhost/api/admin/pages', 'POST', {
        slug: 'care-guide',
        title: 'Duplicate',
        body: 'Duplicate body',
      })
    );
    expect(pDup.status).toBe(409);

    const pList = await listPages();
    expect((await pList.json()).pages).toHaveLength(1);

    const pGet = await getPage(new Request('http://localhost'), { params: Promise.resolve({ slug: 'care-guide' }) });
    expect(pGet.status).toBe(200);

    const pPatch = await patchPage(
      jsonReq('http://localhost', 'PATCH', {
        slug: 'silver-care',
        title: 'Silver Care Guide Updated',
        body: 'Store in an airtight pouch away from humidity.',
      }),
      { params: Promise.resolve({ slug: 'care-guide' }) }
    );
    expect(pPatch.status).toBe(200);

    const staticLoaded = await getStaticPageBySlug('silver-care');
    expect(staticLoaded?.title).toBe('Silver Care Guide Updated');

    // Review approval & deletion
    const rev = await Review.create({
      productId: 'p1',
      name: 'Nadia',
      rating: 5,
      comment: 'Gorgeous setting!',
      approved: false,
    });
    expect(await getApprovedReviews('p1')).toHaveLength(0);

    const revApprove = await patchReview(jsonReq('http://localhost', 'PATCH', { approved: true }), {
      params: Promise.resolve({ id: rev._id.toString() }),
    });
    expect(revApprove.status).toBe(200);
    expect(await getApprovedReviews('p1')).toHaveLength(1);

    const revDelete = await deleteReview(new Request('http://localhost'), {
      params: Promise.resolve({ id: rev._id.toString() }),
    });
    expect(revDelete.status).toBe(200);

    // Web Vitals collector
    const vBad = await postVitals(jsonReq('http://localhost/api/vitals', 'POST', { name: 'BAD', value: 1 }));
    expect(vBad.status).toBe(400);

    const vGood = await postVitals(
      jsonReq('http://localhost/api/vitals', 'POST', {
        name: 'LCP',
        value: 1800,
        id: 'v1-lcp-1',
        route: '/',
        w: 390,
      })
    );
    expect(vGood.status).toBe(204);
    expect(await WebVital.countDocuments({ metricId: 'v1-lcp-1' })).toBe(1);
  });

  it('bootstraps owner login, enforces brute-force lockout, and maps JWT/session roles strictly', async () => {
    const provider = authOptions.providers[0] as {
      options?: { authorize?: (c: Record<string, string>, r: unknown) => Promise<unknown> };
    };
    const authorize = provider.options?.authorize;
    expect(authorize).toBeTypeOf('function');

    const fakeReq = { headers: { 'x-forwarded-for': '10.20.30.40' } };

    // Bootstrap superadmin when AdminUser is empty
    const booted = await authorize!(
      { email: 'admin@gsscollection.pk', password: 'BootstrapPassword1!' },
      fakeReq
    );
    expect(booted).toMatchObject({ email: 'admin@gsscollection.pk', role: 'superadmin' });

    // Lock out after 5 wrong attempts
    for (let i = 0; i < 5; i++) {
      await expect(
        authorize!({ email: 'admin@gsscollection.pk', password: 'WrongPassword' }, fakeReq)
      ).rejects.toThrow(/Invalid credentials/i);
    }
    await expect(
      authorize!({ email: 'admin@gsscollection.pk', password: 'BootstrapPassword1!' }, fakeReq)
    ).rejects.toThrow(/locked/i);

    // JWT & session callbacks never default missing role to admin
    const jwtCb = authOptions.callbacks!.jwt!;
    const sessCb = authOptions.callbacks!.session!;

    const emptyToken = await jwtCb({
      token: {},
      user: { id: 'u1', email: 'u@example.com', name: 'NoRole' } as never,
      account: null,
      trigger: 'signIn',
    });
    expect(emptyToken.role).toBe('');

    const sess = await sessCb({
      session: { expires: '2099-01-01', user: { name: 'NoRole', email: 'u@example.com' } },
      token: emptyToken,
      user: { id: 'u1', email: 'u@example.com' } as never,
      newSession: undefined,
      trigger: 'update',
    });
    expect((sess.user as { role?: string }).role).toBe('');
  });

  it('builds per-category homepage showcases with max 3 rings and 4-photo More+ collages', async () => {
    const common = {
      setting: 'cluster',
      family: 'halo',
      band: 'slim',
      stones: ['garnet'],
      base: 9500,
      sizes: ['6', '7'],
      aud: 'women' as const,
      desc: 'Test piece.',
    };

    const ladiesRings = [1, 2, 3, 4, 5].map((n) => ({
      ...common,
      id: `l-${n}`,
      handle: `ladies-ring-${n}`,
      title: `Ladies Ring ${n}`,
      cat: 'ladies' as const,
      kind: 'ring' as const,
      sold: 100 - n,
      photos: [`/images/products/ladies-${n}.jpg`],
      status: 'active' as const,
    }));

    await Product.create([
      ...ladiesRings,
      // Draft and non-ring items in ladies must not take a showcase slot
      {
        ...common,
        id: 'l-draft',
        handle: 'ladies-draft',
        title: 'Ladies Draft',
        cat: 'ladies',
        kind: 'ring',
        sold: 999,
        photos: ['/images/products/draft.jpg'],
        status: 'draft',
      },
      {
        ...common,
        id: 'l-bracelet',
        handle: 'ladies-bracelet',
        title: 'Ladies Bracelet',
        cat: 'ladies',
        kind: 'bracelet',
        sold: 999,
        photos: ['/images/products/bracelet.jpg'],
        status: 'active',
      },
      {
        ...common,
        id: 'g-1',
        handle: 'gents-ring-1',
        title: 'Gents Ring 1',
        cat: 'gents',
        kind: 'ring',
        aud: 'men',
        sold: 50,
        photos: ['/images/products/gents-1.jpg'],
        status: 'active',
      },
    ]);

    const showcases = await getHomeCategoryShowcases();
    // Only ladies and gents have active products; empty gems row is omitted cleanly.
    expect(showcases.map((s) => s.handle)).toEqual(['ladies', 'gents']);

    const ladies = showcases[0];
    expect(ladies.products).toHaveLength(3);
    expect(ladies.totalCount).toBe(5);
    expect(ladies.href).toBe('/collections/ladies');
    expect(ladies.collagePhotos).toEqual([
      '/images/products/ladies-4.jpg',
      '/images/products/ladies-5.jpg',
      '/images/products/ladies-1.jpg',
      '/images/products/ladies-2.jpg',
    ]);

    const gents = showcases[1];
    expect(gents.products).toHaveLength(1);
    expect(gents.totalCount).toBe(1);
    expect(gents.href).toBe('/collections/gents');
    expect(gents.collagePhotos).toHaveLength(4);
    expect(gents.collagePhotos[0]).toBe('/images/products/gents-1.jpg');
  });

  it('manages dynamic categories, creates articles inside custom categories, migrates slugs cleanly, and blocks deleting non-empty categories', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    // Initial GET bootstraps the 3 default categories idempotently
    const initRes = await listCategories();
    expect(initRes.status).toBe(200);
    const initJson = await initRes.json();
    expect(initJson.categories.map((c: { slug: string }) => c.slug)).toEqual(['ladies', 'gents', 'gems']);

    // Reject reserved gemstone / virtual collection handles
    const reservedRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', { name: 'Sale', slug: 'sale' })
    );
    expect(reservedRes.status).toBe(400);

    const gemstoneSlugRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', { name: 'Garnet', slug: 'garnet' })
    );
    expect(gemstoneSlugRes.status).toBe(400);

    // Create custom category
    const createCatRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', {
        name: 'Silver Bracelets',
        subtitle: 'Handcrafted Wrists',
        description: 'Pure 925 sterling silver cuffs and bracelets.',
        defaultKind: 'bracelet',
        homeKindFilter: 'all',
        sortOrder: 4,
      })
    );
    expect(createCatRes.status).toBe(201);
    const catCreated = (await createCatRes.json()).category;
    expect(catCreated.slug).toBe('silver-bracelets');

    // Reject products targeting nonexistent categories
    const badCatProdRes = await createProduct(
      jsonReq('http://localhost/api/products', 'POST', {
        title: 'Unknown Cat Item',
        handle: 'unknown-cat-item',
        cat: 'not-a-category',
        kind: 'ring',
        desc: 'Item',
        base: 5000,
        stones: ['garnet'],
        sizes: ['6'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
        stock: { 'garnet:6': 1 },
      })
    );
    expect(badCatProdRes.status).toBe(400);

    // Create active article inside new custom category
    const createArtRes = await createProduct(
      jsonReq('http://localhost/api/products', 'POST', {
        title: 'Artisan Onyx Cuff',
        handle: 'artisan-onyx-cuff',
        cat: 'silver-bracelets',
        kind: 'bracelet',
        desc: 'Handcrafted silver bracelet cuff.',
        base: 14500,
        stones: ['turquoise'],
        sizes: ['adj'],
        photos: ['/images/products/natural-turquoise-stone-9-7g-0.jpg'],
        status: 'active',
        stock: { 'turquoise:adj': 3 },
      })
    );
    expect(createArtRes.status).toBe(201);
    const createdProductId = (await createArtRes.json()).product.id;

    // Collection & Homepage Showcase both surface the new category dynamically
    const colRes = await getCollectionProducts('silver-bracelets', undefined, 'newest', 1, 12);
    expect(colRes.total).toBe(1);
    expect(colRes.products[0].handle).toBe('artisan-onyx-cuff');

    const showcases = await getHomeCategoryShowcases();
    const braceletRow = showcases.find((s) => s.handle === 'silver-bracelets');
    expect(braceletRow?.title).toBe('Silver Bracelets');
    expect(braceletRow?.href).toBe('/collections/silver-bracelets');
    expect(braceletRow?.products).toHaveLength(1);

    // Block deleting category while products still belong to it
    const delBlocked = await deleteCategory(new Request('http://localhost'), {
      params: Promise.resolve({ slug: 'silver-bracelets' }),
    });
    expect(delBlocked.status).toBe(409);

    // Renaming category slug migrates attached articles to the new URL address automatically
    const patchCatRes = await patchCategory(
      jsonReq('http://localhost', 'PATCH', {
        name: 'Artisan Cuffs',
        slug: 'artisan-cuffs',
        subtitle: 'Wristwear',
        description: 'Updated description',
        defaultKind: 'bracelet',
        homeKindFilter: 'all',
        sortOrder: 4,
      }),
      { params: Promise.resolve({ slug: 'silver-bracelets' }) }
    );
    expect(patchCatRes.status).toBe(200);

    const updatedArticle = await Product.findOne({ id: createdProductId }).lean();
    expect(updatedArticle?.cat).toBe('artisan-cuffs');

    const migratedCollection = await getCollectionProducts('artisan-cuffs', undefined, 'newest', 1, 12);
    expect(migratedCollection.total).toBe(1);

    // Reassign article, then delete empty category cleanly
    await patchProduct(
      jsonReq('http://localhost', 'PATCH', {
        title: 'Artisan Onyx Cuff',
        handle: 'artisan-onyx-cuff',
        cat: 'gems',
        kind: 'bracelet',
        desc: 'Handcrafted silver bracelet cuff.',
        base: 14500,
        stones: ['turquoise'],
        sizes: ['adj'],
        photos: ['/images/products/natural-turquoise-stone-9-7g-0.jpg'],
        status: 'active',
        stock: { 'turquoise:adj': 3 },
      }),
      { params: Promise.resolve({ id: createdProductId }) }
    );

    const delOk = await deleteCategory(new Request('http://localhost'), {
      params: Promise.resolve({ slug: 'artisan-cuffs' }),
    });
    expect(delOk.status).toBe(200);
  });

  it('links CMS pages as Page-type categories, rejects products inside them, and syncs page slug renames', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    await Page.create({
      slug: 'size-guide',
      title: 'Ring Sizing Guide',
      body: 'Measure the inner ring diameter in millimetres.',
    });

    // Linking to non-existent page fails
    const missingPageRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', {
        name: 'Care Info',
        targetType: 'page',
        pageSlug: 'does-not-exist',
      })
    );
    expect(missingPageRes.status).toBe(400);

    // Valid CMS Page category succeeds with showOnHome forced to false
    const createPageCatRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', {
        name: 'Size Guide',
        slug: 'size-guide-nav',
        targetType: 'page',
        pageSlug: 'size-guide',
        showOnHome: true,
        showInNav: true,
      })
    );
    expect(createPageCatRes.status).toBe(201);
    const createdCat = (await createPageCatRes.json()).category;
    expect(createdCat.targetType).toBe('page');
    expect(createdCat.pageSlug).toBe('size-guide');
    expect(createdCat.showOnHome).toBe(false);

    // Reject creating products inside a CMS Page category
    const prodInPageRes = await createProduct(
      jsonReq('http://localhost/api/products', 'POST', {
        title: 'Invalid Product',
        handle: 'invalid-product',
        cat: 'size-guide-nav',
        kind: 'ring',
        desc: 'Should fail.',
        base: 5000,
        stones: ['garnet'],
        sizes: ['6'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
        stock: { 'garnet:6': 1 },
      })
    );
    expect(prodInPageRes.status).toBe(400);

    // Page-type categories never render as homepage product showcase rows
    const showcases = await getHomeCategoryShowcases();
    expect(showcases.some((s) => s.handle === 'size-guide-nav')).toBe(false);

    // Renaming the CMS Page slug automatically updates linked category pageSlug
    const renamePageRes = await patchPage(
      jsonReq('http://localhost', 'PATCH', {
        slug: 'ring-size-chart',
        title: 'Ring Size Chart',
        body: 'Updated sizing table.',
      }),
      { params: Promise.resolve({ slug: 'size-guide' }) }
    );
    expect(renamePageRes.status).toBe(200);

    const syncedCat = await Category.findOne({ slug: 'size-guide-nav' }).lean();
    expect(syncedCat?.pageSlug).toBe('ring-size-chart');
  });

  it('rejects invalid ObjectIds on review moderation and supports admin password change', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    const badRevPatch = await patchReview(jsonReq('http://localhost', 'PATCH', { approved: true }), {
      params: Promise.resolve({ id: 'bad-id' }),
    });
    expect(badRevPatch.status).toBe(400);

    const badRevDel = await deleteReview(new Request('http://localhost'), {
      params: Promise.resolve({ id: 'bad-id' }),
    });
    expect(badRevDel.status).toBe(400);

    // Bootstrap admin and change password via POST /api/admin/password
    const provider = authOptions.providers[0] as {
      options?: { authorize?: (c: Record<string, string>, r: unknown) => Promise<unknown> };
    };
    const authorize = provider.options!.authorize!;
    await authorize(
      { email: 'admin@gsscollection.pk', password: 'BootstrapPassword1!' },
      { headers: { 'x-forwarded-for': '10.20.30.50' } }
    );

    const pwRes = await changeAdminPassword(
      jsonReq('http://localhost/api/admin/password', 'POST', {
        currentPassword: 'BootstrapPassword1!',
        newPassword: 'UpdatedStrongPassword9!',
      })
    );
    expect(pwRes.status).toBe(200);

    const relogin = await authorize(
      { email: 'admin@gsscollection.pk', password: 'UpdatedStrongPassword9!' },
      { headers: { 'x-forwarded-for': '10.20.30.51' } }
    );
    expect(relogin).toMatchObject({ email: 'admin@gsscollection.pk', role: 'superadmin' });

    // Empty change payload rejected cleanly
    const noopCreds = await changeAdminPassword(
      jsonReq('http://localhost/api/admin/password', 'POST', {
        currentPassword: 'UpdatedStrongPassword9!',
      })
    );
    expect(noopCreds.status).toBe(400);

    // Updating email + password replaces old login cleanly
    const credChangeRes = await changeAdminPassword(
      jsonReq('http://localhost/api/admin/password', 'POST', {
        currentPassword: 'UpdatedStrongPassword9!',
        newEmail: 'eshop@gsscollection.com',
        newPassword: 'UpdatedPassword2!',
      })
    );
    expect(credChangeRes.status).toBe(200);
    const credChangeJson = await credChangeRes.json();
    expect(credChangeJson.email).toBe('eshop@gsscollection.com');
    expect(credChangeJson.emailChanged).toBe(true);

    await expect(
      authorize(
        { email: 'admin@gsscollection.pk', password: 'UpdatedStrongPassword9!' },
        { headers: { 'x-forwarded-for': '10.20.30.52' } }
      )
    ).rejects.toThrow();

    const newEmailRelogin = await authorize(
      { email: 'eshop@gsscollection.com', password: 'UpdatedPassword2!' },
      { headers: { 'x-forwarded-for': '10.20.30.53' } }
    );
    expect(newEmailRelogin).toMatchObject({ email: 'eshop@gsscollection.com', role: 'superadmin' });
  });

  it('persists page guide images and separate Ladies & Gents ring size charts', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    const badImgPage = await createPage(
      jsonReq('http://localhost/api/admin/pages', 'POST', {
        slug: 'bad-guide',
        title: 'Bad Guide',
        body: 'Unsafe image url test.',
        images: [{ url: 'https://evil.example/img.jpg', caption: 'Bad' }],
      })
    );
    expect(badImgPage.status).toBe(400);

    const createGuideRes = await createPage(
      jsonReq('http://localhost/api/admin/pages', 'POST', {
        slug: 'size-guide',
        title: 'Ring Size Guide',
        body: 'Measure your ring diameter carefully.',
        images: [{ url: '/images/products/crimson-halo-ring-0.jpg', caption: 'Ruler Diameter Method' }],
      })
    );
    expect(createGuideRes.status).toBe(201);

    const fetchedGuide = await getStaticPageBySlug('size-guide');
    expect(fetchedGuide?.images).toEqual([
      { url: '/images/products/crimson-halo-ring-0.jpg', caption: 'Ruler Diameter Method' },
    ]);

    const duplicateSizeRes = await patchAdminSettings(
      jsonReq('http://localhost/api/admin/settings', 'PATCH', {
        ringSizes: {
          ladies: DEFAULT_RING_SIZES.ladies,
          gents: [
            { size: '10', note: '' },
            { size: '10', note: 'Duplicate' },
          ],
          fitTip: 'Measure warm fingers.',
        },
      })
    );
    expect(duplicateSizeRes.status).toBe(400);

    const validSizeRes = await patchAdminSettings(
      jsonReq('http://localhost/api/admin/settings', 'PATCH', {
        ringSizes: {
          ladies: [
            { size: '5', note: 'Petite' },
            { size: '6', note: 'Most Popular' },
          ],
          gents: [
            { size: '9', note: 'Standard' },
            { size: '13', note: 'Broad Band' },
          ],
          fitTip: 'Choose half size up for broad Signet bands.',
        },
      })
    );
    expect(validSizeRes.status).toBe(200);

    const settings = await loadSettings();
    expect(settings.ringSizes?.ladies.map((r) => r.size)).toEqual(['5', '6']);
    expect(settings.ringSizes?.gents.map((r) => r.size)).toEqual(['9', '13']);
    expect(settings.ringSizes?.fitTip).toBe('Choose half size up for broad Signet bands.');
  });

  it('supports discounts toggle/delete, reviews moderation list, bulk inventory, inbox delete, dynamic stone facets, search suggest, and dashboard stats', async () => {
    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    await Discount.deleteMany({});
    await Message.deleteMany({});

    // 1. Seed two active products with different stones, prices, and stock
    const p1 = await Product.create({
      id: 'facet-ring-1',
      handle: 'facet-ruby-ring',
      title: 'Royal Ruby Ring',
      setting: 'halo',
      family: 'solitaire',
      band: 'slim',
      cat: 'ladies',
      kind: 'ring',
      aud: 'women',
      stones: ['ruby', 'garnet'],
      base: 8500,
      sizes: ['6', '7'],
      variants: [
        { sku: 'FR1-RUB-6', stone: 'ruby', size: '6', price: 8500, stock: 2 },
        { sku: 'FR1-GAR-7', stone: 'garnet', size: '7', price: 8500, stock: 5 },
      ],
      inventory: new Map([
        ['ruby:6', 2],
        ['garnet:7', 5],
      ]),
      photos: ['/images/products/crimson-halo-ring-0.jpg'],
      desc: 'Handcrafted ruby silver ring.',
      status: 'active',
    });

    await Product.create({
      id: 'facet-ring-2',
      handle: 'facet-emerald-ring',
      title: 'Atelier Emerald Signet',
      setting: 'signet',
      family: 'signet',
      band: 'wide',
      cat: 'gents',
      kind: 'ring',
      aud: 'men',
      stones: ['emerald'],
      base: 24000,
      sizes: ['9'],
      variants: [{ sku: 'FR2-EME-9', stone: 'emerald', size: '9', price: 24000, stock: 0 }],
      inventory: new Map([['emerald:9', 0]]),
      photos: ['/images/products/emerald-halo-oval-ring-0.jpg'],
      desc: 'Heavy silver emerald signet.',
      status: 'active',
    });

    // Dynamic facets include custom stone 'ruby' plus standard stones
    const facets = await getCollectionStoneFacets('all');
    expect(facets.map((f) => f.key)).toEqual(expect.arrayContaining(['ruby', 'garnet', 'emerald']));

    // Price range & inStock filter
    const under10k = await getCollectionProducts('all', '', 'newest', 1, 12, { maxPrice: 10000 });
    expect(under10k.products.map((p) => p.handle)).toContain('facet-ruby-ring');
    expect(under10k.products.map((p) => p.handle)).not.toContain('facet-emerald-ring');

    const inStockOnly = await getCollectionProducts('all', '', 'newest', 1, 12, { inStock: true });
    expect(inStockOnly.products.map((p) => p.handle)).toContain('facet-ruby-ring');
    expect(inStockOnly.products.map((p) => p.handle)).not.toContain('facet-emerald-ring');

    // Search suggest mode returns lightweight preview objects
    const suggestRes = await searchProducts(
      new Request('http://localhost/api/search?mode=suggest&q=ruby', {
        headers: { 'x-forwarded-for': '10.30.0.1' },
      })
    );
    expect(suggestRes.status).toBe(200);
    const suggestJson = await suggestRes.json();
    expect(suggestJson.count).toBeGreaterThanOrEqual(1);
    expect(suggestJson.results[0]).toMatchObject({
      handle: 'facet-ruby-ring',
      photo: '/images/products/crimson-halo-ring-0.jpg',
    });

    // Bulk inventory PATCH
    const bulkRes = await patchInventory(
      jsonReq('http://localhost/api/admin/inventory', 'PATCH', {
        updates: [
          { productId: p1.id, sku: 'FR1-RUB-6', stone: 'ruby', size: '6', stock: 9 },
          { productId: p1.id, sku: 'FR1-GAR-7', stone: 'garnet', size: '7', stock: 1 },
        ],
      })
    );
    expect(bulkRes.status).toBe(200);
    const bulkJson = await bulkRes.json();
    expect(bulkJson.updatedCount).toBe(2);
    const reloadedP1 = await Product.findOne({ id: p1.id }).lean();
    expect(reloadedP1?.variants.find((v) => v.sku === 'FR1-RUB-6')?.stock).toBe(9);
    expect(reloadedP1?.variants.find((v) => v.sku === 'FR1-GAR-7')?.stock).toBe(1);

    // Discount create -> toggle pause -> delete
    const createdDiscountRes = await createDiscount(
      jsonReq('http://localhost/api/admin/discounts', 'POST', {
        code: 'LUXURY15',
        type: 'pct',
        value: 15,
        minOrder: 5000,
        limit: 50,
      })
    );
    expect(createdDiscountRes.status).toBe(201);
    const createdDiscountJson = await createdDiscountRes.json();
    const discountId = String(createdDiscountJson.discount._id);

    const pauseRes = await patchDiscount(
      jsonReq(`http://localhost/api/admin/discounts/${discountId}`, 'PATCH', { active: false }),
      { params: Promise.resolve({ id: discountId }) }
    );
    expect(pauseRes.status).toBe(200);
    expect((await pauseRes.json()).discount.active).toBe(false);

    const delDiscRes = await deleteDiscount(
      new Request(`http://localhost/api/admin/discounts/${discountId}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: discountId }) }
    );
    expect(delDiscRes.status).toBe(200);
    expect(await Discount.findById(discountId)).toBeNull();

    // Admin reviews list enriches with product title & counts
    await Review.create([
      { productId: p1.id, name: 'Zara', rating: 5, comment: 'Gorgeous sparkle!', approved: false },
      { productId: p1.id, name: 'Bilal', rating: 4, comment: 'Great silver finish.', approved: true },
    ]);
    const pendingRevRes = await listAdminReviews(
      new Request('http://localhost/api/admin/reviews?status=pending')
    );
    expect(pendingRevRes.status).toBe(200);
    const pendingRevJson = await pendingRevRes.json();
    expect(pendingRevJson.counts.pending).toBe(1);
    expect(pendingRevJson.reviews[0].productTitle).toBe('Royal Ruby Ring');

    // Inbox unread filter & DELETE
    const msgUnread = await Message.create({
      name: 'Nadia',
      email: 'nadia@example.com',
      phone: '03001234567',
      message: 'Custom ring size inquiry',
      read: false,
    });
    await Message.create({
      name: 'Omar',
      email: 'omar@example.com',
      message: 'Already answered',
      read: true,
    });
    const inboxRes = await listInbox(new Request('http://localhost/api/admin/inbox?unread=1'));
    expect(inboxRes.status).toBe(200);
    const inboxJson = await inboxRes.json();
    expect(inboxJson.unreadCount).toBe(1);
    expect(inboxJson.messages).toHaveLength(1);

    const delMsgRes = await deleteInbox(
      new Request(`http://localhost/api/admin/inbox?id=${String(msgUnread._id)}`, {
        method: 'DELETE',
      })
    );
    expect(delMsgRes.status).toBe(200);
    expect(await Message.findById(msgUnread._id)).toBeNull();

    // Dashboard & Nav counts helper
    const navCounts = await getAdminNavCounts();
    expect(navCounts.pendingReviews).toBeGreaterThanOrEqual(1);
    expect(navCounts.lowStockCount).toBeGreaterThanOrEqual(2);

    const dash = await getAdminDashboardData();
    expect(dash.series14d).toHaveLength(14);
    expect(dash.lowStockItems.length).toBeGreaterThanOrEqual(2);
  });
});
