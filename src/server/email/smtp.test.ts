import assert from 'node:assert';
import { describe, test } from 'node:test';
import { normalizeSenderAddress, smtpConfiguration } from './smtp';

describe('normalizeSenderAddress', () => {
  test('accepts plain and legacy display-name sender values', () => {
    assert.equal(normalizeSenderAddress('sender@example.com'), 'sender@example.com');
    assert.equal(
      normalizeSenderAddress('FlowDeck <sender@example.com>'),
      'sender@example.com',
    );
  });
});

describe('smtpConfiguration', () => {
  test('returns null when SMTP is not configured', () => {
    assert.equal(smtpConfiguration({}), null);
  });

  test('configures SendGrid-compatible SMTP with STARTTLS', () => {
    const configuration = smtpConfiguration({
      SMTP_HOST: ' smtp.sendgrid.net ',
      SMTP_USER: ' apikey ',
      SMTP_PASSWORD: 'SG.example',
      SMTP_PORT: '587',
    });

    assert.deepEqual(configuration, {
      host: 'smtp.sendgrid.net',
      port: 587,
      secure: false,
      auth: {
        user: 'apikey',
        pass: 'SG.example',
      },
    });
  });

  test('supports generic SMTP implicit TLS on port 465', () => {
    const configuration = smtpConfiguration({
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'sender@example.com',
      SMTP_PASSWORD: 'secret',
      SMTP_PORT: '465',
    });

    assert.equal(configuration?.port, 465);
    assert.equal(configuration?.secure, true);
  });

  test('standard SMTP variables take precedence over legacy Gmail variables', () => {
    const configuration = smtpConfiguration({
      SMTP_HOST: 'smtp.sendgrid.net',
      SMTP_USER: 'apikey',
      SMTP_PASSWORD: 'SG.example',
      GMAIL_SMTP_USER: 'sender@example.com',
      GMAIL_SMTP_APP_PASSWORD: 'abcdefghijklmnop',
    });

    assert.equal(configuration?.host, 'smtp.sendgrid.net');
    assert.equal(configuration?.auth.user, 'apikey');
  });

  test('supports the legacy Gmail fallback', () => {
    const configuration = smtpConfiguration({
      GMAIL_SMTP_USER: ' sender@example.com ',
      GMAIL_SMTP_APP_PASSWORD: 'abcd efgh ijkl mnop',
    });

    assert.deepEqual(configuration, {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: {
        user: 'sender@example.com',
        pass: 'abcdefghijklmnop',
      },
    });
  });

  test('rejects unsupported SMTP ports', () => {
    assert.throws(
      () => smtpConfiguration({
        SMTP_HOST: 'smtp.sendgrid.net',
        SMTP_USER: 'apikey',
        SMTP_PASSWORD: 'SG.example',
        SMTP_PORT: '25',
      }),
      /must be either 465 or 587/,
    );
  });

  test('rejects a partial generic SMTP configuration', () => {
    assert.throws(
      () => smtpConfiguration({ SMTP_HOST: 'smtp.sendgrid.net' }),
      /partially configured/,
    );
    assert.throws(
      () => smtpConfiguration({ SMTP_USER: 'apikey', SMTP_PASSWORD: 'SG.example' }),
      /partially configured/,
    );
  });

  test('rejects a partial Gmail SMTP fallback', () => {
    assert.throws(
      () => smtpConfiguration({ GMAIL_SMTP_USER: 'sender@example.com' }),
      /partially configured/,
    );
    assert.throws(
      () => smtpConfiguration({ GMAIL_SMTP_APP_PASSWORD: 'abcdefghijklmnop' }),
      /partially configured/,
    );
  });
});
