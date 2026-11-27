'use client';

import { RefreshCw } from 'lucide-react';

export function TaskLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="grid min-h-[220px] place-items-center gap-3 p-6 text-center">
      <div>
        <p className="mb-[5px] text-[15px] font-bold text-foreground">Task could not be loaded</p>
        <p className="m-0 text-[13px] text-muted-foreground">Check your connection, then try again.</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 cursor-pointer items-center gap-[7px] rounded-lg border-0 bg-primary px-3.5 py-[9px] text-[13px] font-bold text-white"
      >
        <RefreshCw size={15} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}
