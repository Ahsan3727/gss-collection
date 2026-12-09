import crypto from 'node:crypto';
import { connectDB } from '@/lib/db';
import { OwnerDevice } from '@/lib/models/OwnerDevice';
import { formatMoney } from '@/lib/money';
import { reportError } from '@/lib/monitoring';
import type { OrderItemRecord, OrderRecord } from '@/lib/types';

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface AccessTokenCache {
  token: string;
  expiresAtMs: number;
}

let cachedGoogleToken: AccessTokenCache | null = null;

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function parseFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;

  try {
    const jsonText = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonText) as Partial<FirebaseServiceAccount>;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      return null;
    }
    return {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
      token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
    };
  } catch {
    return null;
  }
}

export function isPushConfigured(): boolean {
  return Boolean(parseFirebaseServiceAccount());
}

async function getGoogleAccessToken(sa: FirebaseServiceAccount): Promise<string> {
  if (cachedGoogleToken && cachedGoogleToken.expiresAtMs > Date.now() + 60_000) {
    return cachedGoogleToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Google OAuth token error (${res.status}): ${txt.slice(0, 180)}`);
    }

    const data = (await res.json()) as { access_token: string; expires_in?: number };
    cachedGoogleToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  } finally {
    clearTimeout(timeout);
  }
}

async function sendFcmDataMessage(
  sa: FirebaseServiceAccount,
  accessToken: string,
  fcmToken: string,
  data: Record<string, string>
): Promise<{ ok: true } | { ok: false; unregistered: boolean; error: string }> {
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          data,
          android: {
            priority: 'HIGH',
            ttl: '300s',
          },
        },
      }),
      signal: controller.signal,
    });

    if (res.ok) return { ok: true };

    const text = await res.text().catch(() => '');
    const unregistered =
      res.status === 404 ||
      text.includes('UNREGISTERED') ||
      text.includes('registration-token-not-registered');

    return {
      ok: false,
      unregistered,
      error: `FCM ${res.status}: ${text.slice(0, 180)}`,
    };
  } catch (err) {
    return {
      ok: false,
      unregistered: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface OrderPushPayload {
  orderNo: string;
  total: number;
  payMethod: OrderRecord['payMethod'];
  items: OrderItemRecord[];
  contact: OrderRecord['contact'];
  address: OrderRecord['address'];
  createdAt?: string | Date;
}

export function buildNewOrderPushData(order: OrderPushPayload): Record<string, string> {
  const first = order.items[0];
  const firstItemLabel = first
    ? `${first.title} (${first.stone}, Size ${first.size})`
    : 'Jewellery Order';

  return {
    type: 'NEW_ORDER',
    orderNo: String(order.orderNo),
    total: String(Math.round(order.total)),
    formattedTotal: formatMoney(order.total),
    customerName: String(order.address.name || 'Customer').slice(0, 100),
    city: String(order.address.city || '').slice(0, 80),
    phone: String(order.contact.phone || '').slice(0, 30),
    payMethod: String(order.payMethod || 'cod').toUpperCase(),
    itemCount: String(order.items.reduce((sum, i) => sum + (i.qty || 1), 0)),
    firstItem: firstItemLabel.slice(0, 140),
    createdAt: order.createdAt
      ? new Date(order.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Sends a high-priority data-only FCM push to every active owner Android device.
 * Never throws so order creation always succeeds cleanly.
 */
export async function sendNewOrderPush(
  order: OrderPushPayload
): Promise<{ sent: number; skipped: boolean; errors: string[] }> {
  const sa = parseFirebaseServiceAccount();
  if (!sa) return { sent: 0, skipped: true, errors: [] };

  try {
    await connectDB();
    const devices = await OwnerDevice.find({
      alertsEnabled: true,
      fcmToken: { $exists: true, $nin: ['', null] },
      expiresAt: { $gt: new Date() },
    }).lean();

    if (devices.length === 0) {
      return { sent: 0, skipped: false, errors: [] };
    }

    const accessToken = await getGoogleAccessToken(sa);
    const data = buildNewOrderPushData(order);

    let sent = 0;
    const errors: string[] = [];
    const staleDeviceIds: unknown[] = [];

    const results = await Promise.all(
      devices.map(async (dev) => {
        const res = await sendFcmDataMessage(sa, accessToken, String(dev.fcmToken), data);
        return { dev, res };
      })
    );

    for (const { dev, res } of results) {
      if (res.ok) {
        sent += 1;
      } else {
        errors.push(res.error);
        if (res.unregistered) staleDeviceIds.push(dev._id);
      }
    }

    if (staleDeviceIds.length > 0) {
      await OwnerDevice.updateMany(
        { _id: { $in: staleDeviceIds } },
        { $set: { fcmToken: '' } }
      ).catch(() => undefined);
    }

    return { sent, skipped: false, errors };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await reportError(err, { area: 'checkout', route: '/api/orders', level: 'error' }).catch(
      () => undefined
    );
    return { sent: 0, skipped: false, errors: [msg] };
  }
}

/**
 * Silences the alarm across all of the owner's other Android devices once acknowledged on one phone.
 */
export async function sendStopAlarmPush(
  orderNo: string,
  excludeDeviceId?: string
): Promise<{ sent: number; skipped: boolean }> {
  const sa = parseFirebaseServiceAccount();
  if (!sa) return { sent: 0, skipped: true };

  try {
    await connectDB();
    const query: Record<string, unknown> = {
      fcmToken: { $exists: true, $nin: ['', null] },
      expiresAt: { $gt: new Date() },
    };
    if (excludeDeviceId) {
      query._id = { $ne: excludeDeviceId };
    }
    const devices = await OwnerDevice.find(query).lean();
    if (devices.length === 0) return { sent: 0, skipped: false };

    const accessToken = await getGoogleAccessToken(sa);
    let sent = 0;
    await Promise.all(
      devices.map(async (dev) => {
        const res = await sendFcmDataMessage(sa, accessToken, String(dev.fcmToken), {
          type: 'STOP_ALARM',
          orderNo,
        });
        if (res.ok) sent += 1;
      })
    );
    return { sent, skipped: false };
  } catch {
    return { sent: 0, skipped: false };
  }
}

export async function sendTestAlarmPushToToken(
  fcmToken: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sa = parseFirebaseServiceAccount();
  if (!sa) {
    return {
      ok: false,
      error:
        'Firebase push is not configured on the server yet. Add FIREBASE_SERVICE_ACCOUNT_JSON in Hostinger environment variables.',
    };
  }
  if (!fcmToken.trim()) {
    return { ok: false, error: 'This device has not registered an FCM push token yet.' };
  }

  try {
    const accessToken = await getGoogleAccessToken(sa);
    const res = await sendFcmDataMessage(sa, accessToken, fcmToken.trim(), {
      type: 'NEW_ORDER',
      orderNo: 'GSS-TEST',
      total: '9999',
      formattedTotal: 'Rs. 9,999',
      customerName: 'Test Order Alarm',
      city: 'Lahore',
      phone: '+92 300 0000000',
      payMethod: 'COD',
      itemCount: '1',
      firstItem: 'Test 925 Silver Ring (Emerald, Size 7)',
      createdAt: new Date().toISOString(),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: res.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Push failed' };
  }
}
