'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Send, Trash2, Pencil, Reply, ChevronDown, ChevronRight, MessageSquare, Paperclip, X, FileText } from 'lucide-react';
import { type Comment, type ActivityEntry, type Reaction, type MemberInfo, type FileItem } from '@/features/core/model';
import { Avatar } from './Avatar';
import { DeviceFilePicker } from './DeviceFilePicker';
import { Field } from './Field';
import { useMemberDirectory } from './MemberDirectory';
import { MarkdownPreview } from './MarkdownDescription';
import { applyMarkdownFormat, MarkdownToolbar, type MarkdownFormat } from './MarkdownToolbar';
import { insertMention, mentionQueryAt, mentionSuggestions, mentionsStillInText } from './comment-mentions';
import { formatDate, formatTime } from '@/shared/utils/format';
import { cn } from '@/lib/utils';

/*
 * Structure note: every component in this file lives at module level and
 * reads what it shares from CommentsContext. They used to be declared inside
 * CommentsSection, which made each one a brand-new component type on every
 * render, so React threw the cards away and rebuilt them whenever anything on
 * the task changed: a half-typed reply or edit, an open reaction picker or a
 * collapsed thread was lost. Keep new pieces at module level for that reason.
 */

/* ---- Quick-reaction emojis ---- */
const QUICK_REACTIONS = ['❤️', '👍', '🎉', '🎊', '👏', '😮', '😎', '👀'];

/** Most files one comment can carry. */
const MAX_COMMENT_FILES = 10;
/**
 * How long the @mention list stays after its text box loses focus, so a tap
 * on a name in the list still lands before the list closes.
 */
const MENTION_BLUR_CLOSE_MS = 200;
const MS_PER_DAY = 86_400_000;
const DAYS_SHOWN_AS_AGO = 7;

/* Shared class strings (each repeats 2+ times below). */
const ICON_ACTION_BTN = 'flex cursor-pointer rounded border-0 bg-none p-0.5 text-ink-faint transition-colors duration-150';
const LIST_SCROLL = 'flex max-h-[300px] flex-col overflow-y-auto';
const EMPTY_NOTE = 'py-3 text-center text-xs text-muted-foreground';

/* ---- Component props ---- */
interface CommentsSectionProps {
  taskId: string;
  comments: Comment[];
  activity: ActivityEntry[];
  onAddComment: (taskId: string, text: string, parentId?: string | null, fileIds?: string[], mentionedUserIds?: string[]) => void;
  onDeleteComment: (commentId: string) => void;
  onEditComment?: (commentId: string, newText: string) => void;
  onToggleReaction?: (commentId: string, emoji: string) => void;
  /** The authenticated user's id — used to show edit/delete buttons on
   *  the user's own comments + render the main input avatar. Defaults to
   *  an empty string (no edit/delete actions shown) when omitted. */
  currentUserId?: string;
  files?: FileItem[];
  onViewFile?: (fileId: string) => void;
  /**
   * Upload files from the device to this task. When it resolves with the
   * new file ids they're attached to the comment being written.
   */
  onUploadFiles?: (files: File[]) => void | Promise<void | string[]>;
}

/** What the module-level pieces below need from the section. */
interface CommentsContextValue {
  taskId: string;
  members: MemberInfo[];
  currentUserId: string;
  repliesByParent: Map<string, Comment[]>;
  onAddComment: CommentsSectionProps['onAddComment'];
  onDeleteComment: CommentsSectionProps['onDeleteComment'];
  onEditComment?: CommentsSectionProps['onEditComment'];
  onToggleReaction?: CommentsSectionProps['onToggleReaction'];
  onViewFile?: CommentsSectionProps['onViewFile'];
}

const CommentsContext = createContext<CommentsContextValue | null>(null);

function useCommentsContext(): CommentsContextValue {
  const value = useContext(CommentsContext);
  if (!value) throw new Error('Comment pieces must render inside CommentsSection');
  return value;
}

/** "14:05" today, "Yesterday", "3d ago" within a week, then the date. */
function formatCommentTime(iso: string): string {
  const date = new Date(iso);
  const diffDays = Math.floor((Date.now() - date.getTime()) / MS_PER_DAY);
  if (diffDays === 0) return formatTime(date);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < DAYS_SHOWN_AS_AGO) return `${diffDays}d ago`;
  return formatDate(date);
}

