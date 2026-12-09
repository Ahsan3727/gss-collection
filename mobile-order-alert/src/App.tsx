import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  DEFAULT_STORE_URL,
  acknowledgeMobileOrder,
  buildWhatsAppHref,
  clearSession,
  fetchMobileOrder,
  fetchMobileOrders,
  formatPKR,
  loadAlarmConfig,
  loadSession,
  loginMobile,
  logoutMobile,
  normalizeStoreUrl,
  registerDeviceFcm,
  saveAlarmConfig,
  saveSession,
  triggerTestPush,
  updateMobileOrder,
} from './lib/api';
import { OrderAlarmBridge } from './native/orderAlarm';
import {
  DEFAULT_ALARM_CONFIG,
  type ActiveAlarmState,
  type AlarmConfig,
  type MobileOrder,
  type MobileOrderCounts,
  type SessionState,
} from './types';

function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-PK', { month: 'short', day: 'numeric' });
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<SessionState | null>(null);
  const [alarmConfig, setAlarmConfig] = useState<AlarmConfig>(DEFAULT_ALARM_CONFIG);

  // Login form state
  const [storeUrl, setStoreUrl] = useState(DEFAULT_STORE_URL);
  const [email, setEmail] = useState('eshop@gsscollection.com');
  const [password, setPassword] = useState('');
  const [deviceName, setDeviceName] = useState('Owner Android Phone');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  // Main app state
  const [tab, setTab] = useState<'orders' | 'settings'>('orders');
  const [filter, setFilter] = useState<'unacknowledged' | 'unfulfilled' | 'all'>('all');
  const [orders, setOrders] = useState<MobileOrder[]>([]);
  const [counts, setCounts] = useState<MobileOrderCounts>({
    unacknowledged: 0,
    unfulfilled: 0,
    total: 0,
  });
  const [pushConfigured, setPushConfigured] = useState(false);
  const [fcmToken, setFcmToken] = useState('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [syncError, setSyncError] = useState('');

  // Selected order detail + live alarm overlay
  const [selectedOrder, setSelectedOrder] = useState<MobileOrder | null>(null);
  const [updatingOrder, setUpdatingOrder] = useState(false);
  const [detailNotice, setDetailNotice] = useState('');
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmState>({ ringing: false });
  const [settingsNotice, setSettingsNotice] = useState('');

  const seenOrderNosRef = useRef<Set<string>>(new Set());
  const initialSyncDoneRef = useRef(false);

  // Hydrate saved session & alarm config on startup
  useEffect(() => {
    Promise.all([loadSession(), loadAlarmConfig()])
      .then(async ([savedSession, savedCfg]) => {
        setAlarmConfig(savedCfg);
        await OrderAlarmBridge.setAlarmConfig(savedCfg).catch(() => undefined);
        if (savedSession) {
          setSession(savedSession);
          setStoreUrl(savedSession.storeUrl);
          if (savedSession.fcmToken) setFcmToken(savedSession.fcmToken);
        }
        const ringing = await OrderAlarmBridge.isRinging().catch(() => ({ ringing: false }));
        if (ringing.ringing) setActiveAlarm(ringing);
      })
      .finally(() => setBooting(false));
  }, []);

  const syncOrders = useCallback(
    async (activeSession: SessionState, activeFilter = filter, triggerNewBeep = false) => {
      setLoadingOrders(true);
      setSyncError('');
      try {
        const data = await fetchMobileOrders(activeSession, activeFilter);
        setOrders(data.orders);
        setCounts(data.counts);
        setPushConfigured(data.pushConfigured);

        // Foreground backup detector: if a brand-new unacknowledged order arrives while app is open
        if (initialSyncDoneRef.current && triggerNewBeep) {
          const brandNew = data.orders.find(
            (o) => !o.ownerAcknowledgedAt && o.fulfil !== 'cancelled' && !seenOrderNosRef.current.has(o.orderNo)
          );
          if (brandNew) {
            const payload = {
              orderNo: brandNew.orderNo,
              formattedTotal: formatPKR(brandNew.total),
              customerName: brandNew.address.name,
              city: brandNew.address.city,
              payMethod: brandNew.payMethod.toUpperCase(),
              firstItem: brandNew.items[0]?.title || 'Jewellery Order',
              itemCount: String(brandNew.items.reduce((s, i) => s + i.qty, 0)),
            };
            await OrderAlarmBridge.startAlarm(payload).catch(() => undefined);
            setActiveAlarm({ ringing: true, ...payload });
          }
        }

        for (const o of data.orders) {
          seenOrderNosRef.current.add(o.orderNo);
        }
        initialSyncDoneRef.current = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to refresh orders';
        setSyncError(msg);
        if (msg.toLowerCase().includes('session expired') || msg.toLowerCase().includes('unauthorized')) {
          await clearSession();
          setSession(null);
        }
      } finally {
        setLoadingOrders(false);
      }
    },
    [filter]
  );

  // Open order detail, silence ringing alarm, and mark acknowledged on server
  const openOrderAndSilence = useCallback(
    async (orderOrNo: MobileOrder | string) => {
      if (!session) return;
      const orderNo = typeof orderOrNo === 'string' ? orderOrNo : orderOrNo.orderNo;

      await OrderAlarmBridge.stopAlarm(orderNo).catch(() => undefined);
      setActiveAlarm({ ringing: false });
      setDetailNotice('');

      if (typeof orderOrNo !== 'string') {
        setSelectedOrder(orderOrNo);
      }

      try {
        const [{ order }] = await Promise.all([
          fetchMobileOrder(session, orderNo),
          acknowledgeMobileOrder(session, orderNo).catch(() => undefined),
        ]);
        const updated: MobileOrder = {
          ...order,
          ownerAcknowledgedAt: order.ownerAcknowledgedAt || new Date().toISOString(),
        };
        setSelectedOrder(updated);
        setOrders((prev) => prev.map((o) => (o.orderNo === orderNo ? updated : o)));
        setCounts((prev) => ({
          ...prev,
          unacknowledged: Math.max(0, prev.unacknowledged - (order.ownerAcknowledgedAt ? 0 : 1)),
        }));
        if (Capacitor.isNativePlatform()) {
          await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
        }
      } catch (err) {
        setDetailNotice(err instanceof Error ? err.message : 'Failed to load full order');
      }
    },
    [session]
  );

  // Register Android FCM Push Notifications once signed in
  useEffect(() => {
    if (!session || !Capacitor.isNativePlatform()) return;

    let mounted = true;
    const setupPush = async () => {
      try {
        const perm = await PushNotifications.checkPermissions();
        if (perm.receive !== 'granted') {
          await PushNotifications.requestPermissions();
        }
        await PushNotifications.register();
      } catch {
        // User may grant permissions later from Settings
      }
    };

    const regHandle = PushNotifications.addListener('registration', async (tok) => {
      if (!mounted || !tok.value) return;
      setFcmToken(tok.value);
      const nextSession = { ...session, fcmToken: tok.value };
      setSession(nextSession);
      await saveSession(nextSession);
      await registerDeviceFcm(nextSession, tok.value, deviceName, true).catch(() => undefined);
    });

    const recvHandle = PushNotifications.addListener('pushNotificationReceived', async (notif) => {
      const data = (notif.data || {}) as Record<string, string>;
      if (data.type === 'NEW_ORDER' && data.orderNo) {
        setActiveAlarm({
          ringing: true,
          orderNo: data.orderNo,
          formattedTotal: data.formattedTotal || formatPKR(Number(data.total || 0)),
          customerName: data.customerName || 'Customer',
          city: data.city || '',
          payMethod: data.payMethod || 'COD',
          firstItem: data.firstItem || 'New Order',
          itemCount: data.itemCount || '1',
        });
        void syncOrders(session, filter, false);
      } else if (data.type === 'STOP_ALARM') {
        await OrderAlarmBridge.stopAlarm(data.orderNo).catch(() => undefined);
        setActiveAlarm({ ringing: false });
      }
    });

    const tapHandle = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = (action.notification.data || {}) as Record<string, string>;
      if (data.orderNo) {
        void openOrderAndSilence(data.orderNo);
      }
    });

    void setupPush();

    return () => {
      mounted = false;
      void regHandle.then((h) => h.remove());
      void recvHandle.then((h) => h.remove());
      void tapHandle.then((h) => h.remove());
    };
  }, [session, deviceName, filter, syncOrders, openOrderAndSilence]);

  // Foreground sync + check if launched from native notification "View Order"
  useEffect(() => {
    if (!session) return;

    const checkNativeLaunch = async () => {
      const ringing = await OrderAlarmBridge.isRinging().catch(() => ({ ringing: false }));
      setActiveAlarm(ringing);
      const pendingOrderNo = await OrderAlarmBridge.getPendingOrderToOpen().catch(() => undefined);
      if (pendingOrderNo && pendingOrderNo !== 'GSS-TEST') {
        void openOrderAndSilence(pendingOrderNo);
      }
    };

    void checkNativeLaunch();
    void syncOrders(session, filter, false);

    const pollTimer = window.setInterval(() => {
      void syncOrders(session, filter, true);
    }, 20000);

    const resumeHandle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void checkNativeLaunch();
        void syncOrders(session, filter, true);
      }
    });

    let removeStopListener: (() => void) | null = null;
    let removeStartListener: (() => void) | null = null;
    void OrderAlarmBridge.onAlarmStopped(() => {
      setActiveAlarm({ ringing: false });
    }).then((unsub) => {
      removeStopListener = unsub;
    });
    void OrderAlarmBridge.onAlarmStarted((state) => {
      if (state.ringing) {
        setActiveAlarm(state);
        void syncOrders(session, filter, false);
      }
    }).then((unsub) => {
      removeStartListener = unsub;
    });

    return () => {
      window.clearInterval(pollTimer);
      void resumeHandle.then((h) => h.remove());
      if (removeStopListener) removeStopListener();
      if (removeStartListener) removeStartListener();
    };
  }, [session, filter, syncOrders, openOrderAndSilence]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSigningIn(true);
    try {
      const cleanUrl = normalizeStoreUrl(storeUrl);
      const res = await loginMobile(cleanUrl, email.trim(), password, deviceName.trim() || 'Android Phone', fcmToken || undefined);
      const newSession: SessionState = {
        storeUrl: cleanUrl,
        token: res.token,
        email: res.admin.email,
        name: res.admin.name,
        fcmToken: fcmToken || undefined,
      };
      await saveSession(newSession);
      setSession(newSession);
      setPushConfigured(res.pushConfigured);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await OrderAlarmBridge.stopAlarm().catch(() => undefined);
    setActiveAlarm({ ringing: false });
    if (session) await logoutMobile(session);
    await clearSession();
    setSession(null);
    setSelectedOrder(null);
    setOrders([]);
    seenOrderNosRef.current.clear();
    initialSyncDoneRef.current = false;
  };

  const handleSilenceOnly = async () => {
    await OrderAlarmBridge.stopAlarm(activeAlarm.orderNo).catch(() => undefined);
    setActiveAlarm({ ringing: false });
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    }
  };

  const handleStatusUpdate = async (
    patch: Parameters<typeof updateMobileOrder>[2]
  ) => {
    if (!session || !selectedOrder || updatingOrder) return;
    setUpdatingOrder(true);
    setDetailNotice('');
    try {
      const res = await updateMobileOrder(session, selectedOrder.orderNo, patch);
      setSelectedOrder(res.order);
      setOrders((prev) => prev.map((o) => (o.orderNo === res.order.orderNo ? res.order : o)));
      setDetailNotice('Order updated cleanly.');
      void syncOrders(session, filter, false);
    } catch (err) {
      setDetailNotice(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setUpdatingOrder(false);
    }
  };

  const updateConfig = async (next: Partial<AlarmConfig>) => {
    const merged = { ...alarmConfig, ...next };
    setAlarmConfig(merged);
    await saveAlarmConfig(merged);
    await OrderAlarmBridge.setAlarmConfig(merged).catch(() => undefined);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-ink text-white flex flex-col items-center justify-center p-6">
        <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">GSS Collection</p>
        <p className="text-xl font-semibold tracking-wider mt-2">Order Alert</p>
      </div>
    );
  }

  // 1. Login Screen
  if (!session) {
    return (
      <div className="min-h-screen bg-ink text-white flex flex-col justify-center px-5 py-10">
        <div className="w-full max-w-sm mx-auto space-y-6">
          <div className="text-center">
            <span className="inline-block px-3 py-1 bg-white/10 text-[11px] uppercase tracking-[0.2em] text-neutral-200 mb-3">
              Store Owner Companion
            </span>
            <h1 className="text-3xl font-semibold tracking-wide">GSS Order Alert</h1>
            <p className="text-xs text-neutral-400 mt-1.5">
              Instant looping beep alarm &amp; live order summary for gsscollection.com
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className="bg-white text-ink p-5 space-y-4 shadow-2xl"
          >
            {authError && (
              <p role="alert" className="text-xs bg-red-50 border border-red-200 text-error p-3 font-medium">
                {authError}
              </p>
            )}

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink-2 mb-1">
                Website URL
              </label>
              <input
                type="url"
                required
                value={storeUrl}
                onChange={(e) => setStoreUrl(e.target.value)}
                className="w-full min-h-[46px] px-3 border border-line text-sm focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink-2 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[46px] px-3 border border-line text-sm focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink-2 mb-1">
                Admin Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full min-h-[46px] px-3 border border-line text-sm focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink-2 mb-1">
                Phone Label
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g. Owner Phone"
                className="w-full min-h-[46px] px-3 border border-line text-sm focus:outline-none focus:border-ink"
              />
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full min-h-[48px] bg-ink text-white text-xs uppercase tracking-[0.18em] font-semibold hover:bg-neutral-800 disabled:opacity-50"
            >
              {signingIn ? 'Signing In...' : 'Connect & Enable Alerts'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ground text-ink flex flex-col pb-20">
      {/* 2. Active Ringing Alarm Full-Screen Overlay */}
      {activeAlarm.ringing && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink text-white flex flex-col justify-between p-6"
        >
          <div className="text-center pt-6">
            <div className="w-20 h-20 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center mx-auto mb-4 animate-pulse">
              <span className="text-3xl" aria-hidden="true">🔔</span>
            </div>
            <p className="text-xs uppercase tracking-[0.24em] text-amber-300 font-semibold">
              New Order Arrived
            </p>
            <h1 className="text-4xl font-bold mt-2">{activeAlarm.orderNo || 'New Order'}</h1>
            <p className="text-2xl font-semibold text-emerald-300 mt-2">
              {activeAlarm.formattedTotal || ''}
            </p>
            {activeAlarm.payMethod && (
              <span className="inline-block mt-2 px-3 py-1 bg-white/10 text-xs uppercase tracking-widest">
                {activeAlarm.payMethod} · FREE DELIVERY
              </span>
            )}
          </div>

          <div className="bg-neutral-900 border border-neutral-700 p-5 space-y-2 text-sm">
            <p className="font-semibold text-white">
              {activeAlarm.customerName || 'Store Customer'}
              {activeAlarm.city ? ` · ${activeAlarm.city}` : ''}
            </p>
            {activeAlarm.firstItem && (
              <p className="text-neutral-300 text-xs leading-relaxed">
                {activeAlarm.firstItem}
                {activeAlarm.itemCount && Number(activeAlarm.itemCount) > 1
                  ? ` (+${Number(activeAlarm.itemCount) - 1} more)`
                  : ''}
              </p>
            )}
          </div>

          <div className="space-y-3 pb-4">
            {activeAlarm.orderNo && activeAlarm.orderNo !== 'GSS-TEST' ? (
              <button
                type="button"
                onClick={() => void openOrderAndSilence(activeAlarm.orderNo!)}
                className="w-full min-h-[56px] bg-white text-ink text-xs uppercase tracking-[0.18em] font-bold"
              >
                View Order &amp; Stop Alarm
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleSilenceOnly()}
              className="w-full min-h-[52px] border border-red-400 bg-red-600/20 text-red-100 text-xs uppercase tracking-[0.18em] font-semibold"
            >
              Silence Beep Manually
            </button>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-ink text-white px-4 h-14 flex items-center justify-between border-b border-neutral-800">
        <div>
          <p className="text-sm font-semibold tracking-wider uppercase leading-none">
            GSS Order Alert
          </p>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            {counts.unacknowledged > 0
              ? `${counts.unacknowledged} unviewed order${counts.unacknowledged === 1 ? '' : 's'}`
              : `${counts.unfulfilled} to pack · Live`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void syncOrders(session, filter, false)}
          disabled={loadingOrders}
          className="min-h-[40px] px-3 border border-neutral-700 text-xs uppercase tracking-wider text-neutral-200"
        >
          {loadingOrders ? 'Sync...' : 'Refresh'}
        </button>
      </header>

      {/* 3. Order Detail View */}
      {selectedOrder ? (
        <main className="p-4 space-y-4 max-w-xl w-full mx-auto">
          <button
            type="button"
            onClick={() => setSelectedOrder(null)}
            className="min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-semibold text-ink"
          >
            ← Back to Orders
          </button>

          {detailNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-ok text-xs p-3 font-medium">
              {detailNotice}
            </div>
          )}

          <div className="bg-white border border-line p-4 space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div>
                <h2 className="text-xl font-bold text-ink">{selectedOrder.orderNo}</h2>
                <p className="text-xs text-ink-2">
                  {new Date(selectedOrder.createdAt).toLocaleString('en-PK')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-ink">{formatPKR(selectedOrder.total)}</p>
                <span className="inline-block px-2 py-0.5 text-[11px] uppercase font-semibold bg-neutral-100 text-ink">
                  {selectedOrder.payMethod.toUpperCase()} · {selectedOrder.payStatus}
                </span>
              </div>
            </div>

            <div className="space-y-1 text-sm">
              <p className="font-semibold text-ink">{selectedOrder.address.name}</p>
              <p className="text-xs text-ink-2">{selectedOrder.contact.phone}</p>
              <p className="text-xs text-ink-2">{selectedOrder.contact.email}</p>
              <p className="text-xs text-ink-2 pt-1">
                {[
                  selectedOrder.address.line1,
                  selectedOrder.address.line2,
                  selectedOrder.address.city,
                  selectedOrder.address.state,
                  selectedOrder.address.country,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {selectedOrder.note && (
                <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 p-2.5 mt-2">
                  Note: {selectedOrder.note}
                </p>
              )}
            </div>

            {/* 1-tap Call / WhatsApp / Copy */}
            <div className="grid grid-cols-3 gap-2 pt-2">
              <a
                href={`tel:${selectedOrder.contact.phone}`}
                className="min-h-[44px] bg-ink text-white text-xs uppercase tracking-wider font-semibold flex items-center justify-center"
              >
                Call
              </a>
              <a
                href={buildWhatsAppHref(
                  selectedOrder.contact.phone,
                  `Assalam-o-Alaikum ${selectedOrder.address.name}, thank you for order ${selectedOrder.orderNo} (${formatPKR(selectedOrder.total)}) at GSS Collection! Please confirm your address for free dispatch.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] bg-ok text-white text-xs uppercase tracking-wider font-semibold flex items-center justify-center"
              >
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  const addr = `${selectedOrder.address.name}, ${selectedOrder.contact.phone}, ${selectedOrder.address.line1}, ${selectedOrder.address.city}`;
                  void navigator.clipboard?.writeText(addr);
                  setDetailNotice('Address copied to clipboard.');
                }}
                className="min-h-[44px] border border-line text-ink text-xs uppercase tracking-wider font-semibold"
              >
                Copy
              </button>
            </div>
          </div>

          {/* Items List */}
          <div className="bg-white border border-line p-4 space-y-3">
            <h3 className="text-xs uppercase tracking-wider font-semibold text-ink-2 border-b border-line pb-2">
              Ordered Items ({selectedOrder.items.length})
            </h3>
            <div className="divide-y divide-line">
              {selectedOrder.items.map((item, i) => (
                <div key={`${item.productId}-${i}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{item.title}</p>
                    <p className="text-xs text-ink-2 capitalize">
                      {item.stone} · Size {item.size === 'adj' ? 'Adjustable' : item.size === 'one' ? 'Single' : item.size} · Qty {item.qty}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-ink shrink-0">
                    {formatPKR(item.price * item.qty)}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-line text-xs space-y-1">
              <div className="flex justify-between text-ink-2">
                <span>Subtotal</span>
                <span>{formatPKR(selectedOrder.subtotal)}</span>
              </div>
              {selectedOrder.discount > 0 && (
                <div className="flex justify-between text-ok">
                  <span>Discount ({selectedOrder.discountCode || 'PROMO'})</span>
                  <span>−{formatPKR(selectedOrder.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-ok font-semibold">
                <span>Delivery</span>
                <span>{selectedOrder.shipping === 0 ? 'FREE' : formatPKR(selectedOrder.shipping)}</span>
              </div>
            </div>
          </div>

          {/* Quick Fulfillment Actions */}
          <div className="bg-white border border-line p-4 space-y-3">
            <h3 className="text-xs uppercase tracking-wider font-semibold text-ink-2">
              Update Status (Current: {selectedOrder.fulfil.toUpperCase()})
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(['processing', 'shipped', 'delivered', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={updatingOrder || selectedOrder.fulfil === st}
                  onClick={() => void handleStatusUpdate({ fulfil: st })}
                  className={`min-h-[44px] text-xs uppercase tracking-wider font-semibold border ${
                    selectedOrder.fulfil === st
                      ? 'bg-ink text-white border-ink'
                      : st === 'cancelled'
                      ? 'border-red-200 text-error bg-white'
                      : 'border-line text-ink bg-white'
                  } disabled:opacity-45`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={updatingOrder}
              onClick={() =>
                void handleStatusUpdate({
                  payStatus: selectedOrder.payStatus === 'paid' ? 'pending' : 'paid',
                })
              }
              className="w-full min-h-[44px] border border-ink text-ink text-xs uppercase tracking-wider font-semibold disabled:opacity-45"
            >
              Mark Payment as {selectedOrder.payStatus === 'paid' ? 'Pending' : 'Paid'}
            </button>
          </div>
        </main>
      ) : tab === 'orders' ? (
        /* 4. Live Orders List Tab */
        <main className="p-4 space-y-4 max-w-xl w-full mx-auto">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['unacknowledged', `New (${counts.unacknowledged})`],
                ['unfulfilled', `To Pack (${counts.unfulfilled})`],
                ['all', `All (${counts.total})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[44px] text-xs uppercase tracking-wider font-semibold border ${
                  filter === key
                    ? 'bg-ink text-white border-ink'
                    : 'bg-white text-ink-2 border-line'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {syncError && (
            <div role="alert" className="bg-red-50 border border-red-200 text-error text-xs p-3">
              {syncError}
            </div>
          )}

          {orders.length === 0 ? (
            <div className="bg-white border border-line p-10 text-center text-sm text-ink-2">
              {filter === 'unacknowledged'
                ? 'No unviewed orders right now. You are all caught up!'
                : 'No orders in this list yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => {
                const isNew = !o.ownerAcknowledgedAt && o.fulfil !== 'cancelled';
                return (
                  <button
                    key={o.orderNo}
                    type="button"
                    onClick={() => void openOrderAndSilence(o)}
                    className={`w-full text-left bg-white border p-4 space-y-2 transition ${
                      isNew ? 'border-ink ring-1 ring-ink shadow-sm' : 'border-line'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        {isNew && (
                          <span
                            aria-hidden="true"
                            className="w-2.5 h-2.5 rounded-full bg-error shrink-0"
                          />
                        )}
                        <span className="font-bold text-sm text-ink">{o.orderNo}</span>
                        <span className="text-xs text-ink-2">{timeAgo(o.createdAt)}</span>
                      </span>
                      <span className="font-bold text-sm text-ink">{formatPKR(o.total)}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-ink-2">
                      <span className="truncate">
                        {o.address.name} · {o.address.city}
                      </span>
                      <span className="uppercase font-semibold px-2 py-0.5 bg-ground text-ink shrink-0">
                        {o.fulfil}
                      </span>
                    </div>

                    <p className="text-xs text-ink-2 truncate">
                      {o.items[0]?.title}
                      {o.items.length > 1 ? ` +${o.items.length - 1} more` : ''} ·{' '}
                      {o.payMethod.toUpperCase()}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      ) : (
        /* 5. Alarm & Device Settings Tab */
        <main className="p-4 space-y-4 max-w-xl w-full mx-auto">
          <div className="bg-white border border-line p-4 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink border-b border-line pb-2">
              Order Alarm Behavior
            </h2>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Ring even on Silent / Vibrate</p>
                <p className="text-xs text-ink-2">Uses Android Alarm audio channel</p>
              </div>
              <input
                type="checkbox"
                checked={alarmConfig.overrideSilent}
                onChange={(e) => void updateConfig({ overrideSilent: e.target.checked })}
                className="w-5 h-5 accent-ink"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-semibold text-ink-2 mb-1.5">
                Beep Pattern
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['continuous', 'Continuous Beep'],
                    ['interval5s', 'Beep Every 5s'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void updateConfig({ repeatMode: mode })}
                    className={`min-h-[44px] text-xs font-semibold border ${
                      alarmConfig.repeatMode === mode
                        ? 'bg-ink text-white border-ink'
                        : 'bg-white text-ink border-line'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-semibold text-ink-2 mb-1.5">
                Auto-Stop Safety Timeout
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[120, 300, 600].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => void updateConfig({ maxDurationSec: sec })}
                    className={`min-h-[44px] text-xs font-semibold border ${
                      alarmConfig.maxDurationSec === sec
                        ? 'bg-ink text-white border-ink'
                        : 'bg-white text-ink border-line'
                    }`}
                  >
                    {sec / 60} min
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await OrderAlarmBridge.testAlarm();
                  const state = await OrderAlarmBridge.isRinging();
                  setActiveAlarm(
                    state.ringing
                      ? state
                      : {
                          ringing: true,
                          orderNo: 'GSS-TEST',
                          formattedTotal: 'Rs. 9,999',
                          customerName: 'Test Alarm',
                          city: 'Lahore',
                          payMethod: 'COD',
                          firstItem: 'Tap Silence Beep Manually below',
                          itemCount: '1',
                        }
                  );
                }}
                className="min-h-[46px] bg-ink text-white text-xs uppercase tracking-wider font-semibold"
              >
                Test Beep Right Now
              </button>
              <button
                type="button"
                onClick={async () => {
                  setSettingsNotice('');
                  try {
                    const r = await triggerTestPush(session);
                    setSettingsNotice(r.message);
                  } catch (err) {
                    setSettingsNotice(err instanceof Error ? err.message : 'Push test failed');
                  }
                }}
                className="min-h-[46px] border border-ink text-ink text-xs uppercase tracking-wider font-semibold"
              >
                Test Cloud Push
              </button>
            </div>

            {settingsNotice && (
              <p className="text-xs bg-ground border border-line p-3 text-ink">{settingsNotice}</p>
            )}
          </div>

          <div className="bg-white border border-line p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink border-b border-line pb-2">
              Device &amp; Connection
            </h2>
            <p className="text-ink-2">
              Store: <strong className="text-ink">{session.storeUrl}</strong>
            </p>
            <p className="text-ink-2">
              Account: <strong className="text-ink">{session.email}</strong>
            </p>
            <p className="text-ink-2">
              Server Firebase Push:{' '}
              <strong className={pushConfigured ? 'text-ok' : 'text-gold'}>
                {pushConfigured ? 'Active' : 'Add FIREBASE_SERVICE_ACCOUNT_JSON on Hostinger'}
              </strong>
            </p>
            <p className="text-ink-2">
              Device FCM Token:{' '}
              <strong className={fcmToken ? 'text-ok' : 'text-ink-2'}>
                {fcmToken ? 'Registered' : Capacitor.isNativePlatform() ? 'Pending google-services.json' : 'Web Preview Mode'}
              </strong>
            </p>

            {Capacitor.isNativePlatform() && (
              <button
                type="button"
                onClick={() => void OrderAlarmBridge.openBatterySettings()}
                className="w-full min-h-[44px] border border-ink text-ink uppercase tracking-wider font-semibold"
              >
                Allow Background Battery (Important)
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full min-h-[44px] border border-red-200 text-error uppercase tracking-wider font-semibold"
            >
              Sign Out &amp; Disable Alerts
            </button>
          </div>
        </main>
      )}

      {/* Bottom 2-Tab Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 bg-ink text-white border-t border-neutral-800 grid grid-cols-2 pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          onClick={() => {
            setSelectedOrder(null);
            setTab('orders');
          }}
          className={`min-h-[56px] text-xs uppercase tracking-wider font-semibold ${
            tab === 'orders' ? 'bg-neutral-900 text-white' : 'text-neutral-400'
          }`}
        >
          Orders {counts.unacknowledged > 0 ? `(${counts.unacknowledged})` : ''}
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedOrder(null);
            setTab('settings');
          }}
          className={`min-h-[56px] text-xs uppercase tracking-wider font-semibold ${
            tab === 'settings' ? 'bg-neutral-900 text-white' : 'text-neutral-400'
          }`}
        >
          Alarm Settings
        </button>
      </nav>
    </div>
  );
}
