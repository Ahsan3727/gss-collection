import { afterEach, describe, expect, it, vi } from 'vitest';

const sendMailMock = vi.hoisted(() => vi.fn());

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
  },
}));

import {
  buildCustomerOrderEmail,
  buildOwnerInquiryEmail,
  buildOwnerOrderEmail,
  escapeHtml,
  resolveSmtpConfig,
  sendOrderNotifications,
} from '@/lib/email';
import type { OrderEmailPayload } from '@/lib/email';

const sampleOrder: OrderEmailPayload = {
  orderNo: 'GSS-1042',
  accessToken: 'tok_secret123',
  items: [
    {
      productId: 'p01',
      sku: 'RING-EME-7',
      handle: 'emerald-ring',
      title: 'Atelier Emerald Ring',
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
  contact: {
    email: 'buyer@example.com',
    phone: '03001234567',
  },
  address: {
    name: 'Ayesha <script>alert(1)</script>',
    line1: 'House 12, Gulberg',
    city: 'Lahore',
    country: 'PK',
  },
  note: 'Call before delivery & gift wrap',
};

const sampleSettings = {
  storeName: 'GSS Collection',
  contact: {
    email: 'eshop@gsscollection.com',
    phone: '+92 300 7654321',
    hours: 'Mon - Sat',
    address: 'Lahore',
  },
  bank: {
    bankName: 'Meezan Bank',
    accountTitle: 'GSS Collection',
    accountNumber: 'PK12MEZN0000123456789',
  },
};

afterEach(() => {
  sendMailMock.mockReset();
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_SECURE;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_FROM;
  delete process.env.ORDER_NOTIFY_EMAIL;
});

describe('SMTP order & inquiry email notifications', () => {
  it('escapes HTML entities safely', () => {
    expect(escapeHtml(`<img src="x" onerror='y'> & ok`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;y&#39;&gt; &amp; ok'
    );
  });

  it('builds owner order alert with escaped HTML, admin link, WhatsApp link, and FREE delivery', () => {
    const mail = buildOwnerOrderEmail(sampleOrder, 'https://gsscollection.com');
    expect(mail.subject).toContain('GSS-1042');
    expect(mail.subject).toContain('Rs. 9,999');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).toContain('https://gsscollection.com/admin/orders/GSS-1042');
    expect(mail.html).toContain('https://wa.me/923001234567');
    expect(mail.html).toContain('FREE');
    expect(mail.text).toContain('GSS-1042');
  });

  it('builds customer confirmation email for both COD and Bank Transfer with receipt & track links', () => {
    const codMail = buildCustomerOrderEmail(sampleOrder, sampleSettings, 'https://gsscollection.com');
    expect(codMail.subject).toContain('GSS-1042');
    expect(codMail.html).toContain('Cash on Delivery (COD)');
    expect(codMail.html).toContain('https://gsscollection.com/order/GSS-1042?t=tok_secret123');
    expect(codMail.html).toContain('https://gsscollection.com/track-order');

    const bankMail = buildCustomerOrderEmail(
      { ...sampleOrder, payMethod: 'bank' },
      sampleSettings,
      'https://gsscollection.com'
    );
    expect(bankMail.html).toContain('Direct Bank Transfer Instructions');
    expect(bankMail.html).toContain('PK12MEZN0000123456789');
  });

  it('builds owner inquiry alert email cleanly', () => {
    const mail = buildOwnerInquiryEmail(
      {
        name: 'Bilal',
        email: 'bilal@example.com',
        phone: '03211234567',
        message: 'Do you make custom size 11 rings?',
      },
      'https://gsscollection.com'
    );
    expect(mail.subject).toContain('Bilal');
    expect(mail.html).toContain('https://gsscollection.com/admin/inbox');
    expect(mail.html).toContain('https://wa.me/923211234567');
  });

  it('resolves Hostinger SMTP defaults and skips cleanly when SMTP credentials are absent', async () => {
    expect(resolveSmtpConfig()).toBeNull();
    const skippedRes = await sendOrderNotifications(sampleOrder, sampleSettings);
    expect(skippedRes.skipped).toBe(true);
    expect(sendMailMock).not.toHaveBeenCalled();

    process.env.SMTP_USER = 'eshop@gsscollection.com';
    process.env.SMTP_PASS = 'secret-pass';
    const cfg = resolveSmtpConfig();
    expect(cfg).toMatchObject({
      host: 'smtp.hostinger.com',
      port: 465,
      secure: true,
      user: 'eshop@gsscollection.com',
    });

    sendMailMock.mockResolvedValue({ messageId: 'ok-1' });
    const sentRes = await sendOrderNotifications(sampleOrder, sampleSettings);
    expect(sentRes).toEqual({
      ownerSent: true,
      customerSent: true,
      skipped: false,
      errors: [],
    });
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });

  it('never throws when SMTP fails on one or both emails', async () => {
    process.env.SMTP_USER = 'eshop@gsscollection.com';
    process.env.SMTP_PASS = 'secret-pass';

    sendMailMock
      .mockResolvedValueOnce({ messageId: 'owner-ok' })
      .mockRejectedValueOnce(new Error('SMTP temporary error'));

    const res = await sendOrderNotifications(sampleOrder, sampleSettings);
    expect(res.ownerSent).toBe(true);
    expect(res.customerSent).toBe(false);
    expect(res.errors).toContain('SMTP temporary error');
  });
});