/* ---- @mention autocomplete for one text box ---- */
interface MentionAutocompleteOptions {
  members: MemberInfo[];
  text: string;
  setText: (value: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  /** Called with each person picked from the list. */
  onMention?: (member: MemberInfo) => void;
}

/**
 * The @mention list for a text box: which names to suggest, keyboard
 * navigation, and inserting the picked name. The comment box and every reply
 * box each get their own.
 */
function useMentionAutocomplete({ members, text, setText, textareaRef, onMention }: MentionAutocompleteOptions) {
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cursor, setCursor] = useState(0);

  const matches = query === null ? [] : mentionSuggestions(members, query);
  const open = matches.length > 0;

  function handleChange(value: string) {
    setText(value);
    const position = textareaRef.current?.selectionStart ?? value.length;
    setCursor(position);
    setQuery(mentionQueryAt(value, position));
    setActiveIndex(0);
  }

  function select(member: MemberInfo) {
    const result = insertMention(text, cursor, member);
    setText(result.text);
    setCursor(result.cursor);
    setQuery(null);
    onMention?.(member);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(result.cursor, result.cursor);
    });
  }

  /** Handles list navigation keys; returns true when the key was used. */
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!open) return false;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, matches.length - 1)); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)); return true; }
    if ((e.key === 'Tab' || e.key === 'Enter') && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      select(matches[activeIndex]);
      return true;
    }
    if (e.key === 'Escape') { setQuery(null); return true; }
    return false;
  }

  function closeSoon() {
    setTimeout(() => setQuery(null), MENTION_BLUR_CLOSE_MS);
  }

  return { open, matches, activeIndex, handleChange, handleKeyDown, select, closeSoon };
}

