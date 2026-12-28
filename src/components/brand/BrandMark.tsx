import React, { useId } from 'react';
import mark from './brand-mark.json';

/**
 * The Swifter Manager logo mark ("Moving tasks"): three task bars stepping
 * right on the orange tile, like cards moving across a board.
 *
 * The shape lives in brand-mark.json, which also feeds
 * scripts/generate-brand-assets.mjs (favicon, logo.svg, app icons, link
 * preview image), so the mark can't drift between the app and those files.
 */
const SIZES = { xs: 28, sm: 30, md: 32, lg: 36 } as const;

export type BrandMarkSize = keyof typeof SIZES;

export function BrandMark({ size = 'md' }: { size?: BrandMarkSize }) {
  // Unique per instance: several marks on one page must not share a gradient id.
  const gradientId = useId();
  const px = SIZES[size];
  return (
    <svg
      width={px}
      height={px}
      viewBox={`0 0 ${mark.viewBox} ${mark.viewBox}`}
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(254,128,41,0.3)]"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mark.tile.from} />
          <stop offset="1" stopColor={mark.tile.to} />
        </linearGradient>
      </defs>
      <rect width={mark.viewBox} height={mark.viewBox} rx={mark.tile.radius} fill={`url(#${gradientId})`} />
      {mark.bars.map((bar) => (
        <rect key={bar.y} x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx={bar.height / 2} fill={mark.barColor} />
      ))}
    </svg>
  );
}
