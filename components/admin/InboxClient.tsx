'use client';

import { useState } from 'react';
import { useSave } from '@/lib/use-save';
import { whatsappLink } from '@/lib/contact';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import type { MessageRecord } from '@/lib/types';

export default function InboxClient({ initialMessages }: { initialMessages: MessageRecord[] }) {
  const [messages, setMessages] = useState<MessageRecord[]>(initialMessages);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [deleteTarget, setDeleteTarget] = useState<MessageRecord | null>(null);
  const { status, error, run, retry } = useSave();

  const unreadCount = messages.filter((m) => !m.read).length;
  const visible = filter === 'unread' ? messages.filter((m) => !m.read) : messages;

  const toggleRead = (id: string, currentRead: boolean) => {
    const nextRead = !currentRead;
    void run(async () => {
      const res = await fetch('/api/admin/inbox', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, read: nextRead }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not update message status');
      setMessages((prev) => prev.map((m) => (m._id === id ? { ...m, read: nextRead } : m)));
    });
  };

  const handleDelete = (id: string) => {
    void run(async () => {
      const res = await fetch(`/api/admin/inbox?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not delete inquiry');
      setMessages((prev) => prev.filter((m) => m._id !== id));
    });
  };

  return (
    <div className="space-y-5">
      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`min-h-[44px] px-4 text-xs uppercase tracking-wider font-semibold border transition-colors ${
            filter === 'all'
              ? 'bg-ink text-white border-ink'
              : 'bg-white text-ink-2 border-line hover:border-ink hover:text-ink'
          }`}
        >
          All ({messages.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`min-h-[44px] px-4 text-xs uppercase tracking-wider font-semibold border transition-colors ${
            filter === 'unread'
              ? 'bg-ink text-white border-ink'
              : 'bg-white text-ink-2 border-line hover:border-ink hover:text-ink'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {status === 'error' && error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 p-4 text-xs"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void retry()}
            className="border border-red-300 bg-white px-4 min-h-[44px] text-xs font-semibold uppercase tracking-wider"
          >
            Retry
          </button>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="bg-white border border-line p-12 text-center text-ink-2 text-sm">
          {filter === 'unread'
            ? 'No unread inquiries right now.'
            : 'Your inquiry inbox is currently empty.'}
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((m) => {
            const waReply = m.phone
              ? whatsappLink(
                  m.phone,
                  `Assalam-o-Alaikum ${m.name}, thank you for contacting GSS Collection! Regarding your inquiry:`
                )
              : '';
            return (
              <article
                key={m._id}
                className={`bg-white border p-5 md:p-6 transition ${
                  !m.read ? 'border-ink shadow-sm' : 'border-line opacity-90'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-line pb-4 mb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-semibold text-ink text-sm">{m.name}</h2>
                      {!m.read && (
                        <span className="bg-ink text-white text-xs font-semibold uppercase px-2 py-0.5 tracking-wider">
                          New
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-2 mt-1">
                      <a href={`mailto:${m.email}`} className="underline hover:text-ink py-1">
                        {m.email}
                      </a>
                      {m.phone && (
                        <>
                          <span>·</span>
                          <a href={`tel:${m.phone}`} className="font-mono underline hover:text-ink py-1">
                            {m.phone}
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs text-ink-2 mr-1">
                      {new Date(m.createdAt).toLocaleString('en-PK')}
                    </span>
                    {waReply && (
                      <a
                        href={waReply}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs px-3.5 min-h-[44px] inline-flex items-center border border-ok text-ok hover:bg-emerald-50 uppercase tracking-wider font-semibold"
                      >
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={status === 'saving'}
                      onClick={() => toggleRead(m._id, m.read)}
                      className="text-xs px-3.5 min-h-[44px] border border-line uppercase tracking-wider font-semibold hover:border-ink disabled:opacity-50"
                    >
                      {m.read ? 'Mark Unread' : 'Mark Read'}
                    </button>
                    <button
                      type="button"
                      disabled={status === 'saving'}
                      onClick={() => setDeleteTarget(m)}
                      className="text-xs px-3.5 min-h-[44px] border border-red-200 text-error hover:bg-red-50 uppercase tracking-wider font-semibold disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <p className="text-sm text-ink leading-relaxed whitespace-pre-line">{m.message}</p>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete inquiry?"
        description={
          deleteTarget
            ? `Permanently delete the message from ${deleteTarget.name} (${deleteTarget.email})?`
            : ''
        }
        confirmLabel="Delete Inquiry"
        destructive
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget._id);
        }}
      />
    </div>
  );
}
