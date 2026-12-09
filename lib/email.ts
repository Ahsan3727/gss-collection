import nodemailer from 'nodemailer';
import { formatMoney } from '@/lib/money';
import { whatsappLink } from '@/lib/contact';
import { getSiteUrl } from '@/lib/env';
import { reportError } from '@/lib/monitoring';
import type { OrderItemRecord, OrderRecord, StoreSettingsData } from '@/lib/types';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface EmailConfigStatus {
  configured: boolean;
  host: string;
  port: number;
  from: string;
  notifyTo: string;
}

export interface OrderEmailResult {
  ownerSent: boolean;
  customerSent: boolean;
  skipped: boolean;
  errors: string[];
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveSmtpConfig(): SmtpConfig | null {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  if (!user || !pass) return null;

  const host = (process.env.SMTP_HOST || 'smtp.hostinger.com').trim();
  const rawPort = parseInt(process.env.SMTP_PORT || '465', 10);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 465;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = secureEnv ? secureEnv === 'true' || secureEnv === '1' : port === 465;
  const from = (process.env.SMTP_FROM || `"GSS Collection" <${user}>`).trim();

  return { host, port, secure, user, pass, from };
}

export function resolveOwnerNotifyRecipients(settings?: Pick<StoreSettingsData, 'contact'>): string[] {
  const explicit = (process.env.ORDER_NOTIFY_EMAIL || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));
  if (explicit.length > 0) return Array.from(new Set(explicit));

  const fallbacks = [
    settings?.contact?.email?.trim(),
    process.env.ADMIN_EMAIL?.trim(),
    process.env.SMTP_USER?.trim(),
  ].filter((v): v is string => Boolean(v && v.includes('@')));

  return fallbacks.length > 0 ? [fallbacks[0]] : [];
}

export function getEmailConfigStatus(
  settings?: Pick<StoreSettingsData, 'contact'>
): EmailConfigStatus {
  const cfg = resolveSmtpConfig();
  const recipients = resolveOwnerNotifyRecipients(settings);
  return {
    configured: Boolean(cfg),
    host: cfg?.host || (process.env.SMTP_HOST || 'smtp.hostinger.com').trim(),
    port: cfg?.port || (parseInt(process.env.SMTP_PORT || '465', 10) || 465),
    from: cfg?.from || '',
    notifyTo: recipients.join(', '),
  };
}

function createTransporter(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });
}

function formatSizeLabel(size: string): string {
  if (size === 'adj') return 'Adjustable';
  if (size === 'one') return 'Single';
  return size;
}

