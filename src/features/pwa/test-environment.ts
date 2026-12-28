/**
 * Test-only: a browser-like global environment for the offline outbox
 * (window, navigator.serviceWorker, navigator.onLine, IndexedDB via
 * fake-indexeddb). Older Node versions have no global `navigator`, so it is
 * created when missing.
 */
import 'fake-indexeddb/auto';

const globals = globalThis as unknown as Record<string, unknown>;
globals.window ??= globalThis;
if (typeof globals.navigator !== 'object' || globals.navigator === null) {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {} });
}
Object.defineProperty(globalThis.navigator, 'serviceWorker', {
  configurable: true,
  value: { getRegistration: async () => undefined },
});
Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, get: () => true });
