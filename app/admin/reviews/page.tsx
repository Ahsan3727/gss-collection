import { connectDB } from '@/lib/db';
import { requireAdminPage } from '@/lib/admin-auth';
import { Review } from '@/lib/models/Review';
import { Product } from '@/lib/models/Product';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import ReviewsClient, { type AdminReviewItem } from '@/components/admin/ReviewsClient';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  await requireAdminPage();
  await connectDB();

  const rawReviews = await Review.find().sort({ createdAt: -1 }).limit(100).lean();
  const productKeys = Array.from(new Set(rawReviews.map((r) => r.productId).filter(Boolean)));
  const products = productKeys.length
    ? await Product.find({
        $or: [{ id: { $in: productKeys } }, { handle: { $in: productKeys } }],
      })
        .select('id handle title')
        .lean()
    : [];

  const productMap = new Map<string, { title: string; handle: string }>();
  for (const p of products) {
    productMap.set(p.id, { title: p.title, handle: p.handle });
    productMap.set(p.handle, { title: p.title, handle: p.handle });
  }

  const initialReviews: AdminReviewItem[] = rawReviews.map((r) => {
    const prod = productMap.get(r.productId);
    const plain = JSON.parse(JSON.stringify(r)) as Omit<
      AdminReviewItem,
      'productTitle' | 'productHandle'
    >;
    return {
      ...plain,
      productTitle: prod?.title || r.productId,
      productHandle: prod?.handle || '',
    };
  });

  const pendingCount = initialReviews.filter((r) => !r.approved).length;

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10">
      <AdminPageHeader
        eyebrow="Customer Feedback"
        title="Review Moderation"
        subtitle={
          pendingCount > 0
            ? `${pendingCount} review${pendingCount === 1 ? '' : 's'} awaiting approval before appearing on the storefront.`
            : 'Approve, hide, or remove customer product reviews.'
        }
      />

      <ReviewsClient initialReviews={initialReviews} />
    </div>
  );
}
