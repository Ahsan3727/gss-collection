'use client';

import { useEffect, useRef, useState } from 'react';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  distance?: number;
  as?: 'div' | 'section' | 'article';
}

/**
 * Progressive-enhancement GPU scroll reveal:
 * - Always keeps text at full WCAG AA contrast (opacity: 1) for instant accessibility & SEO.
 * - Below-the-fold blocks glide smoothly upward via transform3d as the shopper scrolls down.
 * - Immediately bypassed when `prefers-reduced-motion: reduce` is active.
 */
export function Reveal({
  children,
  className = '',
  delay = 0,
  distance = 14,
  as = 'div',
}: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) return;

    setOffset(distance);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setOffset(0);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [distance]);

  const style: React.CSSProperties = {
    transitionProperty: 'transform',
    transitionDuration: '580ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
    transitionDelay: offset > 0 ? '0ms' : `${delay}ms`,
    transform: offset > 0 ? `translate3d(0, ${offset}px, 0)` : 'translate3d(0, 0, 0)',
  };

  const Tag = as;
  return (
    <Tag ref={ref as never} style={style} className={className}>
      {children}
    </Tag>
  );
}

/**
 * Animated thin hairline rule that expands gracefully from left to right on scroll.
 */
export function HairlineRule({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) return;

    setCollapsed(true);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setCollapsed(false);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`h-px bg-line origin-left transition-transform duration-700 ease-luxury ${
        collapsed ? 'scale-x-0' : 'scale-x-100'
      } ${className}`}
    />
  );
}
