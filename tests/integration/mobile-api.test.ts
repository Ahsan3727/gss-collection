import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryMongo } from '@/tests/helpers/memory-mongo';
import { AdminUser } from '@/lib/models/AdminUser';
import { OwnerDevice } from '@/lib/models/OwnerDevice';
import { Order } from '@/lib/models/Order';
import { Product } from '@/lib/models/Product';
import { RateLimit } from '@/lib/models/RateLimit';
import { AuditLog } from '@/lib/models/AuditLog';

import { POST as mobileLogin, OPTIONS as mobileLoginOptions } from '@/app/api/mobile/auth/login/route';
import { POST as mobileLogout } from '@/app/api/mobile/auth/logout/route';
import { POST as registerDevice } from '@/app/api/mobile/devices/register/route';
import { GET as listMobileOrders } from '@/app/api/mobile/orders/route';
import {
  GET as getMobileOrder,
  PATCH as patchMobileOrder,
} from '@/app/api/mobile/orders/[orderNo]/route';
import { POST as acknowledgeMobileOrder } from '@/app/api/mobile/orders/[orderNo]/acknowledge/route';
import {
  OPTIONS as testPushOptions,
  POST as sendMobileTestPush,
} from '@/app/api/mobile/test-push/route';
import { buildNewOrderPushData } from '@/lib/push';

let mongod: MongoMemoryServer;