/* ---- Mention autocomplete dropdown (shared) ---- */
function MentionDropdown({ matches, idx, onSelect, position }: { matches: MemberInfo[]; idx: number; onSelect: (member: MemberInfo) => void; position: 'above' | 'below' }) {
  if (matches.length === 0) return null;
  return (
    <div className={cn('absolute left-0 z-10 max-h-[200px] min-w-[200px] overflow-y-auto rounded-btn border border-border bg-card p-1 shadow-card-lg', position === 'above' ? 'bottom-full mb-1' : 'top-full mt-1')}>
      {matches.map((m, i) => (
        <button
          key={m.id}
          type="button"
          onMouseDown={event => event.preventDefault()}
          onClick={() => onSelect(m)}
          className={cn('flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2 py-1.5 text-left', i === idx ? 'bg-muted' : 'bg-transparent')}
        >
          <Avatar id={m.id} size={24} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-foreground">{m.name}</div>
            <div className="text-[11px] text-muted-foreground">{m.role ?? ''}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

/* ---- Reaction bar ---- */
function ReactionBar({ commentId, reactions }: { commentId: string; reactions?: Reaction[] }) {
  const { currentUserId, members, onToggleReaction } = useCommentsContext();
  if (!reactions || reactions.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {reactions.map(r => {
        const hasReacted = r.userIds.includes(currentUserId);
        return (
          <button
            key={r.emoji}
            type="button"
            onClick={() => onToggleReaction?.(commentId, r.emoji)}
            title={r.userIds.map(uid => members.find(m => m.id === uid)?.name).filter(Boolean).join(', ')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-[3px] rounded-full px-[7px] py-0.5 text-xs leading-[1.6] transition-colors duration-150',
              hasReacted ? 'border-[1.5px] border-primary bg-[rgba(254,128,41,0.08)]' : 'border border-border bg-gray-wash',
            )}
          >
            <span>{r.emoji}</span>
            <span className={cn('text-[11px] font-semibold', hasReacted ? 'text-primary' : 'text-muted-foreground')}>{r.userIds.length}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---- Quick reaction picker ---- */
function QuickReactionPicker({ commentId, reactions }: { commentId: string; reactions?: Reaction[] }) {
  const { onToggleReaction } = useCommentsContext();
  const [open, setOpen] = useState(false);
  const activeEmojis = new Set((reactions || []).map(r => r.emoji));
  const btnRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  function toggle() {
    if (open) { setOpen(false); return; }
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setPos({ top: rect.top - 8, left: rect.left });
    }
    setOpen(true);
  }

  /* Close picker when clicking outside */
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        title="Add reaction"
        className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border-0 bg-transparent px-1.5 py-0.5 text-xs text-ink-faint transition-colors duration-150 hover:text-muted-foreground"
      >
        <span className="text-sm leading-none">❤️</span>
        <span className="text-[11px]">{(reactions || []).reduce((s, r) => s + r.userIds.length, 0) > 0 ? '+' : ''}</span>
      </button>
      {open && (
        <div
          ref={pickerRef}
          style={{ top: pos.top, left: pos.left /* dynamic: measured popover position */ }}
          className="fixed z-[9999] flex -translate-y-full animate-motion-pop-in gap-0.5 rounded-btn border border-border bg-card px-2 py-1.5 shadow-[0_10px_15px_-3px_rgba(0,0,0,0.08)]"
        >
          {QUICK_REACTIONS.map(emoji => (
            <button
              key={emoji}
              type="button"
              onClick={() => { onToggleReaction?.(commentId, emoji); setOpen(false); }}
              title={emoji}
              className={cn(
                'cursor-pointer rounded-md border-0 px-1 py-0.5 text-lg leading-none transition-colors duration-150 hover:scale-[1.2] hover:bg-border',
                activeEmojis.has(emoji) ? 'bg-muted' : 'bg-transparent',
              )}
            >{emoji}</button>
          ))}
        </div>
      )}
    </>
  );
}

/* ---- Single comment card ---- */
function CommentCard({ comment, isReply = false }: { comment: Comment; isReply?: boolean }) {
  const { taskId, members, currentUserId, repliesByParent, onAddComment, onDeleteComment, onEditComment, onViewFile } = useCommentsContext();
  const author = members.find(m => m.id === comment.authorId);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(comment.text);
  const [showReplyInput, setShowReplyInput] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyMentionIds, setReplyMentionIds] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const replyMention = useMentionAutocomplete({
    members,
    text: replyText,
    setText: setReplyText,
    textareaRef: replyRef,
    onMention: member => setReplyMentionIds(current => Array.from(new Set([...current, member.id]))),
  });

  const replies = repliesByParent.get(comment.id) || [];
  const hasReplies = replies.length > 0;

  useEffect(() => {
    if (editing && editRef.current) {
      editRef.current.focus();
      editRef.current.selectionStart = editRef.current.value.length;
    }
  }, [editing]);

  useEffect(() => {
    if (showReplyInput && replyRef.current) replyRef.current.focus();
  }, [showReplyInput]);

  function saveEdit() {
    if (!editDraft.trim() || !onEditComment) return;
    onEditComment(comment.id, editDraft);
    setEditing(false);
  }

  function cancelEdit() {
    setEditDraft(comment.text);
    setEditing(false);
  }

  function submitReply() {
    if (!replyText.trim()) return;
    // People picked from the list are notified, like on a top-level comment,
    // unless their mention was deleted before sending.
    onAddComment(taskId, replyText, comment.id, [], mentionsStillInText(replyMentionIds, members, replyText));
    setReplyText('');
    setReplyMentionIds([]);
    setShowReplyInput(false);
  }

  function handleReplyKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (replyMention.handleKeyDown(e)) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitReply();
  }

  return (
    <div className={cn('flex gap-2.5', isReply && 'mt-2 ml-[38px]')}>
      <Avatar id={comment.authorId} size={28} />
      <div className="min-w-0 flex-1">
        {/* Header row */}
        <div className="mb-[3px] flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold">{author?.name || 'Unknown'}</span>
          <span className="text-[11px] text-ink-faint">{formatCommentTime(comment.createdAt)}</span>
          {comment.edited && <span className="text-[10px] text-ink-faint italic">(edited)</span>}
          <div className="ml-auto flex items-center gap-0.5">
            <QuickReactionPicker commentId={comment.id} reactions={comment.reactions} />
            <button
              type="button"
              onClick={() => { setShowReplyInput(!showReplyInput); setCollapsed(false); }}
              title="Reply"
              className={cn(ICON_ACTION_BTN, 'hover:text-muted-foreground')}
            ><Reply size={12} /></button>
            {comment.authorId === currentUserId && !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                title="Edit"
                className={cn(ICON_ACTION_BTN, 'hover:text-muted-foreground')}
              ><Pencil size={12} /></button>
            )}
            {comment.authorId === currentUserId && (
              <button
                type="button"
                onClick={() => onDeleteComment(comment.id)}
                title="Delete"
                className={cn(ICON_ACTION_BTN, 'hover:text-red')}
              ><Trash2 size={12} /></button>
            )}
          </div>
        </div>

        {/* Comment body */}
        {editing ? (
          <div className="relative">
            <textarea
              ref={editRef}
              value={editDraft}
              onChange={e => setEditDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') cancelEdit();
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); saveEdit(); }
              }}
              className="w-full min-h-[60px] rounded-lg border-[1.5px] border-primary px-2.5 py-2 text-[13px] leading-snug text-foreground shadow-[0_0_0_3px_rgba(254,128,41,0.12)] outline-none resize-none"
            />
            <div className="mt-1.5 flex gap-1.5">
              <button onClick={cancelEdit} className="cursor-pointer rounded-md border border-border bg-card px-3 py-1 text-[11.5px] font-semibold text-foreground">Cancel</button>
              <button onClick={saveEdit} className="cursor-pointer rounded-md border-0 bg-primary px-3 py-1 text-[11.5px] font-semibold text-white">Save</button>
            </div>
          </div>
        ) : (
          <div className="break-words">
            <MarkdownPreview content={comment.text} members={members} />
          </div>
        )}

        {!editing && comment.attachments && comment.attachments.length > 0 && (
          <div className={cn('flex flex-col gap-[5px]', comment.text ? 'mt-[7px]' : 'mt-0.5')}>
            {comment.attachments.map(file => (
              <button
                key={file.id}
                type="button"
                onClick={() => onViewFile?.(file.id)}
                disabled={!onViewFile}
                aria-label={`Preview ${file.name}`}
                className={cn('flex min-h-[38px] w-full items-center gap-[7px] rounded-lg border border-border bg-gray-wash px-[9px] py-[7px] text-left text-foreground', onViewFile ? 'cursor-pointer' : 'cursor-default')}
              >
                <FileText size={15} className="text-teal" aria-hidden="true" />
                <span className="min-w-0 truncate text-xs font-semibold">{file.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Reactions bar */}
        {!editing && <ReactionBar commentId={comment.id} reactions={comment.reactions} />}

        {/* Replies (only for top-level comments, and only 1 level deep per spec) */}
        {!isReply && hasReplies && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="flex cursor-pointer items-center gap-1 border-0 bg-none px-0 py-0.5 text-[11.5px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
              <MessageSquare size={11} /> {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
            </button>
            {!collapsed && replies.map(r => (
              <CommentCard key={r.id} comment={r} isReply />
            ))}
          </div>
        )}

        {/* Reply input */}
        {!isReply && showReplyInput && (
          <div className="relative mt-2">
            <textarea
              ref={replyRef}
              value={replyText}
              onChange={e => replyMention.handleChange(e.target.value)}
              onKeyDown={handleReplyKeyDown}
              onBlur={replyMention.closeSoon}
              placeholder={`Reply to ${author?.name || 'Unknown'}… Type @ to mention`}
              className="box-border w-full min-h-9 max-h-[100px] rounded-lg border-[1.5px] border-border px-2.5 pr-9 py-2 text-xs leading-tight text-foreground outline-none resize-none"
            />
            {replyMention.open && (
              <MentionDropdown
                matches={replyMention.matches}
                idx={replyMention.activeIndex}
                onSelect={replyMention.select}
                position="above"
              />
            )}
            <button
              type="button"
              onClick={submitReply}
              disabled={!replyText.trim()}
              className={cn('absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-md border-0 text-white transition-colors duration-150', replyText.trim() ? 'bg-primary cursor-pointer' : 'bg-border cursor-not-allowed')}
            ><Send size={12} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

export function CommentsSection({
  taskId, comments, activity, onAddComment, onDeleteComment, onEditComment, onToggleReaction,
  currentUserId = '', files = [], onViewFile, onUploadFiles,
}: CommentsSectionProps) {
  const [text, setText] = useState('');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [selectedMentionIds, setSelectedMentionIds] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Real member directory — powers @mention lookup + reaction tooltips +
  // comment author names. Falls back to an empty list when no projects
  // have been opened yet (the directory hydrates on first
  // `useProjectMembers` call).
  const { list: members } = useMemberDirectory();

  /** Upload device files, then attach the ones that made it to this comment. */
  async function uploadAndAttach(picked: File[]) {
    if (!onUploadFiles) return;
    setUploadingFiles(true);
    try {
      const uploadedIds = await onUploadFiles(picked);
      if (Array.isArray(uploadedIds) && uploadedIds.length > 0) {
        setSelectedFileIds(current => Array.from(new Set([...current, ...uploadedIds])));
        setShowFilePicker(false);
      }
    } finally {
      setUploadingFiles(false);
    }
  }

  /* This task's comments, oldest first, split into top-level comments and replies. */
  const { taskComments, topLevelComments, repliesByParent } = useMemo(() => {
    const forTask = comments
      .filter(c => c.taskId === taskId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const byParent = new Map<string, Comment[]>();
    for (const c of forTask) {
      if (!c.parentId) continue;
      byParent.set(c.parentId, [...(byParent.get(c.parentId) || []), c]);
    }
    return { taskComments: forTask, topLevelComments: forTask.filter(c => !c.parentId), repliesByParent: byParent };
  }, [comments, taskId]);

  const taskActivity = activity.filter(a => a.taskId === taskId).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [taskComments.length]);

  const mainMention = useMentionAutocomplete({
    members,
    text,
    setText,
    textareaRef,
    onMention: member => setSelectedMentionIds(current => Array.from(new Set([...current, member.id]))),
  });

  /* ---- Main comment submit ---- */
  function submit() {
    if (!text.trim() && selectedFileIds.length === 0) return;
    onAddComment(taskId, text, null, selectedFileIds, selectedMentionIds);
    setText('');
    setSelectedFileIds([]);
    setSelectedMentionIds([]);
    setShowFilePicker(false);
  }

  function toggleSelectedFile(fileId: string) {
    setSelectedFileIds(current => {
      if (current.includes(fileId)) return current.filter(id => id !== fileId);
      if (current.length >= MAX_COMMENT_FILES) return current;
      return [...current, fileId];
    });
  }

  function handleMainKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mainMention.handleKeyDown(e)) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
  }

  const contextValue: CommentsContextValue = {
    taskId, members, currentUserId, repliesByParent,
    onAddComment, onDeleteComment, onEditComment, onToggleReaction, onViewFile,
  };

  return (
    <CommentsContext.Provider value={contextValue}>
      <Field label={activeTab === 'comments' ? `Comments (${taskComments.length})` : `Activity (${taskActivity.length})`}>
        {/* Tabs */}
        <div className="mb-2.5 flex border-b border-border">
          {(['comments', 'activity'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn('-mb-px cursor-pointer border-0 border-b-2 bg-none px-3.5 py-2 text-xs transition-colors duration-150', activeTab === tab ? 'border-primary font-bold text-foreground' : 'border-transparent font-medium text-muted-foreground')}
            >{tab === 'comments' ? `Comments` : 'Activity'}</button>
          ))}
        </div>

        {activeTab === 'comments' ? (
          <>
            <div ref={listRef} className={cn(LIST_SCROLL, 'gap-2.5')}>
              {topLevelComments.length === 0 && (
                <div className={EMPTY_NOTE}>No comments yet. Be the first to comment.</div>
              )}
              {topLevelComments.map(c => (
                <CommentCard key={c.id} comment={c} />
              ))}
            </div>
            {/* Main comment input */}
            <div className="mt-2.5 flex items-start gap-2">
              <Avatar id={currentUserId} size={28} />
              <div className="relative flex-1">
                {showFilePicker && (
                  <div className="absolute inset-x-0 bottom-full z-[12] mb-1.5 max-h-[300px] overflow-y-auto rounded-btn border border-border bg-card p-1.5 shadow-[0_10px_25px_rgba(15,23,42,0.12)]">
                    {onUploadFiles && (
                      <div className="mb-1.5">
                        <DeviceFilePicker onSelect={uploadAndAttach} busy={uploadingFiles} />
                      </div>
                    )}
                    {files.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-muted-foreground">{onUploadFiles ? 'No project files yet. Upload one above.' : 'No project files are available yet.'}</div>
                    ) : files.map(file => {
                      const selected = selectedFileIds.includes(file.id);
                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => toggleSelectedFile(file.id)}
                          aria-pressed={selected}
                          className={cn('flex min-h-[42px] w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2.5 py-2 text-left text-foreground', selected ? 'bg-[rgba(254,128,41,0.10)]' : 'bg-transparent')}
                        >
                          <FileText size={16} className={selected ? 'text-primary' : 'text-muted-foreground'} aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate text-xs">{file.name}</span>
                          <span className={cn('text-[11px] font-bold', selected ? 'text-primary' : 'text-ink-faint')}>{selected ? 'Selected' : 'Attach'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedFileIds.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-[5px]">
                    {selectedFileIds.map(fileId => {
                      const file = files.find(candidate => candidate.id === fileId);
                      if (!file) return null;
                      return (
                        <span key={fileId} className="inline-flex max-w-full items-center gap-[5px] rounded-md bg-muted px-[7px] py-[5px] text-[11.5px] text-foreground">
                          <Paperclip size={12} aria-hidden="true" />
                          <span className="truncate">{file.name}</span>
                          <button type="button" onClick={() => toggleSelectedFile(fileId)} aria-label={`Remove ${file.name}`} className="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0 text-muted-foreground"><X size={13} /></button>
                        </span>
                      );
                    })}
                  </div>
                )}
                {selectedMentionIds.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-[5px]" aria-label="Mentioned people">
                    {selectedMentionIds.map(memberId => {
                      const member = members.find(candidate => candidate.id === memberId);
                      if (!member) return null;
                      return (
                        <span key={memberId} className="inline-flex items-center gap-[5px] rounded-md bg-[rgba(8,145,178,0.09)] px-[7px] py-1 text-[11.5px] font-semibold text-teal">
                          @{member.name}
                          <button type="button" onClick={() => setSelectedMentionIds(current => current.filter(id => id !== memberId))} aria-label={`Remove mention of ${member.name}`} className="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0 text-teal"><X size={13} /></button>
                        </span>
                      );
                    })}
                  </div>
                )}
                <div className="overflow-hidden rounded-btn border-[1.5px] border-border bg-card">
                  <MarkdownToolbar onFormat={(format: MarkdownFormat) => applyMarkdownFormat(format, textareaRef.current, text, setText)} />
                  <div className="relative">
                    <textarea
                      ref={textareaRef}
                      value={text}
                      onChange={e => mainMention.handleChange(e.target.value)}
                      onKeyDown={handleMainKeyDown}
                      onBlur={mainMention.closeSoon}
                      placeholder="Write a comment… Type @ to mention someone"
                      className="box-border w-full min-h-[72px] max-h-[160px] resize-y border-0 py-2.5 pr-[54px] pl-12 text-base leading-tight text-foreground outline-none"
                    />
                  </div>
                </div>
                {mainMention.open && (
                  <MentionDropdown
                    matches={mainMention.matches}
                    idx={mainMention.activeIndex}
                    onSelect={mainMention.select}
                    position="above"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setShowFilePicker(open => !open)}
                  aria-label="Attach files"
                  aria-expanded={showFilePicker}
                  className={cn('absolute bottom-[7px] left-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border-0', showFilePicker ? 'bg-[rgba(254,128,41,0.10)] text-primary' : 'bg-transparent text-muted-foreground')}
                ><Paperclip size={18} aria-hidden="true" /></button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!text.trim() && selectedFileIds.length === 0}
                  aria-label="Send comment"
                  className={cn('absolute right-1 bottom-[7px] flex h-11 w-11 items-center justify-center rounded-btn border-0 text-white transition-colors duration-150', text.trim() || selectedFileIds.length > 0 ? 'bg-primary cursor-pointer' : 'bg-border cursor-not-allowed')}
                ><Send size={18} aria-hidden="true" /></button>
              </div>
            </div>
          </>
        ) : (
          <div className={LIST_SCROLL}>
            {taskActivity.length === 0 && (
              <div className={EMPTY_NOTE}>No activity recorded yet.</div>
            )}
            {taskActivity.map(a => {
              const author = members.find(m => m.id === a.authorId);
              return (
                <div key={a.id} className="flex items-center gap-2 border-b border-line-soft py-1.5">
                  <Avatar id={a.authorId} size={20} />
                  <span className="min-w-0 flex-1 text-xs text-muted-foreground">{a.description}</span>
                  <span className="shrink-0 text-[11px] text-ink-faint">{formatCommentTime(a.timestamp)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Field>
    </CommentsContext.Provider>
  );
}
