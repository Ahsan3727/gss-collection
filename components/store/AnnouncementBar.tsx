'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export interface AnnouncementMessage {
  text: string;
  href?: string;
  isDeal?: boolean;
}

const DEFAULT_MESSAGE: AnnouncementMessage = {
  text: 'Free delivery on every order — Cash on Delivery available across Pakistan',
};

export default function AnnouncementBar({
  text,
  href,
  messages,
}: {
  text?: string;
  href?: string;
  messages?: AnnouncementMessage[];
}) {
  const items: AnnouncementMessage[] =
    messages && messages.length > 0
      ? messages.filter((m) => m.text && m.text.trim().length > 0)
      : [{ text: text || DEFAULT_MESSAGE.text, href }];

  const safeItems = items.length > 0 ? items : [DEFAULT_MESSAGE];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (safeItems.length <= 1 || paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % safeItems.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [safeItems.length, paused]);

  const current = safeItems[index % safeItems.length] || DEFAULT_MESSAGE;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="bg-ink text-white text-xs tracking-wider uppercase py-2 px-3 text-center border-b border-neutral-800 print:hidden"
    >
      <div
        key={`${index}-${current.text}`}
        className={`max-w-site mx-auto flex items-center justify-center gap-2 ${
          index > 0 ? 'animate-hero-up' : ''
        }`}
      >
        {current.isDeal && (
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-amber-400 animate-pulse-soft shrink-0"
          />
        )}
        {current.href ? (
          <Link
            href={current.href}
            className="m-0 font-medium leading-snug hover:underline inline-block"
          >
            {current.text}
          </Link>
        ) : (
          <p className="m-0 font-medium leading-snug">{current.text}</p>
        )}
      </div>
    </div>
  );
}
