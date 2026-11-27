'use client';

import React from 'react';
import { Bold, Code, Italic, Link2, List, ListOrdered } from 'lucide-react';

export type MarkdownFormat = 'bold' | 'italic' | 'bullet' | 'numbered' | 'code' | 'link';

const tools: Array<{ format: MarkdownFormat; label: string; icon: React.ElementType }> = [
  { format: 'bold', label: 'Bold', icon: Bold },
  { format: 'italic', label: 'Italic', icon: Italic },
  { format: 'bullet', label: 'Bullet list', icon: List },
  { format: 'numbered', label: 'Numbered list', icon: ListOrdered },
  { format: 'code', label: 'Inline code', icon: Code },
  { format: 'link', label: 'Link', icon: Link2 },
];

export function MarkdownToolbar({ onFormat }: { onFormat: (format: MarkdownFormat) => void }) {
  return (
    <div role="toolbar" aria-label="Text formatting" className="flex items-center gap-0.5 rounded-t-[10px] border-b border-border bg-[#FAFAFA] px-1.5 py-1">
      {tools.map(({ format, label, icon: Icon }) => (
        <button
          key={format}
          type="button"
          onMouseDown={event => event.preventDefault()}
          onClick={() => onFormat(format)}
          aria-label={label}
          title={label}
          className="grid size-8 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-muted-foreground"
        >
          <Icon size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function applyMarkdownFormat(
  format: MarkdownFormat,
  textarea: HTMLTextAreaElement | null,
  value: string,
  onChange: (value: string) => void,
) {
  if (!textarea) return;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selected = value.slice(start, end);
  const wrappers: Partial<Record<MarkdownFormat, [string, string, string]>> = {
    bold: ['**', '**', 'bold text'],
    italic: ['*', '*', 'italic text'],
    code: ['`', '`', 'code'],
    link: ['[', '](https://)', 'link text'],
  };

  let nextValue: string;
  let selectionStart: number;
  let selectionEnd: number;
  const wrapper = wrappers[format];
  if (wrapper) {
    const content = selected || wrapper[2];
    nextValue = value.slice(0, start) + wrapper[0] + content + wrapper[1] + value.slice(end);
    selectionStart = start + wrapper[0].length;
    selectionEnd = selectionStart + content.length;
  } else {
    const prefix = format === 'numbered' ? '1. ' : '- ';
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    nextValue = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    selectionStart = start + prefix.length;
    selectionEnd = end + prefix.length;
  }

  onChange(nextValue);
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(selectionStart, selectionEnd);
  });
}
