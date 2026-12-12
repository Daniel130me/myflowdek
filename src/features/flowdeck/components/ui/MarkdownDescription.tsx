'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Bold, Italic, Heading2, List, ListOrdered, Code, Link2, CheckSquare, Eye, Edit3 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Field } from './Field';
import { useMemberDirectory } from './MemberDirectory';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

/* ---- Markdown toolbar button ---- */
function ToolBtn({ icon: Icon, label, onClick }: { icon: React.ElementType; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="flex size-[30px] cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
    >
      <Icon size={15} />
    </button>
  );
}

/* ---- Mention renderer for markdown ---- */
function renderMentionText(text: string, members: ReturnType<typeof useMemberDirectory>['list']): React.ReactNode {
  const parts = text.split(/(@\w+)/g);
  return parts.map((part, i) => {
    if (part.startsWith('@')) {
      const username = part.slice(1);
      const member = members.find(m => m.name.toLowerCase().split(' ').some(n => n.toLowerCase().startsWith(username.toLowerCase())));
      return (
        <span
          key={i}
          style={member?.color ? dataColorStyle(member.color) : undefined}
          className={cn(
            'rounded px-1 py-px font-semibold',
            member?.color
              ? 'text-(--data-color) bg-[color-mix(in_srgb,var(--data-color)_8%,transparent)]'
              : 'text-teal',
          )}
        >{part}</span>
      );
    }
    return part;
  });
}