function reqWith(
  url: string,
  method: string,
  opts: { body?: unknown; token?: string; origin?: string; ip?: string } = {}
): Request {
  const headers: Record<string, string> = {
    'x-forwarded-for': opts.ip || '10.40.0.1',
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.origin) headers.Origin = opts.origin;
  return new Request(url, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

beforeAll(async () => {
  mongod = await createMemoryMongo();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.NEXTAUTH_SECRET = 'test-secret-minimum-sixteen-chars';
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
  await Promise.all([
    AdminUser.deleteMany({}),
    OwnerDevice.deleteMany({}),
    Order.deleteMany({}),
    Product.deleteMany({}),
    RateLimit.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const hash = await bcrypt.hash('StrongPass123!', 10);
  await AdminUser.create({
    email: 'eshop@gsscollection.com',
    passwordHash: hash,
    name: 'GSS Owner',
    role: 'superadmin',
  });
});

describe('Mobile Order Alert APK APIs (/api/mobile/*)', () => {
  it('authenticates owner device, registers FCM token, lists & acknowledges orders, updates status with restock, and revokes on logout', async () => {
    // CORS preflight allows Capacitor origin
    const preflight = await mobileLoginOptions(
      reqWith('http://localhost/api/mobile/auth/login', 'OPTIONS', {
        origin: 'https://localhost',
      })
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');

    // Unauthenticated orders request rejected
    const unauth = await listMobileOrders(reqWith('http://localhost/api/mobile/orders', 'GET'));
    expect(unauth.status).toBe(401);

    // Wrong password rejected
    const badLogin = await mobileLogin(
      reqWith('http://localhost/api/mobile/auth/login', 'POST', {
        body: { email: 'eshop@gsscollection.com', password: 'WrongPassword' },
      })
    );
    expect(badLogin.status).toBe(401);

    // Valid login returns opaque bearer token and stores hashed token in OwnerDevice
    const loginRes = await mobileLogin(
      reqWith('http://localhost/api/mobile/auth/login', 'POST', {
        body: {
          email: 'eshop@gsscollection.com',
          password: 'StrongPass123!',
          deviceName: 'Samsung A54',
        },
        origin: 'https://localhost',
      })
    );
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json();
    expect(loginJson.token).toMatch(/^gss_mob_/);
    const token = loginJson.token as string;

    const storedDevice = await OwnerDevice.findOne({ adminEmail: 'eshop@gsscollection.com' }).lean();
    expect(storedDevice).toBeTruthy();
    expect(storedDevice?.tokenHash).not.toBe(token);

    // Register FCM token
    const regRes = await registerDevice(
      reqWith('http://localhost/api/mobile/devices/register', 'POST', {
        token,
        body: { fcmToken: 'fcm_device_token_abc123', alertsEnabled: true },
      })
    );
    expect(regRes.status).toBe(200);
    expect((await regRes.json()).hasFcmToken).toBe(true);

    // Seed an active product & unacknowledged order
    await Product.create({
      id: 'p01',
      handle: 'silver-ring',
      title: 'Signature Silver Ring',
      setting: '925',
      family: 'halo',
      band: 'slim',
      cat: 'ladies',
      kind: 'ring',
      aud: 'women',
      stones: ['emerald'],
      base: 9999,
      sizes: ['7'],
      variants: [{ sku: 'SR-EME-7', stone: 'emerald', size: '7', price: 9999, stock: 2 }],
      photos: ['/images/products/emerald-halo-oval-ring-0.jpg'],
      status: 'active',
    });

    const createdOrder = await Order.create({
      orderNo: 'GSS-2001',
      items: [
        {
          productId: 'p01',
          sku: 'SR-EME-7',
          handle: 'silver-ring',
          title: 'Signature Silver Ring',
          stone: 'emerald',
          size: '7',
          qty: 1,
          price: 9999,
        },
      ],
      subtotal: 9999,
      discount: 0,
      shipping: 0,
      shippingLabel: 'Free standard delivery',
      total: 9999,
      payMethod: 'cod',
      payStatus: 'pending',
      fulfil: 'unfulfilled',
      contact: { email: 'buyer@example.com', phone: '03001234567' },
      address: { name: 'Hina Tariq', line1: 'Street 7', city: 'Lahore', country: 'PK' },
      timeline: [{ at: new Date(), text: 'Order placed' }],
      adminNotes: [],
      restocked: false,
    });

    // Push data builder formats all fields cleanly as strings for FCM data payload
    const pushData = buildNewOrderPushData({
      orderNo: createdOrder.orderNo,
      total: createdOrder.total,
      payMethod: createdOrder.payMethod,
      items: createdOrder.items,
      contact: createdOrder.contact,
      address: createdOrder.address,
      createdAt: createdOrder.createdAt,
    });
    expect(pushData).toMatchObject({
      type: 'NEW_ORDER',
      orderNo: 'GSS-2001',
      formattedTotal: 'Rs. 9,999',
      customerName: 'Hina Tariq',
      city: 'Lahore',
      payMethod: 'COD',
      itemCount: '1',
    });

    // Mobile list returns 1 unacknowledged order
    const listRes = await listMobileOrders(
      reqWith('http://localhost/api/mobile/orders?filter=unacknowledged', 'GET', { token })
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.counts.unacknowledged).toBe(1);
    expect(listJson.orders).toHaveLength(1);

    // Get single order detail
    const detailRes = await getMobileOrder(
      reqWith('http://localhost/api/mobile/orders/GSS-2001', 'GET', { token }),
      { params: Promise.resolve({ orderNo: 'GSS-2001' }) }
    );
    expect(detailRes.status).toBe(200);
    expect((await detailRes.json()).order.orderNo).toBe('GSS-2001');

    // Acknowledge silences alarm & sets ownerAcknowledgedAt
    const ackRes = await acknowledgeMobileOrder(
      reqWith('http://localhost/api/mobile/orders/GSS-2001/acknowledge', 'POST', { token }),
      { params: Promise.resolve({ orderNo: 'GSS-2001' }) }
    );
    expect(ackRes.status).toBe(200);
    const ackJson = await ackRes.json();
    expect(ackJson.ownerAcknowledgedAt).toBeTruthy();

    // Update order to cancelled restores stock atomically
    const cancelRes = await patchMobileOrder(
      reqWith('http://localhost/api/mobile/orders/GSS-2001', 'PATCH', {
        token,
        body: { fulfil: 'cancelled', adminNote: 'Customer requested cancellation' },
      }),
      { params: Promise.resolve({ orderNo: 'GSS-2001' }) }
    );
    expect(cancelRes.status).toBe(200);
    const reloadedProd = await Product.findOne({ id: 'p01' }).lean();
    expect(reloadedProd?.variants[0]?.stock).toBe(3);

    // Test push endpoint responds cleanly (503 when Firebase env is unset in unit tests)
    const testPushPreflight = await testPushOptions(
      reqWith('http://localhost/api/mobile/test-push', 'OPTIONS', { origin: 'https://localhost' })
    );
    expect(testPushPreflight.status).toBe(204);
    const prevFb = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const testPushRes = await sendMobileTestPush(
      reqWith('http://localhost/api/mobile/test-push', 'POST', { token })
    );
    expect(testPushRes.status).toBe(400);
    if (prevFb !== undefined) process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevFb;

    // Logout revokes token immediately
    const logoutRes = await mobileLogout(
      reqWith('http://localhost/api/mobile/auth/logout', 'POST', { token })
    );
    expect(logoutRes.status).toBe(200);

    const afterLogout = await listMobileOrders(
      reqWith('http://localhost/api/mobile/orders', 'GET', { token })
    );
    expect(afterLogout.status).toBe(401);
  });
});
