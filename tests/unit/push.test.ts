import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCollectionHref } from '@/lib/collection-url';

const { findMock, updateManyMock, connectDBMock, reportErrorMock } = vi.hoisted(() => ({
  findMock: vi.fn(),
  updateManyMock: vi.fn(),
  connectDBMock: vi.fn(),
  reportErrorMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  connectDB: connectDBMock,
}));

vi.mock('@/lib/models/OwnerDevice', () => ({
  OwnerDevice: {
    find: findMock,
    updateMany: updateManyMock,
  },
}));

vi.mock('@/lib/monitoring', () => ({
  reportError: reportErrorMock,
}));

import {
  buildNewOrderPushData,
  isPushConfigured,
  parseFirebaseServiceAccount,
  sendNewOrderPush,
  sendStopAlarmPush,
  sendTestAlarmPushToToken,
} from '@/lib/push';

const { privateKey: TEST_RSA_PRIVATE_KEY } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const SAMPLE_SA_OBJ = {
  project_id: 'gss-test-project',
  client_email: 'fcm@gss-test-project.iam.gserviceaccount.com',
  private_key: TEST_RSA_PRIVATE_KEY,
  token_uri: 'https://oauth2.googleapis.com/token',
};

const SAMPLE_ORDER = {
  orderNo: 'GSS-202612-8801',
  total: 9999,
  payMethod: 'cod' as const,
  items: [
    {
      productId: 'p1',
      handle: 'emerald-ring',
      title: 'Emerald Halo Ring',
      stone: 'Emerald',
      size: '7',
      qty: 2,
      price: 4999,
    },
  ],
  contact: { email: 'buyer@example.com', phone: '+923001234567' },
  address: { name: 'Zainab Ali', line1: 'DHA Phase 5', city: 'Lahore', country: 'Pakistan' },
  createdAt: '2026-12-10T00:00:00.000Z',
};

