import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApi } from '@/lib/admin-auth';
import { parseJsonBody } from '@/lib/http';
import { loadSettings } from '@/lib/settings';
import { resolveOwnerNotifyRecipients, sendTestOrderEmail } from '@/lib/email';
import { logAdminAction } from '@/lib/models/AuditLog';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

const testEmailSchema = z.object({
  to: z.string().email('Enter a valid email address').optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    const parsed = testEmailSchema.safeParse(bodyResult.data || {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || 'Invalid recipient email' },
        { status: 400 }
      );
    }

    const settings = await loadSettings();
    const target =
      parsed.data.to ||
      resolveOwnerNotifyRecipients(settings)[0] ||
      auth.user.email;

    const result = await sendTestOrderEmail(target, settings);

    await logAdminAction(
      auth.user.email,
      'test_email_sent',
      'Settings',
      result.to,
      undefined,
      clientIpFromRequest(req)
    );

    return NextResponse.json({
      success: true,
      message: `Test order alert email sent to ${result.to}. Check your inbox (and spam folder if testing for the first time).`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Could not send test email';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
