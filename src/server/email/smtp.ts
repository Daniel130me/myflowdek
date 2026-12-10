const GMAIL_SMTP_HOST = 'smtp.gmail.com';
const DEFAULT_SMTP_PORT = 587;
const SUPPORTED_SMTP_PORTS = new Set([465, 587]);

export interface SmtpConfiguration {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
}

interface SmtpEnvironment {
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  GMAIL_SMTP_USER?: string;
  GMAIL_SMTP_APP_PASSWORD?: string;
  GMAIL_SMTP_PORT?: string;
}

/** Accept both a plain address and the legacy "Name <address>" format. */
export function normalizeSenderAddress(value: string): string {
  const bracketedAddress = value.match(/<([^<>]+)>/)?.[1];
  return (bracketedAddress ?? value).trim();
}

function smtpPort(value: string | undefined, variableName: string): number {
  if (!value?.trim()) return DEFAULT_SMTP_PORT;

  const port = Number(value);
  if (!Number.isInteger(port) || !SUPPORTED_SMTP_PORTS.has(port)) {
    throw new Error(`${variableName} must be either 465 or 587.`);
  }
  return port;
}

function genericSmtpConfiguration(
  environment: SmtpEnvironment,
): SmtpConfiguration | null {
  const host = environment.SMTP_HOST?.trim();
  const user = environment.SMTP_USER?.trim();
  const password = environment.SMTP_PASSWORD?.trim();
  const hasGenericConfiguration = Boolean(
    host || user || password || environment.SMTP_PORT?.trim(),
  );

  if (!hasGenericConfiguration) return null;
  if (!host || !user || !password) {
    throw new Error(
      'SMTP is partially configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD.',
    );
  }

  const port = smtpPort(environment.SMTP_PORT, 'SMTP_PORT');
  return {
    host,
    port,
    secure: port === 465,
    auth: { user, pass: password },
  };
}

function gmailSmtpConfiguration(
  environment: SmtpEnvironment,
): SmtpConfiguration | null {
  const user = environment.GMAIL_SMTP_USER?.trim();
  const password = environment.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, '');

  if (!user && !password && !environment.GMAIL_SMTP_PORT?.trim()) return null;
  if (!user || !password) {
    throw new Error(
      'Gmail SMTP is partially configured. Set both GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD.',
    );
  }

  const port = smtpPort(environment.GMAIL_SMTP_PORT, 'GMAIL_SMTP_PORT');
  return {
    host: GMAIL_SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user, pass: password },
  };
}

/**
 * Build the transactional-email SMTP configuration.
 *
 * Standard SMTP variables take precedence and work with providers such as
 * Twilio SendGrid. The previous Gmail-specific variables remain supported as
 * a backwards-compatible fallback.
 */
export function smtpConfiguration(
  environment: SmtpEnvironment = process.env as SmtpEnvironment,
): SmtpConfiguration | null {
  return genericSmtpConfiguration(environment)
    ?? gmailSmtpConfiguration(environment);
}
