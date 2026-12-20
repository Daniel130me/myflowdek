'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface FileThumbnailProps {
  name: string;
  thumbnailUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  rounded?: number;
}

const SIZE_MAP = {
  sm: { w: 36, h: 28, radius: 6, fontSize: 8 },
  md: { w: 80, h: 60, radius: 10, fontSize: 10 },
  lg: { w: 160, h: 120, radius: 12, fontSize: 0 },
};

/* Extension → colour tint for the badge overlay */
const EXT_COLORS: Record<string, string> = {
  pdf: '#E53E3E',
  fig: '#A259FF',
  xlsx: '#16A34A',
  xls: '#16A34A',
  csv: '#16A34A',
  docx: '#2563EB',
  doc: '#2563EB',
  png: '#0891B2',
  jpg: '#0891B2',
  jpeg: '#0891B2',
  svg: '#0891B2',
  pptx: '#D97706',
  ppt: '#D97706',
};

export function FileThumbnail({ name, thumbnailUrl, size = 'md', rounded }: FileThumbnailProps) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const s = SIZE_MAP[size];
  const radius = rounded ?? s.radius;
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const tint = EXT_COLORS[ext] || '#6B7280';

  /* No thumbnail → fallback icon badge */
  if (!thumbnailUrl || errored) {
    return (
      <div
        style={{ width: s.w, height: s.h, borderRadius: radius, background: `linear-gradient(135deg, ${tint}18, ${tint}30)` }} // dynamic size/radius from props + data-derived tint gradient
        className="relative flex shrink-0 items-center justify-center overflow-hidden"
      >
        <span
          style={{ fontSize: s.fontSize || 10, color: tint }} // dynamic font size + data-derived tint
          className="font-extrabold tracking-[0.3px] uppercase"
        >{ext || 'FILE'}</span>
      </div>
    );
  }

  return (
    <div
      style={{ width: s.w, height: s.h, borderRadius: radius }} // dynamic size/radius from props
      className="relative shrink-0 overflow-hidden bg-line-soft"
    >
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-line-soft">
          <div className="size-3.5 animate-[spin_0.8s_linear_infinite] rounded-[3px] border-2 border-border border-t-primary" />
        </div>
      )}
      <img
        src={thumbnailUrl}
        alt={name}
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={cn('h-full w-full object-cover transition-opacity duration-200', loaded ? 'opacity-100' : 'opacity-0')}
      />
      {/* Extension badge */}
      <span
        style={{ background: tint /* dynamic: data-derived tint */ }}
        className="absolute bottom-[3px] right-[3px] rounded px-1 py-px text-[7px] font-bold tracking-[0.3px] text-white uppercase shadow-[0_1px_3px_rgba(0,0,0,0.2)]"
      >{ext}</span>
    </div>
  );
}

/* ---------- FileThumbnailGrid: shows a cluster of small thumbnails ---------- */
interface FileThumbnailGridProps {
  files: Array<{ name: string; thumbnailUrl?: string | null }>;
  max?: number;
}

export function FileThumbnailGrid({ files, max = 3 }: FileThumbnailGridProps) {
  const shown = files.slice(0, max);
  const remaining = files.length - max;

  return (
    <div className="flex items-center gap-1">
      {shown.map((f, i) => (
        <div key={i} className={cn(
          'relative size-7 shrink-0 overflow-hidden rounded-md border-2 border-white bg-line-soft',
          i === 0 ? 'ml-0 shadow-none' : '-ml-1 shadow-[0_0_0_-4px_#FFFFFF]', // reproduces the (no-op) negative-spread shadow
        )}>
          {f.thumbnailUrl ? (
            <img src={f.thumbnailUrl} alt={f.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#6B728018] to-[#6B728030]">
              <span className="text-[7px] font-extrabold text-muted-foreground">{(f.name.split('.').pop() || '').toUpperCase().slice(0, 3)}</span>
            </div>
          )}
        </div>
      ))}
      {remaining > 0 && (
        <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">+{remaining}</span>
      )}
    </div>
  );
}
