import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-20">
      <div className="max-w-lg w-full text-center">
        <span className="font-display text-6xl md:text-7xl text-ink-3 font-light block mb-2">
          404
        </span>
        <span className="text-xs uppercase tracking-[0.2em] text-ink-2 font-semibold block mb-2">
          GSS Collection
        </span>
        <h1 className="font-display text-3xl md:text-4xl text-ink font-normal mb-4">
          Piece or Page Not Found
        </h1>
        <p className="text-ink-2 text-sm leading-relaxed mb-8">
          The jewellery piece or page you are looking for may have been retired, sold out, or moved.
          Explore our latest handcrafted 925 sterling silver pieces below.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Link
            href="/collections/all"
            className="btn-sheen bg-ink text-white text-xs uppercase tracking-[0.18em] px-6 min-h-[48px] inline-flex items-center justify-center font-medium hover:bg-neutral-800 transition text-center"
          >
            Browse All Jewellery
          </Link>
          <Link
            href="/deals"
            className="border border-ink text-ink text-xs uppercase tracking-[0.18em] px-6 min-h-[48px] inline-flex items-center justify-center font-medium hover:bg-ground transition text-center"
          >
            Today&apos;s Daily Deal
          </Link>
          <Link
            href="/"
            className="border border-line text-ink text-xs uppercase tracking-[0.18em] px-6 min-h-[48px] inline-flex items-center justify-center font-medium hover:border-ink transition text-center"
          >
            Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
