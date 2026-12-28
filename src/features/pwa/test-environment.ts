/**
 * Test-only: a browser-like global environment for the offline outbox
 * (window, navigator.serviceWorker, IndexedDB via fake-indexeddb).
 */
import 'fake-indexeddb/auto';

const globals = globalThis as unknown as Record<string, unknown>;
globals.window ??= globalThis;
Object.defineProperty(globalThis.navigator, 'serviceWorker', {
  configurable: true,
  value: { getRegistration: async () => undefined },
});
Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, get: () => true });
