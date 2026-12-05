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

import { AuditLog } from '@/lib/models/AuditLog';
import { Category } from '@/lib/models/Category';
import { Kind } from '@/lib/models/Kind';
import { Product } from '@/lib/models/Product';

import { GET as listKinds, POST as createKind } from '@/app/api/admin/kinds/route';
import { PATCH as patchKind, DELETE as deleteKind } from '@/app/api/admin/kinds/[slug]/route';
import { POST as createCategory } from '@/app/api/admin/categories/route';
import { PATCH as patchCategory } from '@/app/api/admin/categories/[slug]/route';
import { GET as listProducts, POST as createProduct } from '@/app/api/products/route';
import { PATCH as patchProduct } from '@/app/api/products/[id]/route';
import { GET as searchProducts } from '@/app/api/search/route';
import {
  getCollectionProducts,
  getHomeCategoryShowcases,
  getHomeFeaturedProducts,
  getProductByHandle,
} from '@/lib/catalogue';
import { DEFAULT_RING_SIZES } from '@/lib/types';

let mongod: MongoMemoryServer;

function jsonReq(url: string, method: string, body?: unknown, ip = '10.20.0.1'): Request {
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
    Kind.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

describe('Dynamic Product Kinds API & Storefront Hydration', () => {
  it('seeds built-in kinds, manages custom kinds end-to-end, enforces active/reference guards, and attaches kindInfo', async () => {
    const unauth = await listKinds();
    expect(unauth.status).toBe(401);

    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    // Initial GET seeds built-in Ring, Bracelet, Loose stone
    const seedRes = await listKinds();
    expect(seedRes.status).toBe(200);
    const seedJson = await seedRes.json();
    expect(seedJson.kinds.map((k: { slug: string }) => k.slug)).toEqual(['ring', 'bracelet', 'stone']);
    expect(seedJson.kinds.every((k: { system: boolean }) => k.system === true)).toBe(true);

    // Built-in kinds cannot be deleted
    const delBuiltin = await deleteKind(new Request('http://localhost'), { params: Promise.resolve({ slug: 'ring' }) });
    expect(delBuiltin.status).toBe(400);

    // Create custom list-mode kind "necklace"
    const createRes = await createKind(
      jsonReq('http://localhost/api/admin/kinds', 'POST', {
        name: 'Necklace',
        slug: 'necklace',
        sizeMode: 'list',
        sizes: '16, 18, 20',
        cardLabel: '925 Silver Necklace',
        detailLabel: 'Handcrafted Silver Necklace',
        detailNote: 'Includes lobster clasp.',
        sortOrder: 4,
      })
    );
    expect(createRes.status).toBe(201);
    const createdKind = (await createRes.json()).kind;
    expect(createdKind.sizes).toEqual(['16', '18', '20']);
    expect(createdKind.system).toBe(false);

    // Duplicate slug -> 409
    const dupRes = await createKind(
      jsonReq('http://localhost/api/admin/kinds', 'POST', {
        name: 'Necklace Dup',
        slug: 'necklace',
        sizeMode: 'fixed',
        fixedSize: 'one',
      })
    );
    expect(dupRes.status).toBe(409);

    // Create category defaulting & home-filtering to "necklace"
    const catRes = await createCategory(
      jsonReq('http://localhost/api/admin/categories', 'POST', {
        name: 'Silver Chains',
        slug: 'chains',
        defaultKind: 'necklace',
        homeKindFilter: 'necklace',
        showInNav: true,
        showOnHome: true,
      })
    );
    expect(catRes.status).toBe(201);

    // Create a product with the new "necklace" kind
    const prodRes = await createProduct(
      jsonReq('http://localhost/api/products', 'POST', {
        title: 'Silver Curb Necklace',
        handle: 'silver-curb-necklace',
        cat: 'chains',
        kind: 'necklace',
        desc: 'Hand-linked 925 sterling silver necklace.',
        base: 18500,
        stones: ['onyx'],
        sizes: ['18', '20'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
        stock: { 'onyx:18': 3, 'onyx:20': 2 },
      })
    );
    expect(prodRes.status).toBe(201);

    // Storefront queries and API routes attach kindInfo automatically
    const detail = await getProductByHandle('silver-curb-necklace');
    expect(detail?.kindInfo).toEqual({
      name: 'Necklace',
      cardLabel: '925 Silver Necklace',
      detailLabel: 'Handcrafted Silver Necklace',
      detailNote: 'Includes lobster clasp.',
      sizeMode: 'list',
    });

    const featured = await getHomeFeaturedProducts();
    expect(featured.find((p) => p.handle === 'silver-curb-necklace')?.kindInfo?.cardLabel).toBe(
      '925 Silver Necklace'
    );

    const collection = await getCollectionProducts('chains');
    expect(collection.products[0]?.kindInfo?.sizeMode).toBe('list');

    const showcases = await getHomeCategoryShowcases();
    const chainShowcase = showcases.find((s) => s.handle === 'chains');
    expect(chainShowcase?.products[0]?.kindInfo?.cardLabel).toBe('925 Silver Necklace');

    const apiList = await listProducts(new Request('http://localhost/api/products?handles=silver-curb-necklace'));
    expect(apiList.status).toBe(200);
    const apiListJson = await apiList.json();
    expect(apiListJson.products[0].kindInfo.cardLabel).toBe('925 Silver Necklace');

    const searchRes = await searchProducts(new Request('http://localhost/api/search?q=Curb'));
    expect(searchRes.status).toBe(200);
    const searchJson = await searchRes.json();
    expect(searchJson.results[0].kindInfo.cardLabel).toBe('925 Silver Necklace');

    // PATCH cannot rename slug and tracks references; deactivation rules apply cleanly
    const patchRes = await patchKind(
      jsonReq('http://localhost', 'PATCH', {
        name: 'Necklace & Chains',
        slug: 'attempted-rename',
        sizeMode: 'list',
        sizes: ['16', '18', '20', '22'],
        cardLabel: 'Solid Silver Chain',
        detailLabel: 'Handcrafted Silver Chain',
        detailNote: '',
        active: false,
      }),
      { params: Promise.resolve({ slug: 'necklace' }) }
    );
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()).kind;
    expect(patched.slug).toBe('necklace');
    expect(patched.active).toBe(false);
    expect(patched.productCount).toBe(1);
    expect(patched.categoryCount).toBe(1);

    // Creating a NEW product with inactive kind fails 400
    const blockedNewProd = await createProduct(
      jsonReq('http://localhost/api/products', 'POST', {
        title: 'Another Chain',
        handle: 'another-chain',
        cat: 'chains',
        kind: 'necklace',
        desc: 'Blocked because kind is hidden.',
        base: 12000,
        stones: ['onyx'],
        sizes: ['18'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'draft',
        stock: { 'onyx:18': 1 },
      })
    );
    expect(blockedNewProd.status).toBe(400);

    // Editing EXISTING product keeping unchanged inactive kind succeeds 200
    const editExistingSameKind = await patchProduct(
      jsonReq('http://localhost', 'PATCH', {
        title: 'Silver Curb Necklace v2',
        handle: 'silver-curb-necklace',
        cat: 'chains',
        kind: 'necklace',
        desc: 'Updated description.',
        base: 19000,
        stones: ['onyx'],
        sizes: ['18'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
        stock: { 'onyx:18': 3 },
      }),
      { params: Promise.resolve({ id: 'silver-curb-necklace' }) }
    );
    expect(editExistingSameKind.status).toBe(200);

    // Even when deactivated, storefront still renders the kind's labels
    const inactiveProductDetail = await getProductByHandle('silver-curb-necklace');
    expect(inactiveProductDetail?.kindInfo?.cardLabel).toBe('Solid Silver Chain');

    // Delete blocked while product references it (409)
    const delWithProd = await deleteKind(new Request('http://localhost'), { params: Promise.resolve({ slug: 'necklace' }) });
    expect(delWithProd.status).toBe(409);

    // Reassign product away from "necklace" -> delete still blocked by category reference (409)
    await patchProduct(
      jsonReq('http://localhost', 'PATCH', {
        title: 'Silver Curb Piece',
        handle: 'silver-curb-necklace',
        cat: 'chains',
        kind: 'bracelet',
        desc: 'Reassigned to bracelet.',
        base: 19000,
        stones: ['onyx'],
        sizes: ['adj'],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
        stock: { 'onyx:adj': 3 },
      }),
      { params: Promise.resolve({ id: 'silver-curb-necklace' }) }
    );

    const delWithCat = await deleteKind(new Request('http://localhost'), { params: Promise.resolve({ slug: 'necklace' }) });
    expect(delWithCat.status).toBe(409);

    // Update category away from "necklace" -> delete now succeeds
    await patchCategory(
      jsonReq('http://localhost', 'PATCH', {
        name: 'Silver Chains',
        slug: 'chains',
        defaultKind: 'bracelet',
        homeKindFilter: 'all',
      }),
      { params: Promise.resolve({ slug: 'chains' }) }
    );

    const delOk = await deleteKind(new Request('http://localhost'), { params: Promise.resolve({ slug: 'necklace' }) });
    expect(delOk.status).toBe(200);

    // Built-in active rule: keep at least one active kind
    for (const s of ['ring', 'bracelet']) {
      await patchKind(
        jsonReq('http://localhost', 'PATCH', {
          name: s === 'ring' ? 'Ring' : 'Bracelet',
          sizeMode: s === 'ring' ? 'ring-chart' : 'fixed',
          fixedSize: s === 'ring' ? '' : 'adj',
          active: false,
        }),
        { params: Promise.resolve({ slug: s }) }
      );
    }
    const lastActiveBlock = await patchKind(
      jsonReq('http://localhost', 'PATCH', {
        name: 'Loose stone',
        sizeMode: 'fixed',
        fixedSize: 'one',
        active: false,
      }),
      { params: Promise.resolve({ slug: 'stone' }) }
    );
    expect(lastActiveBlock.status).toBe(400);
    expect(DEFAULT_RING_SIZES.ladies.length).toBeGreaterThan(0);
  });
});