describe('Firebase FCM push engine (lib/push.ts)', () => {
  const prevEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const originalFetch = global.fetch;

  beforeEach(() => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    vi.clearAllMocks();
    connectDBMock.mockResolvedValue(undefined);
    reportErrorMock.mockResolvedValue(undefined);
    updateManyMock.mockResolvedValue({ modifiedCount: 1 });
  });

  afterEach(() => {
    if (prevEnv === undefined) {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    } else {
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevEnv;
    }
    global.fetch = originalFetch;
  });

  it('parses raw JSON and base64 service accounts and rejects invalid inputs', () => {
    expect(isPushConfigured()).toBe(false);
    expect(parseFirebaseServiceAccount()).toBeNull();

    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = 'not-valid-json';
    expect(parseFirebaseServiceAccount()).toBeNull();

    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({ project_id: 'only-id' });
    expect(parseFirebaseServiceAccount()).toBeNull();

    const rawJson = JSON.stringify(SAMPLE_SA_OBJ);
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = rawJson;
    expect(isPushConfigured()).toBe(true);
    expect(parseFirebaseServiceAccount()?.project_id).toBe('gss-test-project');

    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = Buffer.from(rawJson, 'utf8').toString('base64');
    const parsedB64 = parseFirebaseServiceAccount();
    expect(parsedB64?.client_email).toBe(SAMPLE_SA_OBJ.client_email);
    expect(parsedB64?.private_key).toContain('BEGIN PRIVATE KEY');
  });

  it('builds structured NEW_ORDER push payload including empty-items fallback', () => {
    const data = buildNewOrderPushData(SAMPLE_ORDER);
    expect(data.type).toBe('NEW_ORDER');
    expect(data.orderNo).toBe('GSS-202612-8801');
    expect(data.payMethod).toBe('COD');
    expect(data.itemCount).toBe('2');
    expect(data.firstItem).toContain('Emerald Halo Ring');

    const empty = buildNewOrderPushData({ ...SAMPLE_ORDER, items: [] });
    expect(empty.firstItem).toBe('Jewellery Order');
    expect(empty.itemCount).toBe('0');
  });

  it('skips push gracefully when Firebase is not configured', async () => {
    const res1 = await sendNewOrderPush(SAMPLE_ORDER);
    expect(res1).toEqual({ sent: 0, skipped: true, errors: [] });

    const res2 = await sendStopAlarmPush('GSS-1');
    expect(res2).toEqual({ sent: 0, skipped: true });

    const res3 = await sendTestAlarmPushToToken('tok_123');
    expect(res3.ok).toBe(false);
  });

  it('sends NEW_ORDER pushes, prunes UNREGISTERED tokens, sends STOP_ALARM, and supports test push', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = Buffer.from(
      JSON.stringify(SAMPLE_SA_OBJ),
      'utf8'
    ).toString('base64');

    // Empty device list returns early
    findMock.mockReturnValueOnce({ lean: () => Promise.resolve([]) });
    expect(await sendNewOrderPush(SAMPLE_ORDER)).toEqual({ sent: 0, skipped: false, errors: [] });

    // Two active devices: one succeeds, one returns 404 UNREGISTERED and gets pruned
    findMock.mockReturnValueOnce({
      lean: () =>
        Promise.resolve([
          { _id: 'dev-good', fcmToken: 'fcm-token-good' },
          { _id: 'dev-stale', fcmToken: 'fcm-token-stale' },
        ]),
    });

    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-oauth-token', expires_in: 3600 }), {
          status: 200,
        });
      }
      const bodyStr = String(init?.body || '');
      if (bodyStr.includes('fcm-token-stale')) {
        return new Response(JSON.stringify({ error: { status: 'UNREGISTERED' } }), { status: 404 });
      }
      if (bodyStr.includes('fcm-token-fail')) {
        throw new Error('network timeout');
      }
      return new Response(JSON.stringify({ name: 'projects/gss-test-project/messages/1' }), {
        status: 200,
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const pushRes = await sendNewOrderPush(SAMPLE_ORDER);
    expect(pushRes.sent).toBe(1);
    expect(pushRes.skipped).toBe(false);
    expect(pushRes.errors).toHaveLength(1);
    expect(updateManyMock).toHaveBeenCalledWith(
      { _id: { $in: ['dev-stale'] } },
      { $set: { fcmToken: '' } }
    );

    // sendStopAlarmPush excludes initiating device and sends STOP_ALARM to secondary phone
    findMock.mockReturnValueOnce({
      lean: () => Promise.resolve([{ _id: 'dev-2', fcmToken: 'fcm-token-good' }]),
    });
    const stopRes = await sendStopAlarmPush('GSS-202612-8801', 'dev-1');
    expect(stopRes).toEqual({ sent: 1, skipped: false });

    // Empty stop push list
    findMock.mockReturnValueOnce({ lean: () => Promise.resolve([]) });
    expect(await sendStopAlarmPush('GSS-202612-8801')).toEqual({ sent: 0, skipped: false });

    // Test push: blank token rejected, valid token succeeds, network failure handled
    expect((await sendTestAlarmPushToToken('   ')).ok).toBe(false);
    expect(await sendTestAlarmPushToToken('fcm-token-good')).toEqual({ ok: true });
    const failRes = await sendTestAlarmPushToToken('fcm-token-fail');
    expect(failRes.ok).toBe(false);
  });

  it('catches DB errors cleanly without throwing during checkout', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify(SAMPLE_SA_OBJ);
    connectDBMock.mockRejectedValueOnce(new Error('mongo down'));

    const res = await sendNewOrderPush(SAMPLE_ORDER);
    expect(res.sent).toBe(0);
    expect(res.errors[0]).toContain('mongo down');
    expect(reportErrorMock).toHaveBeenCalled();

    connectDBMock.mockRejectedValueOnce(new Error('mongo down'));
    expect(await sendStopAlarmPush('GSS-1')).toEqual({ sent: 0, skipped: false });
  });
});

describe('Collection filter URL builder (lib/collection-url.ts)', () => {
  it('builds clean collection URLs and omits default parameters', () => {
    expect(buildCollectionHref('ladies', {})).toBe('/collections/ladies');
    expect(buildCollectionHref('ladies', { sort: 'newest', page: 1, inStock: false })).toBe(
      '/collections/ladies'
    );
    expect(
      buildCollectionHref('gents', {
        stone: 'Emerald',
        sort: 'price-asc',
        price: '5000-15000',
        inStock: true,
        page: 2,
      })
    ).toBe('/collections/gents?stone=Emerald&sort=price-asc&price=5000-15000&inStock=1&page=2');
  });
});