function renderItemRowsHtml(items: OrderItemRecord[]): string {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #E2E2DF;color:#0B0B0B;font-size:14px;">
          <strong style="display:block;font-weight:600;">${escapeHtml(item.title)}</strong>
          <span style="color:#525252;font-size:12px;text-transform:capitalize;">
            ${escapeHtml(item.stone)} &middot; Size ${escapeHtml(formatSizeLabel(item.size))}${
              item.sku ? ` &middot; SKU ${escapeHtml(item.sku)}` : ''
            }
          </span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #E2E2DF;text-align:center;color:#0B0B0B;font-size:14px;">
          ${escapeHtml(item.qty)}
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #E2E2DF;text-align:right;color:#0B0B0B;font-size:14px;font-weight:600;white-space:nowrap;">
          ${escapeHtml(formatMoney(item.price * item.qty))}
        </td>
      </tr>`
    )
    .join('');
}

function renderItemLinesText(items: OrderItemRecord[]): string {
  return items
    .map(
      (item) =>
        `- ${item.title} (${item.stone}, Size ${formatSizeLabel(item.size)}) x${item.qty} = ${formatMoney(item.price * item.qty)}`
    )
    .join('\n');
}

export interface OrderEmailPayload {
  orderNo: string;
  accessToken?: string;
  items: OrderItemRecord[];
  subtotal: number;
  dealSavings?: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  shippingLabel?: string;
  total: number;
  payMethod: OrderRecord['payMethod'];
  contact: OrderRecord['contact'];
  address: OrderRecord['address'];
  note?: string;
  createdAt?: string | Date;
}

export function buildOwnerOrderEmail(
  order: OrderEmailPayload,
  siteUrl = getSiteUrl()
): { subject: string; html: string; text: string } {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  const payLabel = order.payMethod === 'bank' ? 'Bank Transfer' : 'Cash on Delivery (COD)';
  const adminOrderUrl = `${cleanSite}/admin/orders/${encodeURIComponent(order.orderNo)}`;
  const buyerWaHref = whatsappLink(
    order.contact.phone,
    `Assalam-o-Alaikum ${order.address.name}, thank you for your order ${order.orderNo} (${formatMoney(order.total)}) at GSS Collection! Please confirm your delivery address so we can dispatch your parcel.`
  );

  const subject = `New Order ${order.orderNo} · ${formatMoney(order.total)} (${order.payMethod.toUpperCase()}) — ${order.address.name}`;

  const addressFull = [
    order.address.line1,
    order.address.line2,
    order.address.city,
    order.address.state,
    order.address.zip,
    order.address.country,
  ]
    .filter(Boolean)
    .join(', ');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0B0B0B;">
    <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
      <div style="background:#0B0B0B;color:#FFFFFF;padding:24px;text-align:center;">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#D4D4D4;">New Order Arrived</p>
        <h1 style="margin:0;font-size:28px;font-weight:500;letter-spacing:1px;">${escapeHtml(order.orderNo)}</h1>
        <p style="margin:8px 0 0;font-size:18px;font-weight:700;">${escapeHtml(formatMoney(order.total))} &middot; ${escapeHtml(payLabel)}</p>
      </div>

      <div style="background:#FFFFFF;border:1px solid #E2E2DF;border-top:none;padding:24px;">
        <h2 style="margin:0 0 12px;font-size:13px;letter-spacing:1.4px;text-transform:uppercase;color:#525252;border-bottom:1px solid #E2E2DF;padding-bottom:8px;">Customer &amp; Delivery</h2>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Name:</strong> ${escapeHtml(order.address.name)}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Phone:</strong> <a href="tel:${escapeHtml(order.contact.phone)}" style="color:#0B0B0B;">${escapeHtml(order.contact.phone)}</a></p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Email:</strong> ${escapeHtml(order.contact.email)}</p>
        <p style="margin:0 0 12px;font-size:14px;"><strong>Address:</strong> ${escapeHtml(addressFull)}</p>
        ${
          order.note
            ? `<div style="background:#F5F5F3;border:1px solid #E2E2DF;padding:12px;margin-bottom:16px;font-size:13px;"><strong>Customer Note:</strong> ${escapeHtml(order.note)}</div>`
            : ''
        }

        <h2 style="margin:20px 0 10px;font-size:13px;letter-spacing:1.4px;text-transform:uppercase;color:#525252;border-bottom:1px solid #E2E2DF;padding-bottom:8px;">Ordered Items</h2>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          <thead>
            <tr>
              <th align="left" style="padding:8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#525252;border-bottom:1px solid #0B0B0B;">Piece</th>
              <th align="center" style="padding:8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#525252;border-bottom:1px solid #0B0B0B;">Qty</th>
              <th align="right" style="padding:8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#525252;border-bottom:1px solid #0B0B0B;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${renderItemRowsHtml(order.items)}
          </tbody>
        </table>

        <div style="margin-top:16px;padding-top:12px;border-top:1px solid #E2E2DF;font-size:14px;">
          <p style="margin:4px 0;display:flex;justify-content:space-between;"><span>Subtotal:</span> <strong>${escapeHtml(formatMoney(order.subtotal))}</strong></p>
          ${
            order.discount > 0
              ? `<p style="margin:4px 0;color:#1B6B3A;"><span>Discount (${escapeHtml(order.discountCode || 'PROMO')}):</span> <strong>&minus;${escapeHtml(formatMoney(order.discount))}</strong></p>`
              : ''
          }
          <p style="margin:4px 0;color:#1B6B3A;"><span>Delivery:</span> <strong>${order.shipping === 0 ? 'FREE' : escapeHtml(formatMoney(order.shipping))}</strong></p>
          <p style="margin:10px 0 0;font-size:17px;"><strong>Total Due: ${escapeHtml(formatMoney(order.total))}</strong></p>
        </div>

        <div style="margin-top:24px;text-align:center;">
          <a href="${escapeHtml(adminOrderUrl)}" style="display:inline-block;background:#0B0B0B;color:#FFFFFF;text-decoration:none;padding:13px 24px;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;margin:4px;">
            Open Order in Admin &rarr;
          </a>
          ${
            buyerWaHref
              ? `<a href="${escapeHtml(buyerWaHref)}" style="display:inline-block;background:#1B6B3A;color:#FFFFFF;text-decoration:none;padding:13px 24px;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;margin:4px;">
                  Confirm on WhatsApp
                </a>`
              : ''
          }
        </div>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    `NEW ORDER RECEIVED — ${order.orderNo}`,
    `Total: ${formatMoney(order.total)} (${payLabel})`,
    '',
    `Customer: ${order.address.name}`,
    `Phone: ${order.contact.phone}`,
    `Email: ${order.contact.email}`,
    `Address: ${addressFull}`,
    order.note ? `Note: ${order.note}` : '',
    '',
    'Items:',
    renderItemLinesText(order.items),
    '',
    `Subtotal: ${formatMoney(order.subtotal)}`,
    order.discount > 0 ? `Discount (${order.discountCode || 'PROMO'}): -${formatMoney(order.discount)}` : '',
    `Delivery: ${order.shipping === 0 ? 'FREE' : formatMoney(order.shipping)}`,
    `Total: ${formatMoney(order.total)}`,
    '',
    `Open in Admin: ${adminOrderUrl}`,
    buyerWaHref ? `Confirm on WhatsApp: ${buyerWaHref}` : '',
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

export function buildCustomerOrderEmail(
  order: OrderEmailPayload,
  settings: Pick<StoreSettingsData, 'storeName' | 'bank' | 'contact'>,
  siteUrl = getSiteUrl()
): { subject: string; html: string; text: string } {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  const storeName = settings.storeName || 'GSS Collection';
  const receiptUrl = order.accessToken
    ? `${cleanSite}/order/${encodeURIComponent(order.orderNo)}?t=${encodeURIComponent(order.accessToken)}`
    : `${cleanSite}/track-order`;
  const trackUrl = `${cleanSite}/track-order?orderNo=${encodeURIComponent(order.orderNo)}&contact=${encodeURIComponent(order.contact.email)}`;
  const storeWaHref = whatsappLink(
    settings.contact?.phone || '',
    `Hello ${storeName}! I placed order ${order.orderNo} (${formatMoney(order.total)}).`
  );

  const subject = `Order Confirmed: ${order.orderNo} — ${storeName}`;
  const isBank = order.payMethod === 'bank';

  const paymentBoxHtml = isBank
    ? `<div style="background:#FFFBEB;border:1px solid #FDE68A;padding:16px;margin:20px 0;font-size:13px;">
         <strong style="display:block;margin-bottom:6px;color:#0B0B0B;">Direct Bank Transfer Instructions</strong>
         <p style="margin:0 0 8px;color:#525252;">Please transfer <strong>${escapeHtml(formatMoney(order.total))}</strong> to our official account and share the receipt on WhatsApp:</p>
         <p style="margin:2px 0;"><strong>Bank:</strong> ${escapeHtml(settings.bank?.bankName || 'Meezan Bank')}</p>
         <p style="margin:2px 0;"><strong>Account Title:</strong> ${escapeHtml(settings.bank?.accountTitle || storeName)}</p>
         ${
           settings.bank?.accountNumber
             ? `<p style="margin:2px 0;"><strong>Account / IBAN:</strong> <span style="font-family:monospace;font-weight:700;">${escapeHtml(settings.bank.accountNumber)}</span></p>`
             : ''
         }
       </div>`
    : `<div style="background:#F5F5F3;border:1px solid #E2E2DF;padding:16px;margin:20px 0;font-size:13px;color:#525252;">
         <strong style="display:block;margin-bottom:4px;color:#0B0B0B;">Cash on Delivery (COD)</strong>
         Please keep <strong>${escapeHtml(formatMoney(order.total))}</strong> ready when our courier arrives. Our studio will confirm your order before dispatch.
       </div>`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0B0B0B;">
    <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
      <div style="background:#0B0B0B;color:#FFFFFF;padding:28px 24px;text-align:center;">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#D4D4D4;">${escapeHtml(storeName)}</p>
        <h1 style="margin:0;font-size:26px;font-weight:400;">Thank you for your order</h1>
        <p style="margin:8px 0 0;font-size:14px;color:#E5E5E5;">Order Reference: <strong>${escapeHtml(order.orderNo)}</strong></p>
      </div>

      <div style="background:#FFFFFF;border:1px solid #E2E2DF;border-top:none;padding:24px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#525252;">
          Dear <strong style="color:#0B0B0B;">${escapeHtml(order.address.name)}</strong>,<br/>
          We have received your order for handcrafted 925 sterling silver jewellery. Every piece is inspected and packed in our signature velvet gift box with free insured delivery.
        </p>

        ${paymentBoxHtml}

        <h2 style="margin:20px 0 10px;font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:#525252;border-bottom:1px solid #E2E2DF;padding-bottom:8px;">Order Summary</h2>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          <tbody>
            ${renderItemRowsHtml(order.items)}
          </tbody>
        </table>

        <div style="margin-top:16px;padding-top:12px;border-top:1px solid #E2E2DF;font-size:14px;">
          <p style="margin:4px 0;">Subtotal: <strong>${escapeHtml(formatMoney(order.subtotal))}</strong></p>
          ${
            order.discount > 0
              ? `<p style="margin:4px 0;color:#1B6B3A;">Discount: <strong>&minus;${escapeHtml(formatMoney(order.discount))}</strong></p>`
              : ''
          }
          <p style="margin:4px 0;color:#1B6B3A;">Delivery: <strong>${order.shipping === 0 ? 'FREE' : escapeHtml(formatMoney(order.shipping))}</strong></p>
          <p style="margin:10px 0 0;font-size:17px;"><strong>Total: ${escapeHtml(formatMoney(order.total))}</strong></p>
        </div>

        <div style="margin-top:24px;text-align:center;">
          <a href="${escapeHtml(receiptUrl)}" style="display:inline-block;background:#0B0B0B;color:#FFFFFF;text-decoration:none;padding:13px 24px;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;margin:4px;">
            View Order Receipt
          </a>
          <a href="${escapeHtml(trackUrl)}" style="display:inline-block;border:1px solid #0B0B0B;color:#0B0B0B;text-decoration:none;padding:12px 22px;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;margin:4px;">
            Track Delivery
          </a>
        </div>

        ${
          storeWaHref
            ? `<p style="margin:20px 0 0;text-align:center;font-size:12px;color:#525252;">Need help? <a href="${escapeHtml(storeWaHref)}" style="color:#1B6B3A;font-weight:600;">Chat with us on WhatsApp</a></p>`
            : ''
        }
      </div>

      <p style="text-align:center;font-size:11px;color:#6E6E6E;margin-top:16px;">
        &copy; ${new Date().getFullYear()} ${escapeHtml(storeName)} &middot; Hallmarked 925 Sterling Silver
      </p>
    </div>
  </body>
</html>`;

  const text = [
    `Thank you for your order with ${storeName}!`,
    `Order Reference: ${order.orderNo}`,
    '',
    'Items:',
    renderItemLinesText(order.items),
    '',
    `Subtotal: ${formatMoney(order.subtotal)}`,
    order.discount > 0 ? `Discount: -${formatMoney(order.discount)}` : '',
    `Delivery: ${order.shipping === 0 ? 'FREE' : formatMoney(order.shipping)}`,
    `Total: ${formatMoney(order.total)}`,
    '',
    isBank
      ? `Bank Transfer: ${settings.bank?.bankName || ''} | ${settings.bank?.accountTitle || storeName}${settings.bank?.accountNumber ? ` | ${settings.bank.accountNumber}` : ''}`
      : `Cash on Delivery: Please keep ${formatMoney(order.total)} ready at delivery.`,
    '',
    `View Receipt: ${receiptUrl}`,
    `Track Order: ${trackUrl}`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

export function buildOwnerInquiryEmail(
  inquiry: { name: string; email: string; phone?: string; message: string },
  siteUrl = getSiteUrl()
): { subject: string; html: string; text: string } {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  const inboxUrl = `${cleanSite}/admin/inbox`;
  const waHref = inquiry.phone
    ? whatsappLink(
        inquiry.phone,
        `Assalam-o-Alaikum ${inquiry.name}, thank you for reaching out to GSS Collection!`
      )
    : null;

  const subject = `New Store Inquiry from ${inquiry.name} — GSS Collection`;
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0B0B0B;">
    <div style="max-width:580px;margin:0 auto;padding:24px 16px;">
      <div style="background:#0B0B0B;color:#FFFFFF;padding:20px 24px;">
        <p style="margin:0 0 4px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#D4D4D4;">New Customer Message</p>
        <h1 style="margin:0;font-size:22px;font-weight:500;">${escapeHtml(inquiry.name)}</h1>
      </div>
      <div style="background:#FFFFFF;border:1px solid #E2E2DF;border-top:none;padding:24px;">
        <p style="margin:0 0 6px;font-size:14px;"><strong>Email:</strong> <a href="mailto:${escapeHtml(inquiry.email)}" style="color:#0B0B0B;">${escapeHtml(inquiry.email)}</a></p>
        ${
          inquiry.phone
            ? `<p style="margin:0 0 12px;font-size:14px;"><strong>Phone:</strong> <a href="tel:${escapeHtml(inquiry.phone)}" style="color:#0B0B0B;">${escapeHtml(inquiry.phone)}</a></p>`
            : ''
        }
        <div style="background:#F5F5F3;border:1px solid #E2E2DF;padding:16px;margin:16px 0;font-size:14px;line-height:1.6;white-space:pre-line;">${escapeHtml(inquiry.message)}</div>
        <div style="margin-top:20px;">
          <a href="${escapeHtml(inboxUrl)}" style="display:inline-block;background:#0B0B0B;color:#FFFFFF;text-decoration:none;padding:12px 20px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;margin-right:8px;">
            Open Admin Inbox &rarr;
          </a>
          ${
            waHref
              ? `<a href="${escapeHtml(waHref)}" style="display:inline-block;background:#1B6B3A;color:#FFFFFF;text-decoration:none;padding:12px 20px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;">
                  Reply on WhatsApp
                </a>`
              : ''
          }
        </div>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    `New Inquiry from ${inquiry.name}`,
    `Email: ${inquiry.email}`,
    inquiry.phone ? `Phone: ${inquiry.phone}` : '',
    '',
    inquiry.message,
    '',
    `Admin Inbox: ${inboxUrl}`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

/**
 * Sends owner order-alert email + customer order-confirmation email safely.
 * Never throws so order checkout succeeds even if SMTP is temporarily unreachable or unconfigured.
 */
export async function sendOrderNotifications(
  order: OrderEmailPayload,
  settings: Pick<StoreSettingsData, 'storeName' | 'bank' | 'contact'>
): Promise<OrderEmailResult> {
  const cfg = resolveSmtpConfig();
  if (!cfg) {
    return { ownerSent: false, customerSent: false, skipped: true, errors: [] };
  }

  const siteUrl = getSiteUrl();
  const transporter = createTransporter(cfg);
  const ownerRecipients = resolveOwnerNotifyRecipients(settings);
  const ownerMail = buildOwnerOrderEmail(order, siteUrl);
  const customerMail = buildCustomerOrderEmail(order, settings, siteUrl);

  const tasks: Promise<{ kind: 'owner' | 'customer' }>[] = [];

  if (ownerRecipients.length > 0) {
    tasks.push(
      transporter
        .sendMail({
          from: cfg.from,
          to: ownerRecipients.join(', '),
          replyTo: order.contact.email,
          subject: ownerMail.subject,
          html: ownerMail.html,
          text: ownerMail.text,
        })
        .then(() => ({ kind: 'owner' as const }))
    );
  }

  if (order.contact.email && order.contact.email.includes('@')) {
    tasks.push(
      transporter
        .sendMail({
          from: cfg.from,
          to: order.contact.email,
          replyTo: ownerRecipients[0] || cfg.user,
          subject: customerMail.subject,
          html: customerMail.html,
          text: customerMail.text,
        })
        .then(() => ({ kind: 'customer' as const }))
    );
  }

  const settled = await Promise.allSettled(tasks);
  let ownerSent = false;
  let customerSent = false;
  const errors: string[] = [];

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      if (res.value.kind === 'owner') ownerSent = true;
      if (res.value.kind === 'customer') customerSent = true;
    } else {
      const msg = res.reason instanceof Error ? res.reason.message : String(res.reason);
      errors.push(msg);
      await reportError(res.reason, { area: 'checkout', route: '/api/orders', level: 'error' }).catch(
        () => undefined
      );
    }
  }

  return { ownerSent, customerSent, skipped: false, errors };
}

export async function sendInquiryNotification(
  inquiry: { name: string; email: string; phone?: string; message: string },
  settings?: Pick<StoreSettingsData, 'contact'>
): Promise<{ sent: boolean; skipped: boolean }> {
  const cfg = resolveSmtpConfig();
  if (!cfg) return { sent: false, skipped: true };

  const recipients = resolveOwnerNotifyRecipients(settings);
  if (recipients.length === 0) return { sent: false, skipped: true };

  try {
    const transporter = createTransporter(cfg);
    const mail = buildOwnerInquiryEmail(inquiry);
    await transporter.sendMail({
      from: cfg.from,
      to: recipients.join(', '),
      replyTo: inquiry.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    return { sent: true, skipped: false };
  } catch (err) {
    await reportError(err, { area: 'api', route: '/api/contact', level: 'error' }).catch(
      () => undefined
    );
    return { sent: false, skipped: false };
  }
}

export async function sendTestOrderEmail(
  targetEmail: string,
  settings: Pick<StoreSettingsData, 'storeName' | 'bank' | 'contact'>
): Promise<{ to: string }> {
  const cfg = resolveSmtpConfig();
  if (!cfg) {
    throw new Error(
      'SMTP is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in your Hostinger environment variables.'
    );
  }

  const to = targetEmail.trim();
  if (!to || !to.includes('@')) {
    throw new Error('Please provide a valid recipient email address.');
  }

  const sampleOrder: OrderEmailPayload = {
    orderNo: 'GSS-TEST',
    items: [
      {
        productId: 'test',
        handle: 'crimson-halo-ring',
        title: 'Test Order Notification — 925 Silver Ring',
        stone: 'emerald',
        size: '7',
        qty: 1,
        price: 9999,
      },
    ],
    subtotal: 9999,
    discount: 0,
    shipping: 0,
    shippingLabel: 'Free delivery',
    total: 9999,
    payMethod: 'cod',
    contact: {
      email: to,
      phone: settings.contact?.phone || '+92 300 0000000',
    },
    address: {
      name: 'Test Customer',
      line1: 'Sample Street 1',
      city: 'Lahore',
      country: 'PK',
    },
    note: 'This is a test alert sent from /admin/settings to verify your Hostinger SMTP connection.',
  };

  const mail = buildOwnerOrderEmail(sampleOrder);
  const transporter = createTransporter(cfg);
  await transporter.sendMail({
    from: cfg.from,
    to,
    subject: `[TEST] ${mail.subject}`,
    html: mail.html,
    text: mail.text,
  });

  return { to };
}