/* ---- Markdown preview renderer ---- */
export function MarkdownPreview({ content, members }: { content: string; members: ReturnType<typeof useMemberDirectory>['list'] }) {
  return (
    <div className="text-[13.5px] leading-[1.6] text-foreground">
      <ReactMarkdown
        components={{
          /* @mention rendering inside markdown */
          p: ({ children }) => <p className="mb-2">{typeof children === 'string' ? renderMentionText(children, members) : children}</p>,
          h2: ({ children }) => <h2 className="mt-3 mb-1.5 text-[17px] font-bold text-foreground">{children}</h2>,
          h3: ({ children }) => <h3 className="mt-2.5 mb-1 text-[15px] font-bold text-foreground">{children}</h3>,
          strong: ({ children }) => <strong className="font-bold">{children}</strong>,
          em: ({ children }) => <em>{children}</em>,
          code: ({ children, className }) => {
            const isBlock = className?.includes('language-');
            if (isBlock) return <pre className="my-2 overflow-x-auto rounded-lg bg-muted p-3 text-xs"><code>{children}</code></pre>;
            return <code className="rounded bg-muted px-[5px] py-0.5 font-mono text-xs">{children}</code>;
          },
          ul: ({ children }) => <ul className="my-1.5 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="my-1.5 pl-5">{children}</ol>,
          li: ({ children }) => <li className="mb-0.5">{children}</li>,
          a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-teal no-underline">{children}</a>,
          input: ({ node, ...props }) => {
            if (props.type === 'checkbox') return <input {...props} className="mr-1.5" readOnly />;
            return <input {...props} />;
          },
          blockquote: ({ children }) => <blockquote className="my-2 border-s border-border ps-3 text-muted-foreground">{children}</blockquote>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

/* ---- Main MarkdownDescription component ---- */
export function MarkdownDescription({ value, onUpdate }: { value: string | undefined; onUpdate: (desc: string | undefined) => void }) {
  const [mode, setMode] = useState<'view' | 'edit' | 'preview'>('view');
  const [draft, setDraft] = useState(value || '');
  const ref = useRef<HTMLTextAreaElement>(null);
  const { list: memberList } = useMemberDirectory();

  /* @mention autocomplete state */
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionIdx, setMentionIdx] = useState(0);
  const [cursorPos, setCursorPos] = useState(0);

  const mentionMatches = mentionQuery
    ? memberList.filter(m => m.name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 5)
    : memberList.slice(0, 5);

  /* Focus textarea when entering edit mode (draft is set in click handlers) */
  useEffect(() => {
    if (mode === 'edit' && ref.current) {
      ref.current.focus();
      ref.current.selectionStart = ref.current.value.length;
    }
  }, [mode]);

  /* ---- Toolbar insert helpers ---- */
  const wrapSelection = useCallback((before: string, after: string, placeholder?: string) => {
    if (!ref.current) return;
    const ta = ref.current;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = draft.slice(start, end) || placeholder || 'text';
    const newDraft = draft.slice(0, start) + before + selected + after + draft.slice(end);
    setDraft(newDraft);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = start + before.length;
      ta.selectionEnd = start + before.length + selected.length;
    });
  }, [draft]);

  const insertAtLineStart = useCallback((prefix: string) => {
    if (!ref.current) return;
    const ta = ref.current;
    const pos = ta.selectionStart;
    const lineStart = draft.lastIndexOf('\n', pos - 1) + 1;
    const newDraft = draft.slice(0, lineStart) + prefix + draft.slice(lineStart);
    setDraft(newDraft);
    requestAnimationFrame(() => {
      ta.focus();
      const newPos = pos + prefix.length;
      ta.selectionStart = newPos;
      ta.selectionEnd = newPos;
    });
  }, [draft]);

  const insertLink = useCallback(() => {
    if (!ref.current) return;
    const ta = ref.current;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = draft.slice(start, end) || 'link text';
    const newDraft = draft.slice(0, start) + `[${selected}](url)` + draft.slice(end);
    setDraft(newDraft);
    requestAnimationFrame(() => {
      ta.focus();
      /* Select 'url' portion for easy replacement */
      const urlStart = start + selected.length + 3;
      ta.selectionStart = urlStart;
      ta.selectionEnd = urlStart + 3;
    });
  }, [draft]);

  const insertCheckbox = useCallback(() => {
    if (!ref.current) return;
    const ta = ref.current;
    const pos = ta.selectionStart;
    const newDraft = draft.slice(0, pos) + '\n- [ ] ' + draft.slice(pos);
    setDraft(newDraft);
    requestAnimationFrame(() => {
      ta.focus();
      const newPos = pos + 8;
      ta.selectionStart = newPos;
      ta.selectionEnd = newPos;
    });
  }, [draft]);

  /* ---- @mention handling ---- */
  function handleTextChange(val: string) {
    setDraft(val);
    const cursorIdx = ref.current?.selectionStart || val.length;
    setCursorPos(cursorIdx);
    const beforeCursor = val.slice(0, cursorIdx);
    const atMatch = beforeCursor.match(/@(\w*)$/);
    if (atMatch) {
      setShowMentions(true);
      setMentionQuery(atMatch[1]);
      setMentionIdx(0);
    } else {
      setShowMentions(false);
    }
  }

  function insertMention(name: string) {
    const beforeCursor = draft.slice(0, cursorPos);
    const afterCursor = draft.slice(cursorPos);
    const newBefore = beforeCursor.replace(/@\w*$/, `@${name.split(' ')[0]} `);
    const newText = newBefore + afterCursor;
    setDraft(newText);
    setShowMentions(false);
    setMentionQuery('');
    requestAnimationFrame(() => {
      if (ref.current) {
        const newPos = newBefore.length;
        ref.current.focus();
        ref.current.setSelectionRange(newPos, newPos);
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (showMentions && mentionMatches.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIdx(prev => Math.min(prev + 1, mentionMatches.length - 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIdx(prev => Math.max(prev - 1, 0)); return; }
      if (e.key === 'Tab' || e.key === 'Enter') {
        if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          insertMention(mentionMatches[mentionIdx].name);
          return;
        }
      }
      if (e.key === 'Escape') { setShowMentions(false); return; }
    }
    if (e.key === 'Escape') { save(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); save(); return; }
  }

  function handleBlur() {
    setTimeout(() => setShowMentions(false), 200);
  }

  function save() {
    const trimmed = draft.trim();
    onUpdate(trimmed || undefined);
    setMode('view');
  }

  function cancel() {
    setDraft(value || '');
    setMode('view');
  }

  /* ---- View mode (click to edit) ---- */
  if (mode === 'view') {
    return (
      <Field label="Description">
        {value ? (
          <div className="relative">
            <div onClick={() => { setDraft(value || ''); setMode('preview'); }} className="min-h-[60px] cursor-pointer rounded-btn border-[1.5px] border-border px-3.5 py-2.5 transition-colors duration-150">
              <MarkdownPreview content={value} members={memberList} />
            </div>
            <button
              onClick={() => { setDraft(value || ''); setMode('edit'); }}
              title="Edit description"
              className="absolute top-2 right-2 flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-gray-wash text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            >
              <Edit3 size={13} />
            </button>
          </div>
        ) : (
          <div
            onClick={() => { setDraft(''); setMode('edit'); }}
            className="min-h-[60px] cursor-text rounded-btn border-[1.5px] border-border px-3.5 py-2.5 text-[13.5px] leading-[1.55] text-muted-foreground"
          >Click to add a description…</div>
        )}
      </Field>
    );
  }

  /* ---- Edit mode ---- */
  if (mode === 'edit') {
    return (
      <Field label="Description">
        <div className="relative">
          {/* Toolbar */}
          <div className="flex items-center gap-0.5 rounded-t-[10px] border-b border-border bg-muted px-2 py-1.5">
            <ToolBtn icon={Bold} label="Bold (Ctrl+B)" onClick={() => wrapSelection('**', '**', 'bold')} />
            <ToolBtn icon={Italic} label="Italic (Ctrl+I)" onClick={() => wrapSelection('*', '*', 'italic')} />
            <ToolBtn icon={Heading2} label="Heading" onClick={() => insertAtLineStart('## ')} />
            <div className="mx-1 h-[18px] w-px bg-border" />
            <ToolBtn icon={List} label="Bullet list" onClick={() => insertAtLineStart('- ')} />
            <ToolBtn icon={ListOrdered} label="Numbered list" onClick={() => insertAtLineStart('1. ')} />
            <ToolBtn icon={CheckSquare} label="Checkbox" onClick={insertCheckbox} />
            <div className="mx-1 h-[18px] w-px bg-border" />
            <ToolBtn icon={Code} label="Code" onClick={() => wrapSelection('`', '`', 'code')} />
            <ToolBtn icon={Link2} label="Link" onClick={insertLink} />
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => setMode('preview')}
              title="Preview"
              className="flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2.5 py-1 text-[11.5px] font-semibold text-primary transition-colors duration-150 hover:bg-[rgba(254,128,41,0.08)]"
            >
              <Eye size={13} /> Preview
            </button>
          </div>
          {/* Textarea */}
          <div className="relative">
            <textarea
              ref={ref}
              value={draft}
              onChange={e => handleTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              placeholder="Write a description… Use Markdown for formatting. Type @ to mention someone."
              className="box-border w-full min-h-[140px] rounded-b-[10px] border-t-0 border-[1.5px] border-primary px-3.5 py-2.5 font-mono text-[13.5px] leading-[1.55] text-foreground shadow-[0_0_0_3px_rgba(254,128,41,0.12)] outline-none resize-y"
            />
            {/* @mention autocomplete popup */}
            {showMentions && mentionMatches.length > 0 && (
              <div className="absolute z-10 max-h-[200px] min-w-[200px] overflow-y-auto rounded-btn border border-border bg-card p-1 shadow-card-lg">
                {mentionMatches.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => insertMention(m.name)}
                    className={cn('flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2 py-1.5 text-left', i === mentionIdx ? 'bg-muted' : 'bg-transparent')}
                  >
                    <div style={m.color ? dataColorStyle(m.color) : undefined} className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--data-color) text-[11px] font-bold text-white">{m.name.charAt(0)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-foreground">{m.name}</div>
                      <div className="text-[11px] text-muted-foreground">{m.role}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* Actions */}
          <div className="mt-2 flex justify-end gap-1.5">
            <button onClick={cancel} className="cursor-pointer rounded-lg border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground">Cancel</button>
            <button onClick={save} className="cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground">Save</button>
          </div>
        </div>
      </Field>
    );
  }

  /* ---- Preview mode ---- */
  return (
    <Field label="Description">
      <div className="relative">
        <div className="min-h-[60px] rounded-btn border-[1.5px] border-primary bg-card px-3.5 py-2.5 shadow-[0_0_0_3px_rgba(254,128,41,0.12)]">
          <MarkdownPreview content={draft} members={memberList} />
        </div>
        <div className="mt-2 flex justify-end gap-1.5">
          <button
            onClick={() => setMode('edit')}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground"
          >
            <Edit3 size={13} /> Edit
          </button>
          <button onClick={save} className="cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground">Save</button>
        </div>
      </div>
    </Field>
  );
}
