'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function RouteProgress() {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);
  const prevPathRef = useRef(pathname);

  // Complete the bar whenever the pathname changes
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setProgress(100);
    hideRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);

    return () => {
      if (hideRef.current) window.clearTimeout(hideRef.current);
    };
  }, [pathname]);

  // Trigger on internal link clicks
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        if (dest.pathname === window.location.pathname) return;
      } catch {
        return;
      }

      if (hideRef.current) {
        window.clearTimeout(hideRef.current);
        hideRef.current = null;
      }
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
      }

      setVisible(true);
      setProgress(24);

      timerRef.current = window.setInterval(() => {
        setProgress((prev) => (prev < 86 ? prev + Math.max(2, (90 - prev) * 0.12) : prev));
      }, 180);
    };

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (hideRef.current) window.clearTimeout(hideRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-[80] h-[2px] pointer-events-none bg-transparent print:hidden"
    >
      <div
        className="h-full bg-gradient-to-r from-ink via-gold to-ink transition-[width,opacity] duration-200 ease-luxury"
        style={{ width: `${progress}%`, opacity: progress >= 100 ? 0 : 1 }}
      />
    </div>
  );
}
