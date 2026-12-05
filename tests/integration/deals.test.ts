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
import { Counter } from '@/lib/models/Counter';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Discount } from '@/lib/models/Discount';
import { Order } from '@/lib/models/Order';
import { Product } from '@/lib/models/Product';
import { RateLimit } from '@/lib/models/RateLimit';

import { GET as listDeals, POST as createDeal } from '@/app/api/admin/deals/route';
import { PATCH as patchDeal, DELETE as deleteDeal } from '@/app/api/admin/deals/[id]/route';
import { PATCH as patchAdminOrder } from '@/app/api/admin/orders/[id]/route';
import { POST as validateCart } from '@/app/api/cart/validate/route';
import { POST as validateDiscount } from '@/app/api/discounts/validate/route';
import { POST as createOrder } from '@/app/api/orders/route';
import { GET as listProducts } from '@/app/api/products/route';
import { GET as searchProducts } from '@/app/api/search/route';
import { getActiveDailyDeal } from '@/lib/deals';
import { endOfPktDay, pktDateKey } from '@/lib/deals-shared';
import { getHomeCategoryShowcases, getProductByHandle } from '@/lib/catalogue';

let mongod: MongoMemoryServer;

function jsonReq(url: string, method: string, body?: unknown, ip = '10.30.0.1'): Request {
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
    DailyDeal.deleteMany({}),
    Product.deleteMany({}),
    Category.deleteMany({}),
    Discount.deleteMany({}),
    Order.deleteMany({}),
    Counter.deleteMany({}),
    RateLimit.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

describe('Daily Deals API, Storefront Hydration, Promo Rules & Atomic Claim Locks', () => {
  it('enforces auth, creates deals, computes live cart/checkout prices, blocks non-stackable promos, reserves & restores claims on cancel', async () => {
    const unauth = await listDeals();
    expect(unauth.status).toBe(401);

    await Product.create([
      {
        id: 'crimson-ring',
        handle: 'crimson-halo-ring',
        title: 'Crimson Halo Ring',
        setting: '925 Sterling Silver',
        family: 'halo',
        band: 'pave',
        cat: 'ladies',
        kind: 'ring',
        aud: 'women',
        stones: ['garnet', 'peridot'],
        base: 10000,
        sizes: ['6', '7'],
        variants: [
          { sku: 'CHR-GAR-6', stone: 'garnet', size: '6', price: 10000, stock: 5 },
          { sku: 'CHR-PER-7', stone: 'peridot', size: '7', price: 12000, stock: 5 },
        ],
        photos: ['/images/products/crimson-halo-ring-0.jpg'],
        status: 'active',
      },
      {
        id: 'emerald-band',
        handle: 'emerald-band',
        title: 'Emerald Band',
        setting: '925 Sterling Silver',
        family: 'band',
        band: 'plain',
        cat: 'gents',
        kind: 'ring',
        aud: 'men',
        stones: ['emerald'],
        base: 15000,
        sizes: ['9'],
        variants: [{ sku: 'EB-EM-9', stone: 'emerald', size: '9', price: 15000, stock: 4 }],
        photos: ['/images/products/emerald-halo-oval-ring-0.jpg'],
        status: 'active',
      },
    ]);

    await Discount.create({
      code: 'WELCOME10',
      type: 'pct',
      value: 10,
      minOrder: 0,
      active: true,
      uses: 0,
      limit: 50,
    });

    mockSessionState.session = {
      user: { id: 'a1', email: 'admin@gsscollection.pk', name: 'Admin', role: 'admin' },
    };

    // Floor check protects lowest variant from dropping below Rs. 100
    const tooHighFixed = await createDeal(
      jsonReq('http://localhost/api/admin/deals', 'POST', {
        productId: 'crimson-ring',
        discountType: 'fixed',
        discountValue: 9950,
        mode: 'scheduled',
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      })
    );
    expect(tooHighFixed.status).toBe(400);

    const badObjIdPatch = await patchDeal(
      jsonReq('http://localhost', 'PATCH', {}),
      { params: Promise.resolve({ id: 'bad-id' }) }
    );
    expect(badObjIdPatch.status).toBe(400);

    // Create 20% off Daily Deal capped at 2 units today
    const now = new Date();
    const createRes = await createDeal(
      jsonReq('http://localhost/api/admin/deals', 'POST', {
        productId: 'crimson-ring',
        title: 'Midnight Ruby Offer',
        badgeLabel: 'Deal of the Day',
        discountType: 'pct',
        discountValue: 20,
        mode: 'scheduled',
        startsAt: new Date(now.getTime() - 60_000).toISOString(),
        endsAt: endOfPktDay(pktDateKey(now)).toISOString(),
        maxClaims: 2,
        showInAnnouncement: true,
        allowPromoStacking: false,
      })
    );
    expect(createRes.status).toBe(201);
    const dealDoc = (await createRes.json()).deal;

    const listRes = await listDeals();
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.deals).toHaveLength(1);
    expect(listJson.products.length).toBeGreaterThanOrEqual(2);

    // Storefront hydration helpers attach dealInfo everywhere
    const activeDeal = await getActiveDailyDeal();
    expect(activeDeal?.dealBasePrice).toBe(8000);
    expect(activeDeal?.discountPct).toBe(20);

    const pdp = await getProductByHandle('crimson-halo-ring');
    expect(pdp?.dealInfo?.badgeLabel).toBe('Deal of the Day');

    const showcases = await getHomeCategoryShowcases();
    const ladiesRow = showcases.find((s) => s.handle === 'ladies');
    expect(ladiesRow?.products[0]?.dealInfo?.discountValue).toBe(20);

    const prodApiRes = await listProducts(new Request('http://localhost/api/products?handles=crimson-halo-ring'));
    const prodApiJson = await prodApiRes.json();
    expect(prodApiJson.products[0].dealInfo.discountValue).toBe(20);

    const searchApiRes = await searchProducts(new Request('http://localhost/api/search?q=Crimson'));
    const searchApiJson = await searchApiRes.json();
    expect(searchApiJson.results[0].dealInfo.discountValue).toBe(20);

    // Cart validation caps qty to remainingClaims (2) and computes deal price 8000
    const cartValRes = await validateCart(
      jsonReq('http://localhost/api/cart/validate', 'POST', {
        items: [{ productId: 'crimson-ring', stone: 'garnet', size: '6', qty: 3 }],
      })
    );
    expect(cartValRes.status).toBe(200);
    const cartValJson = await cartValRes.json();
    expect(cartValJson.items[0].price).toBe(8000);
    expect(cartValJson.items[0].qty).toBe(2);
    expect(cartValJson.items[0].isDeal).toBe(true);
    expect(cartValJson.dealSavings).toBe(4000);

    // Promo rejected on deal-only cart
    const promoOnlyDealRes = await validateDiscount(
      jsonReq('http://localhost/api/discounts/validate', 'POST', {
        code: 'WELCOME10',
        subtotal: 16000,
        dealItemsSubtotal: 16000,
      })
    );
    expect(promoOnlyDealRes.status).toBe(400);

    // Promo applies to non-deal portion of mixed cart (Rs. 15,000 => Rs. 1,500 off)
    const promoMixedRes = await validateDiscount(
      jsonReq('http://localhost/api/discounts/validate', 'POST', {
        code: 'WELCOME10',
        subtotal: 23000,
        dealItemsSubtotal: 8000,
      })
    );
    expect(promoMixedRes.status).toBe(200);
    expect((await promoMixedRes.json()).discountAmount).toBe(1500);

    // Placing order for 3 deal units fails cleanly with 409 quota guard without deducting stock
    const overCapOrder = await createOrder(
      jsonReq(
        'http://localhost/api/orders',
        'POST',
        {
          items: [{ productId: 'crimson-ring', stone: 'garnet', size: '6', qty: 3 }],
          contact: { email: 'buyer1@example.com', phone: '03001234567' },
          address: { name: 'Buyer One', line1: 'Street 1', city: 'Lahore', country: 'PK' },
          payMethod: 'cod',
        },
        '10.30.0.10'
      )
    );
    expect(overCapOrder.status).toBe(409);

    // Placing valid order for 2 deal units reserves claims atomically & saves dealSavings
    const validOrderRes = await createOrder(
      jsonReq(
        'http://localhost/api/orders',
        'POST',
        {
          items: [{ productId: 'crimson-ring', stone: 'garnet', size: '6', qty: 2 }],
          contact: { email: 'buyer1@example.com', phone: '03001234567' },
          address: { name: 'Buyer One', line1: 'Street 1', city: 'Lahore', country: 'PK' },
          payMethod: 'cod',
        },
        '10.30.0.11'
      )
    );
    expect(validOrderRes.status).toBe(200);
    const validOrderJson = await validOrderRes.json();
    const savedOrder = await Order.findOne({ orderNo: validOrderJson.orderNo }).lean();
    expect(savedOrder?.subtotal).toBe(16000);
    expect(savedOrder?.dealSavings).toBe(4000);
    expect(savedOrder?.items[0].originalPrice).toBe(10000);

    // Daily Deal cap reached -> next buyer sees no active deal and pays regular price 10000
    expect(await getActiveDailyDeal()).toBeNull();
    const postCapOrder = await createOrder(
      jsonReq(
        'http://localhost/api/orders',
        'POST',
        {
          items: [{ productId: 'crimson-ring', stone: 'garnet', size: '6', qty: 1 }],
          contact: { email: 'buyer2@example.com', phone: '03007654321' },
          address: { name: 'Buyer Two', line1: 'Street 2', city: 'Karachi', country: 'PK' },
          payMethod: 'cod',
        },
        '10.30.0.12'
      )
    );
    expect(postCapOrder.status).toBe(200);
    const secondOrderDoc = await Order.findOne({
      orderNo: (await postCapOrder.json()).orderNo,
    }).lean();
    expect(secondOrderDoc?.subtotal).toBe(10000);
    expect(secondOrderDoc?.dealSavings).toBe(0);

    // Cancelling the first deal order restores both stock & deal claims cleanly
    const cancelRes = await patchAdminOrder(
      jsonReq('http://localhost', 'PATCH', { fulfil: 'cancelled' }),
      { params: Promise.resolve({ id: validOrderJson.orderNo }) }
    );
    expect(cancelRes.status).toBe(200);
    const reloadedDeal = await DailyDeal.findById(dealDoc._id).lean();
    expect(reloadedDeal?.claimedQty).toBe(0);
    expect((await getActiveDailyDeal())?.remainingClaims).toBe(2);

    // Edit & Delete deal cleanly
    const patchRes = await patchDeal(
      jsonReq('http://localhost', 'PATCH', {
        productId: 'emerald-band',
        title: 'Gents Signet Special',
        discountType: 'fixed',
        discountValue: 1500,
        mode: 'rotation',
        active: true,
      }),
      { params: Promise.resolve({ id: String(dealDoc._id) }) }
    );
    expect(patchRes.status).toBe(200);
    const rotOrder = await createOrder(
      jsonReq(
        'http://localhost/api/orders',
        'POST',
        {
          items: [{ productId: 'emerald-band', stone: 'emerald', size: '9', qty: 1 }],
          contact: { email: 'buyer3@example.com', phone: '03001112233' },
          address: { name: 'Buyer Three', line1: 'Street 3', city: 'Islamabad', country: 'PK' },
          payMethod: 'cod',
        },
        '10.30.0.13'
      )
    );
    expect(rotOrder.status).toBe(200);
    const rotOrderDoc = await Order.findOne({ orderNo: (await rotOrder.json()).orderNo }).lean();
    expect(rotOrderDoc?.subtotal).toBe(13500);

    const delRes = await deleteDeal(new Request('http://localhost'), {
      params: Promise.resolve({ id: String(dealDoc._id) }),
    });
    expect(delRes.status).toBe(200);
    expect(await getActiveDailyDeal()).toBeNull();
  });
});
