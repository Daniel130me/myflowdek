'use client';

import { useState, useEffect, useCallback } from 'react';
import { Users, Building2, Activity, Heart, AlertTriangle, HardDrive, TrendingUp, Shield } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { TableSkeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/shared/utils/format';
import { dataColorStyle } from '@/features/core/model/palette';
import { cn } from '@/lib/utils';
import { routes } from '@/shared/navigation/routes';
import { withRedirectParam } from '@/shared/navigation/safe-redirect';
import { DisputesPanel } from '@/features/admin/DisputesPanel';
import { PlatformSettingsPanel } from '@/features/admin/PlatformSettingsPanel';
import { SupportMessagesPanel } from '@/features/admin/SupportMessagesPanel';
import { ErrorReportsPanel } from '@/features/admin/ErrorReportsPanel';
import { UsagePanel } from '@/features/admin/UsagePanel';

/**
 * Internal Swifter Manager Admin Dashboard.
 *
 * Accessible only by SUPER_ADMIN users. The API routes enforce this via
 * requireSuperAdmin(), so if a non-admin visits the page the API calls
 * will return 403 and the page will show an access-denied message.
 *
 * Shows:
 *   - Overview cards (users, workspaces, projects, tasks, storage, failed logins)
 *   - Users table (email, status, platformRole, onboarded, verified)
 *   - Workspaces table (name, members, projects)
 *   - Recent audit events
 *   - System health (DB latency, migrations)
 *   - Platform settings: payment provider, keys and fee; Google sign-in client
 *     (secrets stored encrypted)
 *   - Talent disputes over money held in escrow, with the decision buttons
 *   - Contact messages and in-app feedback
 *   - Grouped error reports from browsers and the server
 *   - Usage: active people and the most-used areas (first-party counts)
 */

interface Overview {
  users: { total: number; active: number; disabled: number; deleted: number; onboarded: number; verified: number; newRegistrations7d: number };
  workspaces: number;
  projects: number;
  tasks: number;
  comments: number;
  files: number;
  storage: { bytesUsed: number; mbUsed: number };
  security: { failedLogins24h: number };
}

interface AdminUser {
  id: string; email: string; name: string | null; status: string; platformRole: string;
  emailVerifiedAt: string | null; onboardedAt: string | null; createdAt: string;
  _count: { workspaces: number; ownedProjects: number; assignedTasks: number };
}

interface AdminWorkspace {
  id: string; name: string; slug: string; createdAt: string;
  _count: { members: number; projects: number };
}

interface AuditEvent {
  id: string; action: string; ip: string | null; createdAt: string;
  user: { id: string; name: string | null; email: string } | null;
}

interface SystemHealth {
  status: string; database: string; dbLatencyMs: number; migrations: number; timestamp: string;
}

/* Health values are healthy/unhealthy flags — the two colors map to the
   green/red category tokens. */
const OK_TEXT = 'text-green';
const BAD_TEXT = 'text-red';

/** Shared card + row chrome for the three tables below. */
const CARD_CLASSES = 'rounded-xl border border-border bg-card p-5';
const ROW_CLASSES = 'flex items-center gap-2.5 border-b border-line-soft';
const PILL_CLASSES = 'rounded-md px-2 py-0.5 text-[11px] font-semibold';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [workspaces, setWorkspaces] = useState<AdminWorkspace[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, usersRes, wsRes, auditRes, healthRes] = await Promise.all([
        fetch('/api/admin/overview'),
        fetch('/api/admin/users?limit=20'),
        fetch('/api/admin/workspaces?limit=20'),
        fetch('/api/admin/audit?limit=20'),
        fetch('/api/admin/health'),
      ]);

      // Signed-out visitors go to sign-in and come back here; signed-in
      // non-admins see the access-denied panel. Both used to fall through to
      // an empty dashboard shell.
      if (ovRes.status === 401) {
        router.replace(withRedirectParam(routes.login(), routes.admin()));
        return;
      }
      if (ovRes.status === 403) { setError('Super admin access required'); return; }
      if (!ovRes.ok) { setError('Failed to load admin data'); return; }

      if (ovRes.ok) setOverview(await ovRes.json());
      if (usersRes.ok) setUsers((await usersRes.json()).users ?? []);
      if (wsRes.ok) setWorkspaces((await wsRes.json()).workspaces ?? []);
      if (auditRes.ok) setAudit((await auditRes.json()).events ?? []);
      if (healthRes.ok) setHealth(await healthRes.json());
    } catch {
      setError('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  if (loading) {
    return (
      <div className="p-10">
        <TableSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <div className="text-center">
          <Shield size={48} className="mb-4 text-red" />
          <h2 className="mb-2 text-xl font-bold text-foreground">Access Denied</h2>
          <p className="mb-5 text-sm text-ink-faint">{error}</p>
          <button onClick={() => router.push(routes.projects())} className="cursor-pointer rounded-btn border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white">
            Go to app
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background p-4 text-foreground sm:p-8">
      <div className="mx-auto max-w-[1200px]">
        {/* Header */}
        <div className="mb-8">
          <h1 className="mb-1 text-[28px] font-extrabold">Swifter Manager Admin</h1>
          <p className="text-sm text-ink-faint">Internal platform dashboard — SUPER_ADMIN only</p>
        </div>

        {/* Overview cards */}
        {overview && (
          <div className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            <StatCard icon={Users} label="Total Users" value={overview.users.total} subtext={`${overview.users.active} active, ${overview.users.disabled} disabled`} color="#0891B2" />
            <StatCard icon={TrendingUp} label="New (7 days)" value={overview.users.newRegistrations7d} subtext={`${overview.users.onboarded} onboarded, ${overview.users.verified} verified`} color="#16A34A" />
            <StatCard icon={Building2} label="Workspaces" value={overview.workspaces} subtext={`${overview.projects} projects`} color="#7C3AED" />
            <StatCard icon={Activity} label="Tasks" value={overview.tasks} subtext={`${overview.comments} comments, ${overview.files} files`} color="#C2410C" />
            <StatCard icon={HardDrive} label="Storage" value={`${overview.storage.mbUsed} MB`} subtext={`${overview.files} files`} color="#D97706" />
            <StatCard icon={AlertTriangle} label="Failed Logins (24h)" value={overview.security.failedLogins24h} subtext="Security monitor" color="#DC2626" />
          </div>
        )}

        {/* System health */}
        {health && (
          <div className={cn(CARD_CLASSES, 'mb-8')}>
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
              <Heart size={18} className={health.status === 'healthy' ? OK_TEXT : BAD_TEXT} />
              System Health
            </h2>
            <div className="flex flex-wrap gap-8">
              <HealthItem label="Status" value={health.status} color={health.status === 'healthy' ? '#16A34A' : '#DC2626'} />
              <HealthItem label="Database" value={health.database} color={health.database === 'connected' ? '#16A34A' : '#DC2626'} />
              <HealthItem label="DB Latency" value={`${health.dbLatencyMs}ms`} />
              <HealthItem label="Migrations" value={String(health.migrations)} />
            </div>
          </div>
        )}

        {/* Tables */}
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Users */}
          <div className={CARD_CLASSES}>
            <h2 className="mb-4 text-base font-bold">Recent Users</h2>
            <div className="max-h-[360px] overflow-y-auto">
              {users.map(u => (
                <div key={u.id} className={cn(ROW_CLASSES, 'py-2')}>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">
                    {u.email[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold">{u.name ?? u.email}</div>
                    <div className="text-[11px] text-ink-faint">{u.email}</div>
                  </div>
                  <span className={cn(PILL_CLASSES, u.status === 'ACTIVE' ? 'bg-green-soft text-green' : 'bg-red-soft text-red')}>
                    {u.status}
                  </span>
                  {u.platformRole === 'SUPER_ADMIN' && (
                    <span className="rounded bg-amber-soft px-1.5 py-0.5 text-[10px] font-semibold text-amber">ADMIN</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Workspaces */}
          <div className={CARD_CLASSES}>
            <h2 className="mb-4 text-base font-bold">Workspaces</h2>
            <div className="max-h-[360px] overflow-y-auto">
              {workspaces.map(w => (
                <div key={w.id} className={cn(ROW_CLASSES, 'py-2')}>
                  <Building2 size={16} className="text-ink-faint" />
                  <div className="flex-1">
                    <div className="text-[13px] font-semibold">{w.name}</div>
                    <div className="text-[11px] text-ink-faint">{w._count.members} members · {w._count.projects} projects</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Messages, errors and usage (each loads its own data) */}
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SupportMessagesPanel cardClassName={CARD_CLASSES} />
          <ErrorReportsPanel cardClassName={CARD_CLASSES} />
        </div>
        <div className="mb-8">
          <UsagePanel cardClassName={CARD_CLASSES} />
        </div>

        {/* Platform settings and Talent disputes (each loads its own data) */}
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PlatformSettingsPanel cardClassName={CARD_CLASSES} />
          <DisputesPanel cardClassName={CARD_CLASSES} />
        </div>

        {/* Audit log */}
        <div className={CARD_CLASSES}>
          <h2 className="mb-4 text-base font-bold">Recent Audit Events</h2>
          <div className="max-h-[320px] overflow-y-auto">
            {audit.map(e => (
              <div key={e.id} className={cn(ROW_CLASSES, 'gap-2.5 py-1.5')}>
                <span className="min-w-[100px] rounded-md bg-muted px-2 py-0.5 text-center text-[11px] font-semibold text-muted-foreground">
                  {e.action}
                </span>
                <span className="text-[13px] text-muted-foreground">{e.user?.email ?? 'system'}</span>
                {e.ip && <span className="text-[11px] text-ink-faint">{e.ip}</span>}
                <span className="ml-auto text-[11px] text-ink-faint">{formatDateTime(new Date(e.createdAt))}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, subtext, color }: { icon: any; label: string; value: string | number; subtext: string; color: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center gap-2.5">
        {/* data-driven accent color from the card config (bridge + tint) */}
        <div
          style={dataColorStyle(color)}
          className="flex h-9 w-9 items-center justify-center rounded-btn bg-(--data-color)/10 text-(--data-color)"
        >
          <Icon size={18} />
        </div>
        <span className="text-[13px] font-semibold text-ink-faint">{label}</span>
      </div>
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="mt-1 text-[11px] text-ink-faint">{subtext}</div>
    </div>
  );
}

function HealthItem({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold text-ink-faint">{label}</div>
      <div
        style={color ? dataColorStyle(color) : undefined}
        className={cn('text-sm font-bold', color ? 'text-(--data-color)' : 'text-foreground')}
      >
        {value}
      </div>
    </div>
  );
}
