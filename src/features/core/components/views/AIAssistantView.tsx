'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  TEAM, teamById, type Task, type Project,
} from '@/features/core/model';
import { SectionHeader } from '../ui';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { toast } from 'sonner';
import { extractErrorMessage } from '@/lib/api-client';
import {
  Sparkles, FileText, ShieldAlert, UserCheck, ListTree,
  Send, RefreshCw, Loader2, MessageSquare, Bot, User, AlertCircle,
  ChevronRight, Zap,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface AIAssistantViewProps {
  tasks: Task[];
  projects: Record<string, Project>;
  currentProjectId: string | null;
  currentUserId: string;
  onAddTask: (task: Task) => void;
  onUpdateTask: (id: string, patch: Partial<Task>) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: number;
}

interface QuickAction {
  id: string;
  type: 'summarize' | 'risk_analysis' | 'suggest_assignee' | 'smart_breakdown';
  title: string;
  description: string;
  icon: React.ElementType;
  /**
   * Closed-enum palette → static utility classes (replaces the old hex
   * `color`/`bg` pair; see the four action seeds below).
   */
  iconCls: string;
  tileCls: string;
  buttonCls: string;
  activeBorderCls: string;
  activeShadowCls: string;
  loading: boolean;
  result: string | null;
  error: string | null;
}

/* -------------------------------------------------------------------------- */
/*  Animation styles                                                          */
/* -------------------------------------------------------------------------- */

const ANIM_CSS = [
  '@keyframes fdPulse { 0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.1); } }',
  '@keyframes fdShimmer { 0% { opacity: 0.3; } 50% { opacity: 0.7; } 100% { opacity: 0.3; } }',
  '@keyframes fdSpin { to { transform: rotate(360deg); } }',
].join('\n');

function LoadingDots() {
  return (
    <div className="flex items-center gap-1 py-2">
      {[0, 1, 2].map(i => (
        // dynamic per-dot animation delay (staggered)
        <span key={i} className="h-[7px] w-[7px] rounded-full bg-ink-faint" style={{ animation: 'fdPulse 1.4s ease-in-out ' + (i * 0.2) + 's infinite' }} />
      ))}
    </div>
  );
}

function SkeletonBar({ pct, idx }: { pct: number; idx: number }) {
  return (
    // dynamic width % + staggered animation delay from props
    <div
      className="h-2.5 rounded-[5px] bg-border opacity-60"
      style={{ width: pct + '%', animation: 'fdShimmer 1.5s ease-in-out ' + (idx * 0.1) + 's infinite' /* dynamic: props */ }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Simple markdown renderer                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Renders `**bold**` spans as React nodes. AI output can echo task names and
 * other text written by workspace members, so it must never be injected as
 * raw HTML (the previous dangerouslySetInnerHTML version allowed script
 * injection through a crafted task name or model reply).
 */
function renderInline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part,
  );
}

function renderMd(text: string) {
  return text.split('\n').map((line, i) => {
    // A bullet needs whitespace after its marker, so a line that opens with
    // **bold** text is not mistaken for a list item.
    if (line.match(/^\s*[-*•]\s+/)) {
      return <div key={i} className="flex gap-1.5 py-0.5"><span className="shrink-0 text-primary">•</span><span>{renderInline(line.replace(/^\s*[-*•]\s+/, ''))}</span></div>;
    }
    if (line.match(/^\s*\d+\./)) {
      const num = line.match(/^\s*(\d+)\./)?.[1] || '';
      return <div key={i} className="flex gap-1.5 py-0.5"><span className="shrink-0 font-semibold text-primary">{num}.</span><span>{renderInline(line.replace(/^\s*\d+\.\s*/, ''))}</span></div>;
    }
    if (!line.trim()) return <div key={i} className="h-1.5" />;
    return <div key={i}>{renderInline(line)}</div>;
  });
}

/* -------------------------------------------------------------------------- */
/*  Quick Action Card                                                          */
/* -------------------------------------------------------------------------- */

function ActionCard({ action, isMobile, showBreakdownInput, breakdownTaskName, onBreakdownChange, onBreakdownKey, onExecute }: {
  action: QuickAction;
  isMobile: boolean;
  showBreakdownInput: boolean;
  breakdownTaskName: string;
  onBreakdownChange: (v: string) => void;
  onBreakdownKey: (e: React.KeyboardEvent) => void;
  onExecute: (id: string) => void;
}) {
  const Icon = action.icon;
  const hasResult = !!action.result;
  const hasError = !!action.error;
  const isExpanded = hasResult || hasError || action.loading;

  return (
    <div className={cn(
      'overflow-hidden rounded-2xl border bg-card transition-all duration-200',
      isExpanded
        ? cn(action.activeBorderCls, action.activeShadowCls)
        : 'border-border shadow-[0_1px_3px_rgba(0,0,0,0.04)]',
    )}>
      <button
        onClick={() => {
          if (action.type === 'smart_breakdown' && !hasResult && !action.loading) return;
          if (!isExpanded || hasError) onExecute(action.id);
        }}
        className={cn(
          'flex w-full cursor-pointer items-start gap-3 border-0 bg-transparent text-left text-foreground',
          isMobile ? 'p-3.5' : 'px-4.5 py-4',
        )}
      >
        <div className={cn('flex shrink-0 items-center justify-center rounded-btn', action.tileCls, isMobile ? 'h-9 w-9' : 'h-10 w-10')}>
          <Icon size={isMobile ? 16 : 18} className={action.iconCls} />
        </div>
        <div className="min-w-0 flex-1">
          <div className={cn('mb-0.5 font-bold text-foreground', isMobile ? 'text-[13px]' : 'text-sm')}>{action.title}</div>
          <div className={cn('leading-snug text-muted-foreground', isMobile ? 'text-[11px]' : 'text-xs')}>{action.description}</div>
        </div>
        {action.loading
          ? <Loader2 size={16} className={cn('mt-1 shrink-0 animate-spin', action.iconCls)} />
          : <ChevronRight size={16} className="mt-1 shrink-0 text-ink-faint" />
        }
      </button>

      {action.type === 'smart_breakdown' && showBreakdownInput && !action.loading && !hasResult && (
        <div className="px-3.5 pb-3.5">
          <div className="flex gap-2">
            <input value={breakdownTaskName} onChange={e => onBreakdownChange(e.target.value)} onKeyDown={onBreakdownKey} placeholder="Enter task name..." className="min-w-0 flex-1 rounded-lg border border-border bg-muted px-3 py-2 text-[13px] text-foreground outline-none" />
            <button onClick={() => { if (breakdownTaskName.trim()) onExecute(action.id); }} className={cn('flex cursor-pointer items-center gap-1 rounded-lg border-0 px-3.5 py-2 text-xs font-semibold text-white', action.buttonCls)}><Zap size={14} /> Go</button>
          </div>
        </div>
      )}

      {action.loading && (
        <div className="flex flex-col gap-2 px-3.5 pb-3.5">
          {[60, 80, 50, 70, 40].map((pct, idx) => <SkeletonBar key={idx} pct={pct} idx={idx} />)}
        </div>
      )}

      {hasResult && (
        <div className={cn(
          'max-h-[300px] overflow-y-auto border-t border-line-soft bg-muted leading-[1.6] text-foreground',
          isMobile ? 'px-3.5 py-3 text-xs' : 'px-4.5 py-3.5 text-[13px]',
        )}>
          {renderMd(action.result!)}
          <div className="mt-2.5 flex justify-end">
            <button onClick={() => onExecute(action.id)} className="flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 py-1 text-[11px] font-semibold text-muted-foreground"><RefreshCw size={12} /> Refresh</button>
          </div>
        </div>
      )}

      {hasError && !action.loading && (
        <div className={cn(
          'border-t border-line-soft bg-red-soft leading-snug text-red',
          isMobile ? 'px-3.5 py-3 text-xs' : 'px-4.5 py-3.5 text-[13px]',
        )}>
          <div className="mb-1.5 flex items-center gap-1.5"><AlertCircle size={14} /><span className="font-semibold">Error</span></div>
          <div className="mb-2">{action.error}</div>
          <button onClick={() => onExecute(action.id)} className="flex cursor-pointer items-center gap-1 rounded-md border border-[#FECACA] bg-card px-2.5 py-1 text-[11px] font-semibold text-red"><RefreshCw size={11} /> Retry</button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main Component                                                            */
/* -------------------------------------------------------------------------- */

export function AIAssistantView({ tasks, projects, currentProjectId, currentUserId, onAddTask, onUpdateTask }: AIAssistantViewProps) {
  const { isMobile } = useViewport();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [breakdownTaskName, setBreakdownTaskName] = useState('');
  const [showBreakdownInput, setShowBreakdownInput] = useState(false);
  const [quickActions, setQuickActions] = useState<QuickAction[]>([
    { id: 'qa-summarize', type: 'summarize', title: 'Summarize Project', description: 'Get an AI-generated executive summary of your project status', icon: FileText, iconCls: 'text-primary', tileCls: 'bg-accent', buttonCls: 'bg-primary', activeBorderCls: 'border-primary/25', activeShadowCls: 'shadow-[0_4px_12px_color-mix(in_srgb,var(--primary)_8%,transparent)]', loading: false, result: null, error: null },
    { id: 'qa-risk', type: 'risk_analysis', title: 'Risk Analysis', description: 'Identify at-risk tasks, bottlenecks, and potential blockers', icon: ShieldAlert, iconCls: 'text-red', tileCls: 'bg-red-soft', buttonCls: 'bg-red', activeBorderCls: 'border-red/25', activeShadowCls: 'shadow-[0_4px_12px_color-mix(in_srgb,var(--red)_8%,transparent)]', loading: false, result: null, error: null },
    { id: 'qa-assignee', type: 'suggest_assignee', title: 'Suggest Assignee', description: 'Get smart assignment suggestions for unassigned tasks', icon: UserCheck, iconCls: 'text-teal', tileCls: 'bg-teal-soft', buttonCls: 'bg-teal', activeBorderCls: 'border-teal/25', activeShadowCls: 'shadow-[0_4px_12px_color-mix(in_srgb,var(--teal)_8%,transparent)]', loading: false, result: null, error: null },
    { id: 'qa-breakdown', type: 'smart_breakdown', title: 'Smart Task Breakdown', description: 'Break a task into logical subtasks with estimates', icon: ListTree, iconCls: 'text-purple', tileCls: 'bg-purple-soft', buttonCls: 'bg-purple', activeBorderCls: 'border-purple/25', activeShadowCls: 'shadow-[0_4px_12px_color-mix(in_srgb,var(--purple)_8%,transparent)]', loading: false, result: null, error: null },
  ]);

  const project = currentProjectId ? projects[currentProjectId] : null;
  const projectName = project ? project.name : 'No project selected';
  const hasConversation = chatMessages.length > 0;

  /* Inject keyframes once */
  useEffect(() => {
    const id = 'fd-ai-keyframes';
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = ANIM_CSS;
    document.head.appendChild(style);
    return () => { document.getElementById(id)?.remove(); };
  }, []);

  /* Auto-scroll chat */
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMessages, chatLoading]);

  /* API helper */
  const callAI = useCallback(async (type: string, context: Record<string, unknown>) => {
    const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, context }) });
    // The API answers `{ error }` (e.g. 503 when AI is not configured) or
    // `{ message }`; extractErrorMessage reads either shape.
    if (!res.ok) throw new Error(extractErrorMessage(await res.json().catch(() => null), res.status));
    const data = await res.json();
    return data.message as string;
  }, []);

  /* Execute quick action */
  const executeQuickAction = useCallback(async (actionId: string) => {
    const action = quickActions.find(a => a.id === actionId);
    if (!action || action.loading) return;
    setQuickActions(prev => prev.map(a => a.id === actionId ? { ...a, loading: true, result: null, error: null } : a));
    try {
      let context: Record<string, unknown> = {};
      if (action.type === 'summarize') {
        context = { projectName, tasks: tasks.map(t => ({ name: t.name, status: t.status, priority: t.priority, progress: t.progress })) };
      } else if (action.type === 'risk_analysis') {
        context = { projectName, tasks: tasks.map(t => ({ name: t.name, status: t.status, priority: t.priority, progress: t.progress, dueDate: t.dueDate || undefined, assignee: teamById[t.assignee]?.name || undefined })) };
      } else if (action.type === 'suggest_assignee') {
        const unassigned = tasks.filter(t => !t.assignee || t.assignee === '');
        if (unassigned.length === 0) { setQuickActions(prev => prev.map(a => a.id === actionId ? { ...a, loading: false, result: 'All tasks are already assigned! No unassigned tasks found.' } : a)); return; }
        const counts: Record<string, number> = {};
        for (const t of tasks) { if (t.assignee) counts[t.assignee] = (counts[t.assignee] || 0) + 1; }
        context = { unassignedTasks: unassigned.map(t => ({ name: t.name, priority: t.priority })), teamMembers: TEAM.map(m => ({ name: m.name, role: m.role, currentTasks: counts[m.id] || 0 })) };
      } else if (action.type === 'smart_breakdown') {
        if (!breakdownTaskName.trim()) return;
        context = { taskName: breakdownTaskName };
      }
      const result = await callAI(action.type, context);
      setQuickActions(prev => prev.map(a => a.id === actionId ? { ...a, loading: false, result } : a));
      if (action.type === 'smart_breakdown') { setShowBreakdownInput(false); setBreakdownTaskName(''); }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to get AI response';
      setQuickActions(prev => prev.map(a => a.id === actionId ? { ...a, loading: false, error: msg } : a));
      toast.error('AI request failed', { description: msg });
    }
  }, [quickActions, tasks, projectName, breakdownTaskName, callAI]);

  /* Chat send */
  const handleChatSend = useCallback(async () => {
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;
    const userMsg: ChatMessage = { id: 'msg_' + Math.random().toString(36).slice(2, 8), role: 'user', text: trimmed, timestamp: Date.now() };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput(''); setChatLoading(true);
    try {
      const aiText = await callAI('chat', { message: trimmed, projectContext: { projectName, tasks: tasks.map(t => ({ name: t.name, status: t.status, priority: t.priority, progress: t.progress })) } });
      setChatMessages(prev => [...prev, { id: 'msg_' + Math.random().toString(36).slice(2, 8), role: 'ai', text: aiText, timestamp: Date.now() }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed';
      setChatMessages(prev => [...prev, { id: 'msg_' + Math.random().toString(36).slice(2, 8), role: 'ai', text: `Sorry, I couldn't answer that. ${msg}`, timestamp: Date.now() }]);
    } finally { setChatLoading(false); setTimeout(() => chatInputRef.current?.focus(), 100); }
  }, [chatInput, chatLoading, callAI, projectName, tasks]);

  const handleChatKeyDown = useCallback((e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend(); } }, [handleChatSend]);

  if (!currentProjectId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-[72px] text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-accent text-primary">
          <Sparkles size={28} />
        </div>
        <div className="mb-1.5 text-base font-semibold text-foreground">Select a project</div>
        <div className="max-w-[360px] text-[13px] leading-snug text-muted-foreground">
          Select a project from the sidebar to use the AI Assistant with your project data.
        </div>
      </div>
    );
  }

  const suggestions = ['What\'s at risk?', 'Summarize status', 'Suggest priorities', 'What should I focus on?'];

  return (
    <div>
      <SectionHeader title="AI Assistant" subtitle={projectName + ' \u2022 Smart project insights powered by AI'} />

      {/* Quick action grid */}
      <div className={cn('grid', isMobile ? 'mb-4.5 grid-cols-1 gap-2.5' : 'mb-6 grid-cols-2 gap-3.5')}>
        {quickActions.map(action => (
          <ActionCard
            key={action.id}
            action={action}
            isMobile={isMobile}
            showBreakdownInput={showBreakdownInput}
            breakdownTaskName={breakdownTaskName}
            onBreakdownChange={setBreakdownTaskName}
            onBreakdownKey={e => { if (e.key === 'Enter' && breakdownTaskName.trim()) executeQuickAction(action.id); }}
            onExecute={executeQuickAction}
          />
        ))}
      </div>

      {/* Chat section */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className={cn('flex items-center gap-2 border-b border-line-soft', isMobile ? 'px-3.5 py-3' : 'px-4.5 py-3.5')}>
          <MessageSquare size={isMobile ? 15 : 17} className="text-primary" />
          <span className={cn('font-bold text-foreground', isMobile ? 'text-[13px]' : 'text-sm')}>Ask Swifter Manager AI</span>
        </div>

        <div className={cn(
          'flex max-h-[420px] flex-1 flex-col gap-3 overflow-y-auto',
          isMobile ? 'min-h-[240px] p-3' : 'min-h-80 p-4',
        )}>
          {!hasConversation && !chatLoading && (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-5 text-center">
              <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary"><Sparkles size={26} /></div>
              <div className={cn('mb-1 font-bold text-foreground', isMobile ? 'text-sm' : 'text-[15px]')}>AI Project Assistant</div>
              <div className={cn('max-w-[340px] leading-snug text-muted-foreground', isMobile ? 'text-xs' : 'text-[13px]')}>Ask questions about your project, get status updates, planning advice, or help with task breakdowns.</div>
              <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
                {suggestions.map((s, i) => (
                  <button key={i} onClick={() => { setChatInput(s); chatInputRef.current?.focus(); }} className="cursor-pointer rounded-[20px] border border-border bg-muted px-3 py-[5px] text-[11.5px] font-medium text-muted-foreground transition duration-150">{s}</button>
                ))}
              </div>
            </div>
          )}

          {chatMessages.map(msg => (
            <div key={msg.id} className={cn('flex items-start gap-2', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
              {msg.role === 'ai' && <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><Bot size={15} /></div>}
              <div className={cn(
                'leading-[1.6]',
                isMobile ? 'max-w-[80%] px-[13px] py-2.5 text-xs' : 'max-w-[70%] px-[15px] py-3 text-[13px]',
                msg.role === 'user' ? 'rounded-[14px_14px_4px_14px] bg-primary text-white' : 'rounded-[14px_14px_14px_4px] bg-muted text-foreground',
              )}>{renderMd(msg.text)}</div>
              {msg.role === 'user' && <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-foreground"><User size={15} /></div>}
            </div>
          ))}

          {chatLoading && (
            <div className="flex items-start gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><Bot size={15} /></div>
              <div className="rounded-[14px_14px_14px_4px] bg-muted px-[15px] py-3"><LoadingDots /></div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className={cn('flex items-end gap-2 border-t border-line-soft', isMobile ? 'px-3 py-2.5' : 'px-4 py-3')}>
          <textarea ref={chatInputRef} value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={handleChatKeyDown} placeholder="Ask about your project..." rows={1} className={cn(
            'max-h-20 min-h-9 flex-1 resize-none rounded-btn border border-border bg-muted px-[13px] py-[9px] leading-snug text-foreground outline-none',
            isMobile ? 'text-xs' : 'text-[13px]',
          )} onInput={e => { const el = e.target as HTMLTextAreaElement; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 80) + 'px'; }} />
          <button onClick={handleChatSend} disabled={!chatInput.trim() || chatLoading} className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-btn border-0 text-white transition-colors duration-150',
            chatInput.trim() && !chatLoading ? 'cursor-pointer bg-primary' : 'cursor-default bg-border',
          )}><Send size={16} /></button>
        </div>
      </div>
    </div>
  );
}
