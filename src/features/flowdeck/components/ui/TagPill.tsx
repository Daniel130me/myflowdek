'use client';

import React from 'react';
import type { CSSProperties } from 'react';
import type { Tag } from '@/features/flowdeck/model';
import { TAG_COLORS } from '@/features/flowdeck/model';
import { TAG_PILL_CLASSES, tagPaletteStyle } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

/**
 * Tag pill.
 *
 * The palette entry is chosen at runtime by matching the tag's stored color,
 * so the actual colors travel through the CSS-variable bridge
 * (`tagPaletteStyle` sets `--tag-bg/--tag-fg/--tag-border` on the element;
 * `TAG_PILL_CLASSES` consumes them). Everything static — shape, spacing,
 * typography — is plain Tailwind utilities.
 */
export function TagPill({ tag, onRemove, size = 'sm', className }: { tag: Tag; onRemove?: () => void; size?: 'sm' | 'md'; className?: string }) {
  const colorSet = TAG_COLORS.find(c => c.border === tag.color + '80' || c.text === tag.color)
    || TAG_COLORS[0];
  const isSm = size === 'sm';
  const style: CSSProperties | undefined = tagPaletteStyle(colorSet);
  return (
    <span
      style={style}
      className={cn(
        'inline-flex max-w-[140px] items-center overflow-hidden rounded-full border font-semibold leading-snug',
        isSm ? 'gap-1 px-2 py-0.5 text-[11px]' : 'gap-1 px-2.5 py-1 text-xs',
        TAG_PILL_CLASSES,
        className,
      )}
    >
      <span className="truncate">{tag.name}</span>
      {onRemove && (
        <button
          onClick={e => { e.stopPropagation(); onRemove(); }}
          className="ml-0.5 flex cursor-pointer items-center border-0 bg-none p-0"
          aria-label={`Remove tag ${tag.name}`}
        >
          <span className="text-[13px] leading-none opacity-60">&times;</span>
        </button>
      )}
    </span>
  );
}

export function TagPills({ tags, tagMap, onRemoveTag, className }: { tags: string[]; tagMap: Record<string, Tag>; onRemoveTag?: (tagId: string) => void; className?: string }) {
  if (!tags.length) return null;
  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {tags.map(tagId => {
        const tag = tagMap[tagId];
        if (!tag) return null;
        return <TagPill key={tagId} tag={tag} onRemove={onRemoveTag ? () => onRemoveTag(tagId) : undefined} />;
      })}
    </div>
  );
}
