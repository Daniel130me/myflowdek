'use client';

import { useEffect } from 'react';

/** Try again, and go back automatically as soon as the connection returns. */
export function OfflineRetry() {
  useEffect(() => {
    const retry = () => window.location.reload();
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="min-h-11 w-full cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-white"
    >
      Try again
    </button>
  );
}
