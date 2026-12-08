'use client';

import { useState } from 'react';
import { useWishlist } from '@/lib/wishlist';

export default function WishlistHeartButton({
  handle,
  title,
  className = '',
}: {
  handle: string;
  title: string;
  className?: string;
}) {
  const { isSaved, toggle } = useWishlist();
  const saved = isSaved(handle);
  const [popping, setPopping] = useState(false);

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const nowSaved = toggle(handle);
    if (nowSaved) {
      setPopping(true);
      window.setTimeout(() => setPopping(false), 380);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
      className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${className}`}
    >
      <span
        className={`w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm border border-line/80 shadow-sm flex items-center justify-center transition-colors hover:border-ink ${
          saved ? 'text-ink border-ink' : 'text-ink-2 hover:text-ink'
        } ${popping ? 'animate-heart-pop' : ''}`}
      >
        <svg
          className="w-4 h-4"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
      </span>
    </button>
  );
}
