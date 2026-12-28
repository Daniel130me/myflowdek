'use client';

import { Share, SquarePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '@/features/core/components/ui/Modal';
import { promptInstall } from './install-prompt';
import { useInstallState } from './useInstallState';

/**
 * Install Swifter Manager on this device: the browser's own prompt where it
 * has one, or the two Share-sheet steps on iPhone and iPad.
 */
export function InstallAppDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useInstallState();

  const install = async () => {
    const accepted = await promptInstall();
    onClose();
    if (accepted) toast.success('Swifter Manager is installed. Open it from your home screen or app list.');
  };

  return (
    <Modal open={open} onClose={onClose} label="Install the app" labelId="install-app-title" variant="center" className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="install-app-title" className="m-0 text-lg font-bold text-foreground">Install the app</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-foreground hover:bg-muted">
          <X size={20} />
        </button>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Open Swifter Manager from your home screen like any other app, full screen, with notifications and the changes you make offline sent when you&apos;re back online.
      </p>

      {state === 'available' && (
        <button type="button" onClick={install} className="min-h-11 w-full cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-white">
          Install
        </button>
      )}

      {state === 'ios' && (
        <ol className="m-0 grid list-decimal gap-3 pl-5 text-sm text-foreground">
          <li>Tap the Share button <Share size={16} aria-label="Share" className="inline align-text-bottom" /> in Safari&apos;s toolbar.</li>
          <li>Choose <strong>Add to Home Screen</strong> <SquarePlus size={16} aria-hidden="true" className="inline align-text-bottom" />, then <strong>Add</strong>.</li>
        </ol>
      )}

      {state === 'installed' && <p className="m-0 text-sm text-foreground">It&apos;s already installed on this device.</p>}

      {state === 'unavailable' && (
        <p className="m-0 text-sm text-foreground">
          This browser can&apos;t install apps. Open swiftermanager.com in Chrome or Edge on a computer or Android phone, or in Safari on an iPhone or iPad.
        </p>
      )}
    </Modal>
  );
}
