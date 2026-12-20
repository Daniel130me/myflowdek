'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Keyframe injection helper
// ---------------------------------------------------------------------------
// Inserts the `skeletonPulse` keyframe into <head> exactly once per document.
// Uses useEffect so it never runs during SSR.

const STYLE_ID = '__skeleton-pulse-keyframe';

function useSkeletonKeyframe() {
  const injected = useRef(false);

  useEffect(() => {
    if (injected.current) return;
    if (document.getElementById(STYLE_ID)) {
      injected.current = true;
      return;
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      @keyframes skeletonPulse {
        0%   { opacity: 1;   }
        50%  { opacity: 0.4; }
        100% { opacity: 1;   }
      }
    `;
    document.head.appendChild(style);
    injected.current = true;
  }, []);
}

// ---------------------------------------------------------------------------
// 1. Skeleton — base building block
// ---------------------------------------------------------------------------

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  style?: React.CSSProperties;
  className?: string;
}

/**
 * A generic pulsing skeleton placeholder.
 * Accepts width, height, borderRadius, and arbitrary inline styles.
 * Width/height/radius stay inline (dynamic numeric props); the surface color
 * and pulse animation are utilities, overridable via `className` (cn merges).
 */
export function Skeleton({
  width,
  height,
  borderRadius = 8,
  style,
  className,
}: SkeletonProps) {
  useSkeletonKeyframe();

  return (
    <div
      className={cn('bg-[#E5E7EB] animate-[skeletonPulse_1.5s_ease-in-out_infinite]', className)}
      style={{ width, height, borderRadius, ...style }} // dynamic value from props
    />
  );
}

// ---------------------------------------------------------------------------
// 2. AuthPageSkeleton — full-page skeleton for login / onboarding / invitation
// ---------------------------------------------------------------------------

export function AuthPageSkeleton() {
  useSkeletonKeyframe();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background">
      {/* Card container */}
      <div className="flex w-full max-w-[420px] flex-col items-center gap-5 rounded-2xl bg-card px-8 py-10 shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
        {/* Logo circle */}
        <Skeleton width={40} height={40} borderRadius="50%" />

        {/* Title placeholder */}
        <Skeleton width="60%" height={20} borderRadius={6} />

        {/* Subtitle placeholder */}
        <Skeleton width="80%" height={14} borderRadius={6} />

        {/* Input skeletons */}
        {[1, 2, 3].map((i) => (
          <Skeleton
            key={i}
            width="100%"
            height={44}
            borderRadius={10}
          />
        ))}

        {/* Button skeleton */}
        <Skeleton
          width="100%"
          height={44}
          borderRadius={10}
          className="bg-[#D4D4D4]"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. ProductShellSkeleton — full app shell skeleton (sidebar + topbar + content)
// ---------------------------------------------------------------------------

interface ProductShellSkeletonProps {
  sidebarWidth?: number;
  topbarHeight?: number;
  content?: React.ReactNode;
}

export function ProductShellSkeleton({
  sidebarWidth = 248,
  topbarHeight = 56,
  content,
}: ProductShellSkeletonProps) {
  useSkeletonKeyframe();

  const SidebarItem = ({ width }: { width: number | string }) => (
    <Skeleton
      width={width}
      height={32}
      borderRadius={8}
      className="bg-white/8"
    />
  );

  return (
    <div className="flex h-dvh flex-row overflow-hidden">
      {/* ---- Sidebar ---- */}
      {/* Hidden on phones: the real mobile shell has no sidebar, so showing
          one here made the layout jump once the app loaded. */}
      <div
        className="hidden flex-col gap-2.5 bg-sidebar px-4 py-5 md:flex"
        // dynamic value from props
        style={{ width: sidebarWidth, minWidth: sidebarWidth }}
      >
        <Skeleton
          width={32}
          height={32}
          borderRadius={8}
          className="mb-4 bg-white/12"
        />

        {[140, 120, 160, 110, 150].map((w, i) => (
          <SidebarItem key={`nav-${i}`} width={w} />
        ))}

        <div className="my-2 h-px bg-white/10" />

        {[130, 100, 145].map((w, i) => (
          <SidebarItem key={`sec-${i}`} width={w} />
        ))}
      </div>

      {/* ---- Main area (topbar + content) ---- */}
      <div className="flex flex-1 flex-col">
        <div
          className="flex items-center justify-between border-b border-border bg-card px-3 md:px-6"
          // dynamic value from props
          style={{ height: topbarHeight, minHeight: topbarHeight }}
        >
          <Skeleton width={200} height={32} borderRadius={8} />

          <div className="flex gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} width={32} height={32} borderRadius="50%" />
            ))}
          </div>
        </div>

        {/* Content area placeholder */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto bg-background px-3 py-4 md:px-8 md:py-7">
          {content ?? <ProjectOverviewSkeleton />}
        </div>

        {/* Phone bottom navigation placeholder (matches the real BottomNav). */}
        <div className="flex h-16 items-center justify-around border-t border-border bg-card md:hidden">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width={28} height={28} borderRadius={8} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. RootPageSkeleton — centered pulsing logo for root redirect page
// ---------------------------------------------------------------------------

export function RootPageSkeleton() {
  useSkeletonKeyframe();

  return (
    <div className="flex h-dvh items-center justify-center bg-background">
      <Skeleton width={48} height={48} borderRadius="50%" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. ProjectOverviewSkeleton / ViewContentSkeleton — project dashboard / overview
// ---------------------------------------------------------------------------

export function ProjectOverviewSkeleton() {
  useSkeletonKeyframe();

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Header row: Title + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton width={28} height={28} borderRadius={8} />
          <Skeleton width={220} height={28} borderRadius={6} />
        </div>
        <div className="flex gap-2.5">
          <Skeleton width={90} height={36} borderRadius={8} />
          <Skeleton width={110} height={36} borderRadius={8} />
        </div>
      </div>

      {/* KPI / Metric Stat cards row */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card px-5 py-[18px]"
          >
            <Skeleton width="45%" height={14} borderRadius={4} />
            <Skeleton width="60%" height={26} borderRadius={6} />
          </div>
        ))}
      </div>

      {/* Main Section Content Card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
        <div className="mb-2 flex items-center justify-between">
          <Skeleton width={160} height={20} borderRadius={6} />
          <Skeleton width={80} height={28} borderRadius={6} />
        </div>

        {/* Task rows */}
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 rounded-btn bg-gray-wash px-3.5 py-3"
          >
            <div className="flex flex-1 items-center gap-3">
              <Skeleton width={18} height={18} borderRadius={4} />
              {/* dynamic value from loop index — row-width variation */}
              <Skeleton width={`${40 + (i % 3) * 20}%`} height={14} borderRadius={4} />
            </div>
            <div className="flex items-center gap-4">
              <Skeleton width={60} height={22} borderRadius={12} />
              <Skeleton width={26} height={26} borderRadius="50%" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. ProjectListSkeleton / PortfolioSkeleton — list/grid of project cards
// ---------------------------------------------------------------------------

export function ProjectListSkeleton() {
  useSkeletonKeyframe();

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Title & action */}
      <div className="flex items-center justify-between">
        <Skeleton width={180} height={28} borderRadius={6} />
        <Skeleton width={120} height={36} borderRadius={8} />
      </div>

      {/* Grid of project cards */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card px-[22px] py-5"
          >
            <div className="flex items-center gap-3">
              <Skeleton width={12} height={12} borderRadius={3} />
              <Skeleton width="65%" height={18} borderRadius={4} />
            </div>
            <Skeleton width="90%" height={12} borderRadius={4} />
            <Skeleton width="70%" height={12} borderRadius={4} />
            <div className="mt-2 flex items-center justify-between">
              <Skeleton width="40%" height={8} borderRadius={4} />
              <div className="flex gap-1.5">
                <Skeleton width={24} height={24} borderRadius="50%" />
                <Skeleton width={24} height={24} borderRadius="50%" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. TableSkeleton — generic data table skeleton
// ---------------------------------------------------------------------------

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  useSkeletonKeyframe();

  return (
    <div className="flex w-full flex-col gap-5">
      {/* Search and filter controls */}
      <div className="flex items-center justify-between gap-3">
        <Skeleton width={240} height={36} borderRadius={8} />
        <div className="flex gap-2.5">
          <Skeleton width={80} height={36} borderRadius={8} />
          <Skeleton width={100} height={36} borderRadius={8} />
        </div>
      </div>

      {/* Table container */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {/* Table header */}
        <div className="flex items-center justify-between border-b border-border bg-gray-wash px-5 py-3.5">
          <Skeleton width={120} height={14} borderRadius={4} />
          <Skeleton width={80} height={14} borderRadius={4} />
          <Skeleton width={80} height={14} borderRadius={4} />
          <Skeleton width={60} height={14} borderRadius={4} />
        </div>

        {/* Table rows */}
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={cn(
              'flex items-center justify-between px-5 py-4',
              i === rows - 1 ? 'border-b-0' : 'border-b border-border',
            )}
          >
            <div className="flex flex-[2] items-center gap-3">
              <Skeleton width={16} height={16} borderRadius={4} />
              <Skeleton width="60%" height={14} borderRadius={4} />
            </div>
            <div className="flex-1">
              <Skeleton width={70} height={22} borderRadius={12} />
            </div>
            <div className="flex-1">
              <Skeleton width={60} height={14} borderRadius={4} />
            </div>
            <div className="flex flex-[0.5] justify-end">
              <Skeleton width={26} height={26} borderRadius="50%" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. TaskDetailSkeleton — task modal / standalone task page skeleton
// ---------------------------------------------------------------------------

export function TaskDetailSkeleton() {
  useSkeletonKeyframe();

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6 rounded-2xl bg-card px-8 py-7">
      {/* Breadcrumb / Top row */}
      <div className="flex items-center justify-between">
        <Skeleton width={180} height={16} borderRadius={4} />
        <Skeleton width={80} height={30} borderRadius={6} />
      </div>

      {/* Task title */}
      <Skeleton width="75%" height={32} borderRadius={8} />

      {/* Properties grid */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4 border-y border-border px-0 py-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton width={50} height={12} borderRadius={3} />
            <Skeleton width={100} height={24} borderRadius={6} />
          </div>
        ))}
      </div>

      {/* Description box */}
      <div className="flex flex-col gap-2.5">
        <Skeleton width={90} height={14} borderRadius={4} />
        <Skeleton width="100%" height={80} borderRadius={8} />
      </div>

      {/* Comments section */}
      <div className="mt-3 flex flex-col gap-3">
        <Skeleton width={100} height={16} borderRadius={4} />
        <div className="flex items-start gap-3">
          <Skeleton width={32} height={32} borderRadius="50%" />
          <Skeleton width="100%" height={60} borderRadius={8} />
        </div>
      </div>
    </div>
  );
}
