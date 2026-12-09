import { Preferences } from '@capacitor/preferences';
import {
  DEFAULT_ALARM_CONFIG,
  type AlarmConfig,
  type MobileOrder,
  type MobileOrderCounts,
  type SessionState,
} from '../types';

const SESSION_KEY = 'gss_alert_session_v1';
const ALARM_CFG_KEY = 'gss_alert_alarm_cfg_v1';
export const DEFAULT_STORE_URL = 'https://gsscollection.com';

export function normalizeStoreUrl(raw: string): string {
  const clean = (raw || DEFAULT_STORE_URL).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(clean)) return `https://${clean}`;
  return clean;
}

export function formatPKR(amount: number): string {
  return `Rs. ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
}

export function buildWhatsAppHref(phone: string, text: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  let normalized = digits.replace(/^\+/, '');
  if (normalized.startsWith('03') && normalized.length === 11) {
    normalized = `92${normalized.slice(1)}`;
  }
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export async function saveSession(session: SessionState): Promise<void> {
  await Preferences.set({ key: SESSION_KEY, value: JSON.stringify(session) });
}

export async function loadSession(): Promise<SessionState | null> {
  const { value } = await Preferences.get({ key: SESSION_KEY });
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as SessionState;
    if (!parsed.token || !parsed.storeUrl) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await Preferences.remove({ key: SESSION_KEY });
}

export async function saveAlarmConfig(cfg: AlarmConfig): Promise<void> {
  await Preferences.set({ key: ALARM_CFG_KEY, value: JSON.stringify(cfg) });
}

export async function loadAlarmConfig(): Promise<AlarmConfig> {
  const { value } = await Preferences.get({ key: ALARM_CFG_KEY });
  if (!value) return DEFAULT_ALARM_CONFIG;
  try {
    return { ...DEFAULT_ALARM_CONFIG, ...(JSON.parse(value) as Partial<AlarmConfig>) };
  } catch {
    return DEFAULT_ALARM_CONFIG;
  }
}

async function apiFetch<T>(
  storeUrl: string,
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<T> {
  const base = normalizeStoreUrl(storeUrl);
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${base}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function loginMobile(
  storeUrl: string,
  email: string,
  password: string,
  deviceName: string,
  fcmToken?: string
) {
  return apiFetch<{
    success: boolean;
    token: string;
    admin: { email: string; name: string; role: string };
    pushConfigured: boolean;
  }>(storeUrl, '/api/mobile/auth/login', {
    method: 'POST',
    body: { email, password, deviceName, fcmToken },
  });
}

export async function logoutMobile(session: SessionState): Promise<void> {
  await apiFetch(session.storeUrl, '/api/mobile/auth/logout', {
    method: 'POST',
    token: session.token,
  }).catch(() => undefined);
}

export async function registerDeviceFcm(
  session: SessionState,
  fcmToken: string,
  deviceName?: string,
  alertsEnabled = true
) {
  return apiFetch<{
    success: boolean;
    hasFcmToken: boolean;
    alertsEnabled: boolean;
    pushConfigured: boolean;
  }>(session.storeUrl, '/api/mobile/devices/register', {
    method: 'POST',
    token: session.token,
    body: { fcmToken, deviceName, alertsEnabled },
  });
}

export async function fetchMobileOrders(
  session: SessionState,
  filter: 'unacknowledged' | 'unfulfilled' | 'all' = 'all'
) {
  return apiFetch<{
    orders: MobileOrder[];
    counts: MobileOrderCounts;
    pushConfigured: boolean;
  }>(session.storeUrl, `/api/mobile/orders?filter=${filter}&limit=30`, {
    token: session.token,
  });
}

export async function fetchMobileOrder(session: SessionState, orderNo: string) {
  return apiFetch<{ order: MobileOrder }>(
    session.storeUrl,
    `/api/mobile/orders/${encodeURIComponent(orderNo)}`,
    { token: session.token }
  );
}

export async function acknowledgeMobileOrder(session: SessionState, orderNo: string) {
  return apiFetch<{ success: boolean; ownerAcknowledgedAt: string }>(
    session.storeUrl,
    `/api/mobile/orders/${encodeURIComponent(orderNo)}/acknowledge`,
    { method: 'POST', token: session.token }
  );
}

export async function updateMobileOrder(
  session: SessionState,
  orderNo: string,
  patch: {
    fulfil?: MobileOrder['fulfil'];
    payStatus?: MobileOrder['payStatus'];
    trackingCarrier?: string;
    trackingNumber?: string;
    adminNote?: string;
  }
) {
  return apiFetch<{ success: boolean; order: MobileOrder }>(
    session.storeUrl,
    `/api/mobile/orders/${encodeURIComponent(orderNo)}`,
    { method: 'PATCH', token: session.token, body: patch }
  );
}

export async function triggerTestPush(session: SessionState) {
  return apiFetch<{ success: boolean; message: string }>(
    session.storeUrl,
    '/api/mobile/test-push',
    { method: 'POST', token: session.token }
  );
}
