import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { sendWithResend, type ResendEmailPayload, type ResendFetch } from './resend';

const message: ResendEmailPayload = {
  from: 'Swifter Manager <onboarding@resend.dev>',
  to: 'recipient@example.com',
  subject: 'Test message',
  text: 'Plain text body',
  html: '<p>HTML body</p>',
};

describe('sendWithResend', () => {
  test('posts the email to Resend with bearer authentication', async () => {
    let requestUrl = '';
    let requestInit: RequestInit | undefined;

    const fetcher: ResendFetch = async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({ id: 'email_test_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await sendWithResend(message, 're_test_key', fetcher);

    assert.equal(requestUrl, 'https://api.resend.com/emails');
    assert.equal(requestInit?.method, 'POST');
    assert.equal(new Headers(requestInit?.headers).get('authorization'), 'Bearer re_test_key');
    assert.deepEqual(JSON.parse(String(requestInit?.body)), message);
  });

  test('surfaces provider rejection details without exposing request credentials', async () => {
    const fetcher: ResendFetch = async () => new Response(
      JSON.stringify({ message: 'Invalid API key' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    );

    await assert.rejects(
      () => sendWithResend(message, 're_invalid_key', fetcher),
      /Resend API request failed \(401\): Invalid API key/,
    );
  });

  test('rejects an empty API key before making a request', async () => {
    let called = false;
    const fetcher: ResendFetch = async () => {
      called = true;
      return new Response(null, { status: 200 });
    };

    await assert.rejects(
      () => sendWithResend(message, '  ', fetcher),
      /RESEND_API_KEY is required/,
    );
    assert.equal(called, false);
  });
});
