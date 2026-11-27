'use client';

import { useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  X,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Clock,
  MessageSquare,
} from 'lucide-react';
import {
  fmtDate,
  TODAY,
  type ApprovalRequest,
  type Task,
  type Project,
} from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { SectionHeader, Avatar, useMemberDirectory } from '../ui';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { toast } from 'sonner';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface ApprovalsViewProps {
  approvals: ApprovalRequest[];
  tasks: Task[];
  projects: Record<string, Project>;
  currentProjectId: string | null;
  currentUserId: string;
  onAddApproval: (approval: ApprovalRequest) => void;
  onResolveApproval: (id: string, approved: boolean, comment?: string) => void;
  onDeleteApproval: (id: string) => void;
}

type FilterTab = 'pending' | 'approved' | 'rejected';

/* -------------------------------------------------------------------------- */
/*  Styles (migrated from inline style objects to Tailwind utilities)         */
/* -------------------------------------------------------------------------- */

/** Form label — repeated, hoisted per the shared-constants rule. */
const FORM_LABEL = 'mb-1 block text-xs font-semibold text-muted-foreground';

/** Standard secondary/primary action buttons (radius 10, min-height 40). */
const BTN_SECONDARY =
  'min-h-10 cursor-pointer rounded-btn border border-border bg-card px-4.5 py-2.5 text-[13px] font-semibold text-muted-foreground';
const BTN_PRIMARY =
  'min-h-10 cursor-pointer rounded-btn border-0 bg-primary px-4.5 py-2.5 text-[13px] font-semibold text-white';

/* -------------------------------------------------------------------------- */
/*  Main Component                                                            */
/* -------------------------------------------------------------------------- */

