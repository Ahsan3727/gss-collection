export interface MobileOrderItem {
  productId: string;
  sku?: string;
  handle: string;
  title: string;
  stone: string;
  size: string;
  qty: number;
  price: number;
  photo?: string;
}

export interface MobileOrder {
  _id?: string;
  orderNo: string;
  items: MobileOrderItem[];
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  total: number;
  payMethod: 'cod' | 'bank';
  payStatus: 'pending' | 'paid' | 'refunded';
  fulfil: 'unfulfilled' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  tracking?: { carrier?: string; number?: string };
  contact: { email: string; phone: string };
  address: {
    name: string;
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    zip?: string;
    country: string;
  };
  note?: string;
  ownerAcknowledgedAt?: string | null;
  ownerAcknowledgedBy?: string;
  createdAt: string;
}

export interface MobileOrderCounts {
  unacknowledged: number;
  unfulfilled: number;
  total: number;
}

export interface SessionState {
  storeUrl: string;
  token: string;
  email: string;
  name: string;
  fcmToken?: string;
}

export interface AlarmConfig {
  overrideSilent: boolean;
  repeatMode: 'continuous' | 'interval5s';
  maxDurationSec: number;
}

export interface ActiveAlarmState {
  ringing: boolean;
  orderNo?: string;
  formattedTotal?: string;
  customerName?: string;
  city?: string;
  payMethod?: string;
  firstItem?: string;
  itemCount?: string;
}

export const DEFAULT_ALARM_CONFIG: AlarmConfig = {
  overrideSilent: true,
  repeatMode: 'continuous',
  maxDurationSec: 600,
};
