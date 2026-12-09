'use client';

import { useState } from 'react';
import type { EmailConfigStatus } from '@/lib/email';

export default function EmailNotificationsCard({
  status,
  fallbackEmail,
}: {
  status: EmailConfigStatus;
  fallbackEmail: string;
}) {
  const [recipient, setRecipient] = useState(status.notifyTo || fallbackEmail);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSendTest = async () => {
    setSending(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: recipient.trim() || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not send test email');
      setNotice(data.message || 'Test email sent.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send test email');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-labelledby="email-notifications-heading"
      className="bg-white border border-line p-5 md:p-6 text-xs space-y-4"
    >
      <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
        <div>
          <h2 id="email-notifications-heading" className="font-display text-lg font-medium text-ink">
            Order Email Alerts
          </h2>
          <p className="text-xs text-ink-2 mt-0.5">
            Instant owner alert &amp; customer confirmation emails via Hostinger SMTP.
          </p>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 text-[11px] uppercase tracking-wider font-semibold ${
            status.configured ? 'bg-emerald-50 text-ok' : 'bg-amber-50 text-gold'
          }`}
        >
          {status.configured ? 'SMTP Ready' : 'Needs Env Vars'}
        </span>
      </div>

      {status.configured ? (
        <div className="space-y-3">
          <div className="bg-ground border border-line p-3 space-y-1 text-xs">
            <p className="text-ink-2">
              Host: <span className="font-mono text-ink">{status.host}:{status.port}</span>
            </p>
            <p className="text-ink-2">
              Owner alerts sent to:{' '}
              <span className="font-semibold text-ink break-all">
                {status.notifyTo || fallbackEmail}
              </span>
            </p>
          </div>

          <div>
            <label htmlFor="st-test-email" className="block uppercase tracking-wider font-semibold text-ink mb-1">
              Test Recipient Email
            </label>
            <input
              id="st-test-email"
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="eshop@gsscollection.com"
              className="w-full min-w-0 px-3 py-2 min-h-[44px] border border-line text-base md:text-sm bg-white focus:outline-none focus:border-ink"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-error bg-red-50 border border-red-200 p-3">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-xs text-ok bg-emerald-50 border border-emerald-200 p-3 font-medium">
              {notice}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleSendTest()}
            disabled={sending}
            className="w-full bg-ink text-white min-h-[44px] px-4 uppercase tracking-[0.16em] font-semibold text-xs hover:bg-neutral-800 disabled:opacity-40 transition"
          >
            {sending ? 'Sending Test Alert...' : 'Send Test Order Alert'}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5 text-xs text-ink-2 leading-relaxed">
          <p>
            Add these environment variables in your Hostinger Node.js panel (and redeploy) to turn on automatic order &amp; inquiry emails:
          </p>
          <pre className="bg-ground border border-line p-3 font-mono text-[11px] text-ink overflow-x-auto leading-relaxed">
{`SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=eshop@gsscollection.com
SMTP_PASS=your_email_password
ORDER_NOTIFY_EMAIL=eshop@gsscollection.com`}
          </pre>
        </div>
      )}
    </section>
  );
}
