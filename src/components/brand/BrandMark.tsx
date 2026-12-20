import React from 'react';

/**
 * The Swifter Manager logo mark: an orange rounded tile with a white square.
 *
 * One component so the sidebar, mobile drawer and public pages can't drift
 * apart. The same shape is drawn in `src/app/icon.svg` (the browser favicon),
 * which has to stay a static file, so keep the two in step.
 */
const SIZES = {
  sm: { tile: 'h-[30px] w-[30px] rounded-[9px]', dot: 'h-2.5 w-2.5 rounded-[3px]' },
  md: { tile: 'h-8 w-8 rounded-[10px]', dot: 'h-3 w-3 rounded-[4px]' },
} as const;

export type BrandMarkSize = keyof typeof SIZES;

export function BrandMark({ size = 'md' }: { size?: BrandMarkSize }) {
  const { tile, dot } = SIZES[size];
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-linear-to-br from-[#FE8029] to-[#FF9F5A] shadow-[0_2px_8px_rgba(254,128,41,0.3)] ${tile}`}
    >
      <div className={`bg-white ${dot}`} />
    </div>
  );
}
