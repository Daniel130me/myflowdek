/**
 * Whether Swifter Manager can be installed on this device, and how.
 *
 * Chrome, Edge and Android fire `beforeinstallprompt` once, early, often
 * before any React component mounts, so it is caught here at module load
 * (this module is imported by the root ServiceWorkerRegistrar) and kept.
 * iPhone and iPad have no such event: installing is "Share → Add to Home
 * Screen", which we can only explain.
 */

/** The non-standard event Chromium browsers send when the app can be installed. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState =
  | 'installed'   // already running as the installed app
  | 'available'   // the browser can show its own install prompt
  | 'ios'         // iPhone/iPad Safari: show the Share → Add to Home Screen steps
  | 'unavailable'; // this browser can't install it (or already has)

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the browser's mini-bar away; we offer install from the menu instead.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  });
}

function runningInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone, iPod, or an iPad (which reports itself as a Mac with touch). */
function isAppleMobile(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function getInstallState(): InstallState {
  if (typeof window === 'undefined') return 'unavailable';
  if (installedNow || runningInstalled()) return 'installed';
  if (deferredPrompt) return 'available';
  if (isAppleMobile()) return 'ios';
  return 'unavailable';
}

export function onInstallStateChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Show the browser's install prompt. Returns true if the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const prompt = deferredPrompt;
  if (!prompt) return false;
  // A prompt can only be used once.
  deferredPrompt = null;
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  notify();
  return outcome === 'accepted';
}
