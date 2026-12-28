const RESEND_EMAILS_ENDPOINT = 'https://api.resend.com/emails';

export interface ResendEmailPayload {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Where replies go (Resend's `reply_to`), e.g. the person who wrote in. */
  reply_to?: string;
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
}

export type ResendFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

function providerErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.message === 'string') return record.message;
  if (typeof record.error === 'string') return record.error;
  return null;
}

/** Send one transactional message through Resend's HTTPS API. */
export async function sendWithResend(
  message: ResendEmailPayload,
  apiKey: string,
  fetcher: ResendFetch = fetch,
): Promise<void> {
  if (!apiKey.trim()) {
    throw new Error('RESEND_API_KEY is required to send transactional email.');
  }

  const response = await fetcher(RESEND_EMAILS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const providerMessage = providerErrorMessage(payload);
    const detail = providerMessage ? ': ' + providerMessage : '';
    throw new Error('Resend API request failed (' + response.status + ')' + detail);
  }
}
