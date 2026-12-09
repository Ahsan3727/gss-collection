import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ActiveAlarmState, AlarmConfig } from '../types';

export interface OrderAlarmNativePlugin {
  startAlarm(options: {
    orderNo: string;
    formattedTotal: string;
    customerName: string;
    city: string;
    payMethod: string;
    firstItem: string;
    itemCount: string;
  }): Promise<{ started: boolean }>;
  stopAlarm(options?: { orderNo?: string }): Promise<{ stopped: boolean }>;
  isRinging(): Promise<ActiveAlarmState>;
  testAlarm(): Promise<{ started: boolean }>;
  setAlarmConfig(options: AlarmConfig): Promise<{ saved: boolean }>;
  openBatterySettings(): Promise<void>;
  getPendingOrderToOpen(): Promise<{ orderNo?: string }>;
  addListener(
    eventName: 'alarmStopped',
    listenerFunc: (data: { orderNo?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'alarmStarted',
    listenerFunc: (data: ActiveAlarmState) => void
  ): Promise<PluginListenerHandle>;
}

const NativeOrderAlarm = registerPlugin<OrderAlarmNativePlugin>('OrderAlarm');

// Lightweight Web Audio API repeating beep fallback when previewing in desktop browser
let webInterval: number | null = null;
let webRingingState: ActiveAlarmState = { ringing: false };

function playWebChimeOnce() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.24, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Ignore autoplay restriction in browser preview
  }
}

export const OrderAlarmBridge = {
  isNative(): boolean {
    return Capacitor.isNativePlatform();
  },

  async startAlarm(payload: {
    orderNo: string;
    formattedTotal: string;
    customerName: string;
    city: string;
    payMethod: string;
    firstItem: string;
    itemCount: string;
  }): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await NativeOrderAlarm.startAlarm(payload);
      return;
    }
    webRingingState = { ringing: true, ...payload };
    if (webInterval) window.clearInterval(webInterval);
    playWebChimeOnce();
    webInterval = window.setInterval(playWebChimeOnce, 2200);
  },

  async stopAlarm(orderNo?: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await NativeOrderAlarm.stopAlarm(orderNo ? { orderNo } : {});
      return;
    }
    if (webInterval) {
      window.clearInterval(webInterval);
      webInterval = null;
    }
    webRingingState = { ringing: false };
  },

  async isRinging(): Promise<ActiveAlarmState> {
    if (Capacitor.isNativePlatform()) {
      return NativeOrderAlarm.isRinging();
    }
    return webRingingState;
  },

  async testAlarm(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await NativeOrderAlarm.testAlarm();
      return;
    }
    await this.startAlarm({
      orderNo: 'GSS-TEST',
      formattedTotal: 'Rs. 9,999',
      customerName: 'Test Customer',
      city: 'Lahore',
      payMethod: 'COD',
      firstItem: 'Test 925 Silver Ring (Emerald, Size 7)',
      itemCount: '1',
    });
  },

  async setAlarmConfig(config: AlarmConfig): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await NativeOrderAlarm.setAlarmConfig(config);
    }
  },

  async openBatterySettings(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await NativeOrderAlarm.openBatterySettings();
    }
  },

  async getPendingOrderToOpen(): Promise<string | undefined> {
    if (Capacitor.isNativePlatform()) {
      const res = await NativeOrderAlarm.getPendingOrderToOpen();
      return res.orderNo || undefined;
    }
    return undefined;
  },

  async onAlarmStopped(listener: (data: { orderNo?: string }) => void): Promise<() => void> {
    if (!Capacitor.isNativePlatform()) return () => undefined;
    const handle = await NativeOrderAlarm.addListener('alarmStopped', listener);
    return () => {
      void handle.remove();
    };
  },

  async onAlarmStarted(listener: (data: ActiveAlarmState) => void): Promise<() => void> {
    if (!Capacitor.isNativePlatform()) return () => undefined;
    const handle = await NativeOrderAlarm.addListener('alarmStarted', listener);
    return () => {
      void handle.remove();
    };
  },
};
