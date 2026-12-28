/**
 * Send a crash seen in the browser to the server (POST /api/errors), where it
 * is grouped and the team is alerted. Best effort: it never throws, sends
 * each distinct message once per page load (so a render loop can't flood
 * the endpoint), and uses keepalive so it survives the person leaving.
 */

const ERRORS_ENDPOINT = '/api/errors';
const reported = new Set<string>();

export function reportClientError(error: unknown): void {
  try {
    if (typeof window === 'undefined') return;
    const asError = error instanceof Error ? error : new Error(String(error));
    const message = asError.message || 'Unknown error';
    if (reported.has(message)) return;
    reported.add(message);

    void fetch(ERRORS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      // The server keeps only the path; the query string can hold tokens.
      body: JSON.stringify({ message, stack: asError.stack, path: window.location.pathname }),
    }).catch(() => undefined);
  } catch {
    // Reporting must never cause a second error.
  }
}
