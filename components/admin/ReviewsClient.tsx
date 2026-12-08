'use client';

import { useState } from 'react';
import Link from 'next/link';
import ConfirmDialog from '@/components/admin/ConfirmDialog';

export interface AdminReviewItem {
  _id: string;
  productId: string;
  productTitle: string;
  productHandle?: string;
  name: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt: string;
}

type ReviewFilter = 'all' | 'pending' | 'approved';

export default function ReviewsClient({
  initialReviews,
}: {
  initialReviews: AdminReviewItem[];
}) {
  const [reviews, setReviews] = useState<AdminReviewItem[]>(initialReviews);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminReviewItem | null>(null);

  const pendingCount = reviews.filter((r) => !r.approved).length;
  const approvedCount = reviews.filter((r) => r.approved).length;

  const visible = reviews.filter((r) => {
    if (filter === 'pending') return !r.approved;
    if (filter === 'approved') return r.approved;
    return true;
  });

  const handleToggleApprove = async (review: AdminReviewItem) => {
    setBusyId(review._id);
    setError('');
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(review._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved: !review.approved }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to update review');

      setReviews((prev) =>
        prev.map((item) =>
          item._id === review._id ? { ...item, approved: !review.approved } : item
        )
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update review');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (review: AdminReviewItem) => {
    setBusyId(review._id);
    setError('');
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(review._id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to delete review');

      setReviews((prev) => prev.filter((item) => item._id !== review._id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete review');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'all', label: `All (${reviews.length})` },
            { key: 'pending', label: `Pending (${pendingCount})` },
            { key: 'approved', label: `Approved (${approvedCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`min-h-[44px] px-4 text-xs uppercase tracking-wider font-semibold border transition-colors ${
              filter === tab.key
                ? 'bg-ink text-white border-ink'
                : 'bg-white text-ink-2 border-line hover:border-ink hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-error text-xs p-4">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="bg-white border border-line p-12 text-center text-sm text-ink-2">
          {filter === 'pending'
            ? 'No pending reviews awaiting moderation.'
            : 'No customer reviews in this view yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((rev) => {
            const isBusy = busyId === rev._id;
            return (
              <article
                key={rev._id}
                className={`bg-white border p-5 md:p-6 transition-colors ${
                  !rev.approved ? 'border-amber-400 shadow-sm' : 'border-line'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-line pb-4 mb-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-semibold text-sm text-ink">{rev.name}</span>
                      <span
                        aria-label={`${rev.rating} out of 5 stars`}
                        className="text-gold text-sm tracking-wider"
                      >
                        {'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}
                        {'☆'.repeat(Math.max(0, 5 - rev.rating))}
                      </span>
                      <span
                        className={`text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 ${
                          rev.approved
                            ? 'bg-emerald-50 text-ok'
                            : 'bg-amber-50 text-gold'
                        }`}
                      >
                        {rev.approved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
                      <span>Product:</span>
                      {rev.productHandle ? (
                        <Link
                          href={`/products/${rev.productHandle}`}
                          target="_blank"
                          className="underline text-ink hover:text-ink-2 font-medium"
                        >
                          {rev.productTitle} ↗
                        </Link>
                      ) : (
                        <span className="font-medium text-ink">{rev.productTitle}</span>
                      )}
                      <span>·</span>
                      <span>{new Date(rev.createdAt).toLocaleDateString('en-PK')}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleApprove(rev)}
                      className={`min-h-[44px] px-4 text-xs uppercase tracking-wider font-semibold transition-colors disabled:opacity-40 ${
                        rev.approved
                          ? 'border border-line text-ink hover:border-ink'
                          : 'bg-ink text-white hover:bg-neutral-800'
                      }`}
                    >
                      {isBusy ? 'Saving...' : rev.approved ? 'Hide Review' : 'Approve Review'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(rev)}
                      className="min-h-[44px] px-4 border border-red-200 text-error hover:bg-red-50 text-xs uppercase tracking-wider font-semibold disabled:opacity-40 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <p className="text-sm text-ink leading-relaxed whitespace-pre-line">{rev.comment}</p>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete customer review?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name}'s ${deleteTarget.rating}-star review on "${deleteTarget.productTitle}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Review"
        destructive
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
      />
    </div>
  );
}
