'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function VisitTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;

    const referer = typeof document !== 'undefined' ? document.referrer || '' : '';

    fetch('/api/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: pathname, referer }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