export function ApprovalsView({
  approvals,
  tasks,
  projects,
  currentProjectId,
  currentUserId,
  onAddApproval,
  onResolveApproval,
  onDeleteApproval,
}: ApprovalsViewProps) {
  const { isMobile } = useViewport();
  // Real member directory (registered by the members hooks) — replaces the
  // hard-coded demo teamById map, which never contained actual colleagues
  // and whose ids could not satisfy the approvals FK (audit H-10).
  const { members: memberDirectory } = useMemberDirectory();
  const memberList = useMemo(() => Object.values(memberDirectory), [memberDirectory]);

  /* ---- State ---- */
  const [activeTab, setActiveTab] = useState<FilterTab>('pending');
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [formTaskId, setFormTaskId] = useState('');
  const [formApproverId, setFormApproverId] = useState('');

  /* ---- Computed ---- */
  const projectTasks = useMemo(() => {
    if (currentProjectId) {
      return tasks.filter(t => {
        const tProject = Object.values(projects).find(p =>
          tasks.some(pt => pt.id === t.id)
        );
        return true; // We'll rely on projectId matching below
      });
    }
    // Filter tasks by checking if they belong to current project via project-task association
    return tasks;
  }, [tasks, currentProjectId, projects]);

  const tasksForProject = useMemo(() => {
    if (!currentProjectId) return tasks;
    // Return all tasks — the user picks from all available
    return tasks;
  }, [tasks, currentProjectId]);

  const pendingApprovals = useMemo(
    () => approvals.filter(a => a.status === 'pending'),
    [approvals]
  );
  const approvedApprovals = useMemo(
    () => approvals.filter(a => a.status === 'approved'),
    [approvals]
  );
  const rejectedApprovals = useMemo(
    () => approvals.filter(a => a.status === 'rejected'),
    [approvals]
  );

  // Stats: approved/rejected this week
  const weekStart = new Date(TODAY);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1); // Monday
  weekStart.setHours(0, 0, 0, 0);

  const approvedThisWeek = useMemo(
    () => approvedApprovals.filter(a => a.resolvedAt && new Date(a.resolvedAt) >= weekStart).length,
    [approvedApprovals, weekStart]
  );
  const rejectedThisWeek = useMemo(
    () => rejectedApprovals.filter(a => a.resolvedAt && new Date(a.resolvedAt) >= weekStart).length,
    [rejectedApprovals, weekStart]
  );

  // Filtered approvals by tab, optionally by current project
  const filteredApprovals = useMemo(() => {
    let list: ApprovalRequest[];
    if (activeTab === 'pending') list = pendingApprovals;
    else if (activeTab === 'approved') list = approvedApprovals;
    else list = rejectedApprovals;

    if (currentProjectId) {
      list = list.filter(a => a.projectId === currentProjectId);
    }
    return list;
  }, [activeTab, pendingApprovals, approvedApprovals, rejectedApprovals, currentProjectId]);

  /* ---- Handlers ---- */
  const handleRequest = useCallback(() => {
    if (!formTaskId || !formApproverId) {
      toast.error('Please select a task and an approver');
      return;
    }
    const task = tasks.find(t => t.id === formTaskId);
    if (!task) return;

    const newApproval: ApprovalRequest = {
      id: `apr-${Date.now()}`,
      taskId: formTaskId,
      projectId: currentProjectId || '',
      requesterId: currentUserId,
      approverId: formApproverId,
      status: 'pending',
      requestedAt: TODAY.toISOString(),
    };
    onAddApproval(newApproval);
    setFormTaskId('');
    setFormApproverId('');
    setShowRequestForm(false);
    toast.success('Approval request created');
  }, [formTaskId, formApproverId, tasks, currentProjectId, currentUserId, onAddApproval]);

  const handleResolve = useCallback((id: string, approved: boolean, comment?: string) => {
    onResolveApproval(id, approved, comment);
    toast.success(approved ? 'Request approved' : 'Request rejected');
  }, [onResolveApproval]);

  const handleDelete = useCallback((id: string) => {
    onDeleteApproval(id);
    toast.success('Approval request deleted');
  }, [onDeleteApproval]);

  /* ---- Tabs config ---- */
  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'pending', label: 'Pending', count: pendingApprovals.length },
    { key: 'approved', label: 'Approved', count: approvedApprovals.length },
    { key: 'rejected', label: 'Rejected', count: rejectedApprovals.length },
  ];

  return (
    <div className={cn('mx-auto w-full max-w-[960px]', isMobile ? 'p-4' : 'p-6')}>
      {/* Header */}
      <SectionHeader
        title="Approvals"
        subtitle="Manage approval workflows for tasks"
        right={
          <button
            onClick={() => setShowRequestForm(f => !f)}
            className={cn(
              'flex min-h-10 cursor-pointer items-center gap-1.5 rounded-btn border-0 font-semibold whitespace-nowrap text-white',
              showRequestForm ? 'bg-sidebar' : 'bg-primary',
              isMobile ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-[13px]',
            )}
          >
            {showRequestForm ? <X size={15} /> : <Plus size={15} />}
            {showRequestForm ? 'Cancel' : 'Request Approval'}
          </button>
        }
      />

      {/* Stats bar */}
      <div className={cn('mb-5 grid grid-cols-3', isMobile ? 'gap-2' : 'gap-3')}>
        {[
          { label: 'Pending', value: pendingApprovals.length, valueCls: 'text-amber', cardCls: 'border-amber/15 bg-amber-soft' },
          { label: 'Approved This Week', value: approvedThisWeek, valueCls: 'text-green', cardCls: 'border-green/15 bg-green-soft' },
          { label: 'Rejected This Week', value: rejectedThisWeek, valueCls: 'text-red', cardCls: 'border-red/15 bg-red-soft' },
        ].map(s => (
          <div key={s.label} className={cn(
            'rounded-xl border text-center',
            s.cardCls,
            isMobile ? 'px-3 py-2.5' : 'px-4 py-3.5',
          )}>
            <div className={cn('font-bold', s.valueCls, isMobile ? 'text-[20px]' : 'text-[26px]')}>{s.value}</div>
            <div className={cn('mt-0.5 font-semibold text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-xs')}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Request Approval Form */}
      {showRequestForm && (
        <div className={cn(
          'mb-5 rounded-2xl border-2 border-primary bg-card shadow-[0_2px_8px_rgba(254,128,41,0.08)]',
          isMobile ? 'p-3.5' : 'p-5',
        )}>
          <div className={cn('mb-3.5 font-bold text-foreground', isMobile ? 'text-sm' : 'text-[15px]')}>
            New Approval Request
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <label className={FORM_LABEL}>
                Task
              </label>
              <select
                value={formTaskId}
                onChange={e => setFormTaskId(e.target.value)}
                className={cn(selectClasses, 'cursor-pointer')}
              >
                <option value="">Select a task...</option>
                {tasksForProject.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_LABEL}>
                Approver
              </label>
              <select
                value={formApproverId}
                onChange={e => setFormApproverId(e.target.value)}
                className={cn(selectClasses, 'cursor-pointer')}
              >
                <option value="">Select an approver...</option>
                {memberList
                  .filter(m => m.id !== currentUserId)
                  .map(m => (
                    <option key={m.id} value={m.id}>{m.name}{m.role ? ` — ${m.role}` : ''}</option>
                  ))}
              </select>
            </div>
            <div className="mt-1 flex justify-end gap-2">
              <button
                onClick={() => { setShowRequestForm(false); setFormTaskId(''); setFormApproverId(''); }}
                className={BTN_SECONDARY}
              >
                Cancel
              </button>
              <button
                onClick={handleRequest}
                disabled={!formTaskId || !formApproverId}
                className={cn(
                  BTN_PRIMARY,
                  formTaskId && formApproverId ? 'cursor-pointer' : 'cursor-not-allowed opacity-50',
                )}
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter tabs */}
      <div className="mb-5 flex gap-1 border-b border-border">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 border-0 border-b-2 bg-transparent px-4 py-2 transition-colors duration-200',
              isMobile ? 'text-xs' : 'text-sm',
              activeTab === tab.key ? 'border-primary font-bold text-foreground' : 'border-transparent font-medium text-muted-foreground',
            )}
          >
            {tab.label}
            <span className={cn(
              'rounded-lg px-[7px] py-px text-[10.5px] font-bold',
              activeTab === tab.key ? 'bg-accent text-primary' : 'bg-muted text-muted-foreground',
            )}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Approval Cards */}
      {filteredApprovals.length === 0 ? (
        <div className={cn('flex flex-col items-center justify-center text-center', isMobile ? 'p-10' : 'p-15')}>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <ShieldCheck size={26} className="text-ink-faint" />
          </div>
          <div className={cn('mb-1.5 font-bold text-foreground', isMobile ? 'text-[15px]' : 'text-[17px]')}>
            No {activeTab === 'pending' ? 'pending' : activeTab} approvals
          </div>
          <div className="max-w-[360px] text-[13px] leading-snug text-muted-foreground">
            {activeTab === 'pending'
              ? 'All approval requests have been resolved. Create a new request to get started.'
              : `No ${activeTab} approvals${currentProjectId ? ' in this project' : ''} yet.`}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredApprovals.map(approval => {
            const task = tasks.find(t => t.id === approval.taskId);
            const project = projects[approval.projectId];
            const requester = memberDirectory[approval.requesterId];
            const approver = memberDirectory[approval.approverId];

            return (
              <ApprovalCard
                key={approval.id}
                approval={approval}
                task={task}
                project={project}
                requester={requester ? { ...requester, role: requester.role ?? '', color: requester.color ?? '' } : undefined}
                approver={approver ? { ...approver, role: approver.role ?? '', color: approver.color ?? '' } : undefined}
                isMobile={isMobile}
                onResolve={handleResolve}
                onDelete={handleDelete}
                canResolve={approval.approverId === currentUserId || approval.requesterId === currentUserId}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Approval Card                                                             */
/* -------------------------------------------------------------------------- */

function ApprovalCard({
  approval,
  task,
  project,
  requester,
  approver,
  isMobile,
  onResolve,
  onDelete,
  canResolve,
}: {
  approval: ApprovalRequest;
  task?: Task;
  project?: Project;
  requester?: { id: string; name: string; role: string; color: string };
  approver?: { id: string; name: string; role: string; color: string };
  isMobile: boolean;
  onResolve: (id: string, approved: boolean, comment?: string) => void;
  onDelete: (id: string) => void;
  canResolve: boolean;
}) {
  const [showComment, setShowComment] = useState(false);
  const [comment, setComment] = useState('');

  const handleAction = (approved: boolean) => {
    onResolve(approval.id, approved, comment.trim() || undefined);
    setShowComment(false);
    setComment('');
  };

  const statusBadge = approval.status === 'approved'
    ? { label: 'Approved', badgeCls: 'bg-green-soft text-green', icon: <CheckCircle2 size={13} /> }
    : approval.status === 'rejected'
      ? { label: 'Rejected', badgeCls: 'bg-red-soft text-red', icon: <XCircle size={13} /> }
      : { label: 'Pending', badgeCls: 'bg-amber-soft text-amber', icon: <Clock size={13} /> };

  return (
    <div className={cn('rounded-2xl border border-border bg-card shadow-card', isMobile ? 'p-3.5' : 'p-4.5')}>
      {/* Top row: Task name + status */}
      <div className="mb-3 flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className={cn('mb-1 font-bold leading-tight text-foreground', isMobile ? 'text-sm' : 'text-[15.5px]')}>
            {task?.name || 'Unknown task'}
          </div>
          {project && (
            <div className="flex items-center gap-1.5">
              <div className="h-2 w-2 shrink-0 rounded-full bg-(--data-color)" style={dataColorStyle(project.color)} />
              <span className="text-xs font-medium text-muted-foreground">{project.name}</span>
              <span className="text-xs text-ink-faint">·</span>
              <span className="text-xs text-muted-foreground">{fmtDate(approval.requestedAt)}</span>
            </div>
          )}
        </div>
        {/* Status badge */}
        <div className={cn(
          'flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-bold',
          statusBadge.badgeCls,
        )}>
          {statusBadge.icon}
          {statusBadge.label}
        </div>
      </div>

      {/* People row */}
      <div className={cn(
        'mb-3.5 flex',
        isMobile ? 'flex-col items-start gap-2.5' : 'flex-row items-center gap-4',
      )}>
        {/* Requester */}
        <div className="flex items-center gap-2">
          {requester && <Avatar id={requester.id} size={28} />}
          <div>
            <div className="text-xs font-semibold leading-tight text-foreground">
              {requester?.name || 'Unknown'}
            </div>
            <div className="text-[11px] text-muted-foreground">Requester</div>
          </div>
        </div>

        {/* Arrow */}
        <div className="shrink-0 text-ink-faint">
          <ChevronRight size={16} className={isMobile ? 'rotate-90' : undefined} />
        </div>

        {/* Approver */}
        <div className="flex items-center gap-2">
          {approver && <Avatar id={approver.id} size={28} />}
          <div>
            <div className="text-xs font-semibold leading-tight text-foreground">
              {approver?.name || 'Unknown'}
            </div>
            <div className="text-[11px] text-muted-foreground">Approver</div>
          </div>
        </div>
      </div>

      {/* Resolved info */}
      {(approval.status !== 'pending') && (
        <div className="mb-3.5">
          {approval.resolvedAt && (
            <div className="mb-1 text-xs text-muted-foreground">
              Resolved {fmtDate(approval.resolvedAt)}
            </div>
          )}
          {approval.comment && (
            <div className="flex items-start gap-2 rounded-btn bg-muted px-3 py-2 text-[13px] leading-snug text-foreground">
              <MessageSquare size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
              {approval.comment}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      {approval.status === 'pending' ? (
        <div className="flex flex-col gap-2.5">
          {/* Comment toggle */}
          {canResolve && (
            <button
              onClick={() => setShowComment(c => !c)}
              className="flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-btn border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground"
            >
              <MessageSquare size={13} />
              {showComment ? 'Hide comment' : 'Add comment (optional)'}
            </button>
          )}
          {showComment && canResolve && (
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder="Add a comment..."
              rows={2}
              className="min-h-[60px] w-full resize-y rounded-btn border border-border bg-muted px-3 py-2.5 text-[13px] text-foreground outline-none"
            />
          )}
          <div className="flex gap-2">
            {canResolve && (
              <>
                <button
                  onClick={() => handleAction(true)}
                  className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-btn border-0 bg-green px-4 py-[9px] text-[13px] font-semibold text-white"
                >
                  <CheckCircle2 size={15} />
                  Approve
                </button>
                <button
                  onClick={() => handleAction(false)}
                  className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-btn border-0 bg-red px-4 py-[9px] text-[13px] font-semibold text-white"
                >
                  <XCircle size={15} />
                  Reject
                </button>
              </>
            )}
            <button
              onClick={() => onDelete(approval.id)}
              title="Delete request"
              className="flex min-h-10 cursor-pointer items-center justify-center rounded-btn border-0 bg-red-soft px-3.5 py-[9px] text-red"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <button
            onClick={() => onDelete(approval.id)}
            title="Delete request"
            className="flex min-h-9 cursor-pointer items-center justify-center rounded-btn border-0 bg-red-soft px-3 py-2 text-red"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

/* ChevronRight needed but not imported above — use inline SVG */
function ChevronRight({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}
