/**
 * Values shared by the installable app's pages and its service worker.
 *
 * public/sw.js is a plain script (browsers load it directly), so it can't
 * import this file. It repeats the values it needs, and sw-contract.test.ts
 * checks the two stay identical.
 */

/** Served from /public at the site root, so it controls every page. */
export const SERVICE_WORKER_URL = '/sw.js';

/** Shown by the worker when a page can't load without a connection. */
export const OFFLINE_PATH = '/offline';

/** Brand colour for the browser bar and splash screen (matches the logo tile). */
export const APP_THEME_COLOR = '#FE8029';
export const APP_BACKGROUND_COLOR = '#FFFFFF';

/**
 * The offline outbox: task changes made without a connection, kept on this
 * device until the worker can send them.
 */
export const OUTBOX_DB_NAME = 'swifter-manager-outbox';
export const OUTBOX_DB_VERSION = 1;
export const OUTBOX_STORE = 'requests';
/** Background Sync tag the worker listens for. */
export const OUTBOX_SYNC_TAG = 'swifter-outbox';

/** Messages between pages and the worker. */
export const SW_MESSAGES = {
  /** Page → worker: activate the waiting new version now. */
  skipWaiting: 'SKIP_WAITING',
  /** Page → worker: send queued changes (browsers without Background Sync). */
  replayOutbox: 'REPLAY_OUTBOX',
  /** Worker → pages: queued changes were sent, or some could not be saved. */
  outboxReplayed: 'OUTBOX_REPLAYED',
} as const;
