'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m`;
  return `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

export default function DailyCountdown({
  endsAt,
  compact = false,
}: {
  endsAt: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const refreshedOnExpiry = useRef(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    const endMs = new Date(endsAt).getTime();
    if (!Number.isFinite(endMs)) return;

    const tick = () => {
      const diff = endMs - Date.now();
      setRemainingMs(diff);
      if (diff <= 0 && !refreshedOnExpiry.current) {
        refreshedOnExpiry.current = true;
        router.refresh();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt, router]);

  if (remainingMs === null) {
    return (
      <span className="font-mono text-xs uppercase tracking-wider text-ink-2">
        Limited daily offer
      </span>
    );
  }

  if (remainingMs <= 0) {
    return (
      <span className="font-mono text-xs uppercase tracking-wider text-ink-2">
        Offer ended
      </span>
    );
  }

  return (
    <span
      className={`font-mono font-semibold tabular-nums ${
        compact ? 'text-xs text-ink' : 'text-xs sm:text-sm text-ink'
      }`}
    >
      Ends in {formatDuration(remainingMs)}
    </span>
  );
}
