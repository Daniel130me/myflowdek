# Google Integrations Setup

Swifter Manager currently uses Google Drive for user-owned file storage and Resend for
transactional email. OneDrive and Dropbox are deferred. Email callers use the
provider-neutral sendEmail service.

## Google Drive OAuth

1. Create or select a project in Google Cloud Console.
2. Enable the Google Drive API, Google Docs API, and Google Sheets API. All three are required for the Project Documents template library.
3. Configure the OAuth consent screen and add the test users who will connect
   their Drive accounts during development.
4. Create an OAuth 2.0 Client ID with application type Web application.
5. Add this local authorized redirect URI exactly:

   http://localhost:3004/api/storage/oauth/google-drive/callback

6. Put the client ID and secret in the local .env file:

   GOOGLE_DRIVE_CLIENT_ID=
   GOOGLE_DRIVE_CLIENT_SECRET=

7. Confirm APP_BASE_URL and NEXTAUTH_URL are both http://localhost:3004.
8. Sign in to Swifter Manager, open Settings, and select Connect beside Google Drive.

Swifter Manager requests the narrow drive.file scope. The same grant is used by the Docs and Sheets APIs to create native documents in the user's account. It can manage files created through
Swifter Manager without receiving broad access to every file in the user's Drive. OAuth
access and refresh tokens are encrypted in PostgreSQL with
STORAGE_TOKEN_ENCRYPTION_KEY.

Official references:

- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developers.google.com/workspace/drive/api/guides/manage-uploads

## Resend transactional email

Swifter Manager sends verification, password-reset, and workspace-invitation emails
through the Resend Email API. It does not need SMTP credentials or a Twilio
SendGrid account.

1. Add your sending domain in the Resend dashboard.
2. Publish the DNS records Resend provides at your DNS host. Wait until Resend
   reports the domain as verified before using it for production mail.
3. Create an API key with `sending_access` permission, restricted to the
   verified sending domain where possible.
4. Store the key as `RESEND_API_KEY` in the deployment secret manager or local
   `.env` file. Never commit the key or expose it to browser code.
5. Set `EMAIL_FROM` to a sender on that verified domain, for example:

   `EMAIL_FROM="Swifter Manager <noreply@your-verified-domain.com>"`

6. Set `APP_BASE_URL` and `NEXTAUTH_URL` to the exact public application origin.
7. Restart the application and test registration verification, password reset,
   and workspace invitations.

For local smoke tests only, `Swifter Manager <onboarding@resend.dev>` may be used.
Resend restricts the test sender to the account's own verified recipient
address; it is not suitable for production or sending to all users.

Official reference:

- https://resend.com/nodejs

## Required secrets

Never commit these values:

- GOOGLE_DRIVE_CLIENT_SECRET
- STORAGE_TOKEN_ENCRYPTION_KEY
- RESEND_API_KEY
- NEXTAUTH_SECRET

Production must use the exact HTTPS production origin for both APP_BASE_URL and
NEXTAUTH_URL, and the matching HTTPS Google OAuth callback URI.
