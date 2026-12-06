'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';

export default function AdminCredentialsCard({ currentEmail }: { currentEmail: string }) {
  const [savedEmail, setSavedEmail] = useState(currentEmail);
  const [newEmail, setNewEmail] = useState(currentEmail);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const inputClass =
    'w-full min-w-0 px-3 py-2 min-h-[44px] border border-line text-base md:text-sm bg-white focus:outline-none focus:border-ink';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const normalizedEmail = newEmail.trim().toLowerCase();
    const emailChanged = normalizedEmail !== savedEmail.toLowerCase();
    const passwordChanged = newPassword.length > 0;

    if (!emailChanged && !passwordChanged) {
      setError('Enter a new admin email address or a new password.');
      return;
    }

    if (passwordChanged && newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newEmail: normalizedEmail,
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        email?: string;
        emailChanged?: boolean;
        message?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Could not update admin credentials.');
        setSaving(false);
        return;
      }

      if (data.emailChanged) {
        await signOut({ callbackUrl: '/admin/login' });
        return;
      }

      if (data.email) {
        setSavedEmail(data.email);
        setNewEmail(data.email);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(data.message || 'Admin credentials updated successfully.');
    } catch {
      setError('Network error while updating credentials. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="admin-credentials-heading"
      className="max-w-3xl mt-8 bg-white border border-line p-5 md:p-6 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 mb-4">
        <div>
          <h2 id="admin-credentials-heading" className="font-display text-lg font-medium text-ink">
            Admin Login Credentials
          </h2>
          <p className="text-xs text-ink-2 mt-0.5">
            Update your admin login email or password. Signed in as{' '}
            <span className="font-medium text-ink">{savedEmail}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPasswords((v) => !v)}
          className="text-xs uppercase tracking-wider font-semibold text-ink-2 hover:text-ink underline min-h-[44px] inline-flex items-center px-2"
        >
          {showPasswords ? 'Hide Passwords' : 'Show Passwords'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3 font-medium">
          {error}
        </div>
      )}

      {notice && (
        <p role="status" className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 font-medium">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="admin-cred-email" className="block uppercase tracking-wider font-semibold text-ink mb-1">
              Admin Login Email
            </label>
            <input
              id="admin-cred-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              value={newEmail}
              onChange={(e) => {
                setError('');
                setNotice('');
                setNewEmail(e.target.value);
              }}
              className={inputClass}
            />
            <p className="text-xs text-ink-2 mt-1">
              Changing the email signs you out so you can log back in with the updated address.
            </p>
          </div>

          <div>
            <label htmlFor="admin-cred-current" className="block uppercase tracking-wider font-semibold text-ink mb-1">
              Current Password *
            </label>
            <input
              id="admin-cred-current"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => {
                setError('');
                setCurrentPassword(e.target.value);
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="admin-cred-new" className="block uppercase tracking-wider font-semibold text-ink mb-1">
              New Password (Optional)
            </label>
            <input
              id="admin-cred-new"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => {
                setError('');
                setNewPassword(e.target.value);
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="admin-cred-confirm" className="block uppercase tracking-wider font-semibold text-ink mb-1">
              Confirm New Password
            </label>
            <input
              id="admin-cred-confirm"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => {
                setError('');
                setConfirmPassword(e.target.value);
              }}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-ink text-white min-h-[48px] px-6 uppercase tracking-[0.18em] font-semibold text-xs hover:bg-neutral-800 disabled:opacity-40 transition"
        >
          {saving ? 'Updating Credentials...' : 'Update Admin Credentials'}
        </button>
      </form>
    </section>
  );
}
