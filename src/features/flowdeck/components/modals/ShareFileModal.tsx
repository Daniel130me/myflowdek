'use client';

import React, { useState } from 'react';
import { X, Share2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ShareFileModalProps {
  fileId: string;
  fileName: string;
  isOpen: boolean;
  onClose: () => void;
  shareEndpoint?: string;
}

export function ShareFileModal({ fileId, fileName, isOpen, onClose, shareEndpoint }: ShareFileModalProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'reader' | 'writer'>('reader');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setLoading(true);
    try {
      const res = await fetch(shareEndpoint ?? `/api/files/${fileId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), role }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Sharing failed');

      toast.success(data.message ?? `Shared "${fileName}" with ${email}`);
      setEmail('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to share file');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-[rgba(31,33,36,0.5)] p-4 backdrop-blur-[4px]">
      <div className="w-[440px] max-w-full rounded-2xl bg-card p-6 shadow-[0_20px_40px_rgba(0,0,0,0.15)]">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 size={18} className="text-primary" />
            <span className="text-base font-bold text-foreground">
              Share in Provider
            </span>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer border-0 bg-transparent text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mb-4 text-[13px] text-muted-foreground">
          Grant access to <strong>{fileName}</strong> directly on Google Drive / Cloud Provider. The cloud provider controls actual permissions.
        </div>

        <form onSubmit={handleShare} className="flex flex-col gap-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Teammate Email
            </label>
            <div className="relative">
              <Mail size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="email"
                required
                placeholder="colleague@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-border py-2 pl-8 pr-2.5 text-[13px] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Permission Role
            </label>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setRole('reader')}
                className={cn(
                  'flex-1 cursor-pointer rounded-lg p-2 text-xs font-semibold',
                  role === 'reader'
                    ? 'border-[1.5px] border-primary bg-accent text-primary'
                    : 'border border-border bg-card text-foreground',
                )}
              >
                Viewer (Read)
              </button>
              <button
                type="button"
                onClick={() => setRole('writer')}
                className={cn(
                  'flex-1 cursor-pointer rounded-lg p-2 text-xs font-semibold',
                  role === 'writer'
                    ? 'border-[1.5px] border-primary bg-accent text-primary'
                    : 'border border-border bg-card text-foreground',
                )}
              >
                Editor (Write)
              </button>
            </div>
          </div>

          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-muted-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className={cn(
                'rounded-lg border-0 bg-primary px-4 py-2 text-xs font-semibold text-white',
                loading ? 'cursor-not-allowed' : 'cursor-pointer',
              )}
            >
              {loading ? 'Granting...' : 'Grant Access'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
