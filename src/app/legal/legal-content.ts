/**
 * Content for Swifter Manager's public legal pages (/legal/terms, /legal/privacy).
 *
 * Kept as plain typed data (not JSX) so the documents read as documents:
 * the owner can edit copy here without touching layout code, and
 * LegalDocument renders both documents with one shared presentation.
 *
 * Operators: review this copy with counsel before launch and update
 * LEGAL_LAST_UPDATED whenever the wording changes.
 *
 * The contact details come from the support address platform setting (see
 * server/support/support-contact.ts), so the documents are built per request
 * by termsDoc() / privacyDoc() rather than being fixed strings.
 */

/** ISO date shown as "Last updated" on both documents. */
export const LEGAL_LAST_UPDATED = '2026-12-28';

/** How people reach us, as the legal pages state it. */
export interface LegalContact {
  /** The support address, or null when none is published yet. */
  email: string | null;
  /** Absolute address of the contact page, e.g. https://swiftermanager.com/contact. */
  contactPageUrl: string;
}

/** One sentence naming every way to reach us. */
function contactSentence(contact: LegalContact): string {
  return contact.email
    ? `email us at ${contact.email} or use the contact page at ${contact.contactPageUrl}`
    : `use the contact page at ${contact.contactPageUrl}`;
}

export interface LegalSection {
  heading: string;
  /** Each entry is one paragraph. Kept as plain strings for easy editing. */
  paragraphs: string[];
}

export interface LegalDocumentData {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export function termsDoc(contact: LegalContact): LegalDocumentData {
  return {
  title: 'Terms of Service',
  intro:
    'These Terms of Service ("Terms") govern your access to and use of Swifter Manager, a workflow and project management service. By creating an account, accessing, or using Swifter Manager, you agree to be bound by these Terms. If you do not agree, do not use the service.',
  sections: [
    {
      heading: '1. Who these Terms apply to',
      paragraphs: [
        'Swifter Manager is provided by the Swifter Manager team ("we", "us", "our"). "You" means the individual or organisation that creates an account or is invited to use the service on behalf of that organisation. If you use Swifter Manager on behalf of a company or other legal entity, you represent that you have authority to bind that entity to these Terms.',
        'Workspaces in Swifter Manager are owned by the organisation that created them. If you join a workspace as an invited member, the workspace owner and administrators control your access, and your content within that workspace is managed on their behalf.',
      ],
    },
    {
      heading: '2. Your account',
      paragraphs: [
        'You must provide accurate and complete information when creating an account and keep it up to date. You are responsible for safeguarding your credentials and for all activity that occurs under your account. Notify us immediately if you suspect unauthorised use of your account.',
        'You must be at least 16 years old, or the minimum digital-consent age in your jurisdiction, to create a Swifter Manager account.',
      ],
    },
    {
      heading: '3. Acceptable use',
      paragraphs: [
        'You agree not to use Swifter Manager to break the law or infringe the rights of others, and not to: probe, scan or test the vulnerability of the service; circumvent authentication, rate limits or usage limits; upload malware or content you do not have the right to share; harass other members; or resell or provide the service to third parties as a hosted offering without our written permission.',
        'We may suspend or terminate accounts that violate these Terms, that create unacceptable security or legal risk, or that remain unpaid where payment is required for the plan in use.',
      ],
    },
    {
      heading: '4. Your content',
      paragraphs: [
        '"Content" means the projects, tasks, comments, files, and other material you or your workspace members submit to Swifter Manager. You retain all rights you hold in your Content. You grant us a limited, worldwide, non-exclusive licence to host, store, reproduce, and display your Content solely as needed to operate, secure, and support the service for you.',
        'You are responsible for the Content you submit and for having the necessary rights to share it, including the rights of anyone who appears in or is referenced by that Content. We do not claim ownership of your Content and will not sell it.',
      ],
    },
    {
      heading: '5. Fees and paid plans',
      paragraphs: [
        'Swifter Manager is currently free to use. If we introduce paid plans, we will tell you in advance, show the price before you agree to pay, and you will not be charged unless you choose a paid plan.',
      ],
    },
    {
      heading: '6. Talent network payments',
      paragraphs: [
        'Clients and freelancers can agree work through the Talent network. Payments for that work are processed by our third-party payment provider. A client pays for a milestone before work on it starts; the money is held and released to the freelancer when the client approves the milestone. Any platform fee is shown to the client before they pay.',
        'Freelancers are independent and are not employed by Swifter Manager. Swifter Manager is not a party to the agreement between a client and a freelancer, but if either side raises a dispute about held money, we review it and, based on what both sides provide, release the held money to the freelancer, return it to the client, or let the contract continue with the money still held.',
      ],
    },
    {
      heading: '7. Service availability and support',
      paragraphs: [
        'We aim to keep Swifter Manager available and performant, and we maintain backups of workspace data. The service is nonetheless provided "as is" and "as available"; we do not promise that it will be uninterrupted or error-free. We may make functional changes, and may discontinue features that are demonstrably unused, with notice where practical.',
        'Scheduled maintenance and urgent security fixes may temporarily limit availability. Where an incident materially affects the service, we will communicate status through the product or the channels we publish.',
      ],
    },
    {
      heading: '8. Intellectual property',
      paragraphs: [
        'Swifter Manager, including its software, design, branding, and documentation, is protected by intellectual-property laws. Except for the limited rights expressly granted in these Terms, we retain all rights in the service. You may not copy, modify, or create derivative works of Swifter Manager, or reverse-engineer it except where such restriction is prohibited by law.',
      ],
    },
    {
      heading: '9. Disclaimers and limitation of liability',
      paragraphs: [
        'To the maximum extent permitted by law, we disclaim all implied warranties, including merchantability, fitness for a particular purpose, and non-infringement. We are not responsible for the accuracy of Content submitted by users, or for decisions you make based on that Content.',
        'To the maximum extent permitted by law, our aggregate liability arising out of or relating to the service is limited to the amounts you paid us for the service in the twelve months before the event giving rise to the claim. We are not liable for indirect, incidental, special, consequential, or punitive damages, or for lost profits, revenue, or data, even if advised of the possibility of such damages.',
      ],
    },
    {
      heading: '10. Termination',
      paragraphs: [
        'You may stop using Swifter Manager and delete your account at any time. We may suspend or terminate your access with notice where practical if you materially breach these Terms, create legal or security exposure for us or others, or fail to pay fees when due.',
        'On termination, your workspace and Content may be permanently deleted after any retention window we publish in the Privacy Policy. It is your responsibility to export Content you wish to keep before termination.',
      ],
    },
    {
      heading: '11. Changes to these Terms',
      paragraphs: [
        'We may update these Terms as the service evolves. If a change materially reduces your rights, we will notify you through the service or by email before it takes effect. Continuing to use Swifter Manager after the effective date of an update means you accept the updated Terms.',
      ],
    },
    {
      heading: '12. Contact and governing terms',
      paragraphs: [
        `For questions, complaints and legal notices about these Terms, ${contactSentence(contact)}. We will acknowledge and work to resolve any good-faith complaint promptly.`,
        'These Terms are governed by the laws applicable at our principal place of business, without regard to conflict-of-law rules. If any provision of these Terms is found unenforceable, the remaining provisions stay in force.',
      ],
    },
  ],
  };
}

export function privacyDoc(contact: LegalContact): LegalDocumentData {
  return {
  title: 'Privacy Policy',
  intro:
    'This Privacy Policy explains how Swifter Manager collects, uses, shares, and protects personal data when you use the Swifter Manager service, and the choices you have. Swifter Manager is the data controller for account and billing data, and processes workspace Content on behalf of the workspace owner.',
  sections: [
    {
      heading: '1. Data we collect',
      paragraphs: [
        'Account data: when you register we collect your name, email address, and a securely hashed password. If you are invited to a workspace, we process the email address the invitation was sent to, plus any profile details you later add.',
        'Sign in with Google: if you choose to sign in with Google, Google shares your name, email address and Google account identifier with us. We never receive your Google password.',
        'Content and usage data: you and your workspace members submit projects, tasks, comments, files, time logs and similar records, which we store and process to operate the service for you. We also keep security-relevant logs (for example sign-in events and rate-limit counters) and basic device/browser information needed to render the application.',
        'Talent network data: if you create a freelancer profile, the details you add (such as your title, skills, rate, availability and portfolio) are shown to clients on the Talent network. Bank details you add for payouts are stored encrypted and used only to send you payouts. Clients\' card and bank payments are handled by our payment provider; we do not receive or store full card numbers. We keep records of payments, held amounts, payouts, refunds and disputes.',
        'Support and diagnostics: when you contact us or send feedback, we keep your message, name, email address and, for in-app feedback, the page you were on. When something breaks, we keep an error report with the error text (with email addresses removed) and the page path, without the rest of the address. We also count which areas of the app are used each day and on which days each person used the app, to understand what to improve. This is done by Swifter Manager itself; we use no third-party analytics or advertising tools.',
      ],
    },
    {
      heading: '2. How we use data',
      paragraphs: [
        'We use personal data to: provide and secure the service (authentication, sessions, preventing abuse, enforcing rate limits); operate workspace features you interact with; send transactional email such as invitations, email verification, and password resets; handle Talent network payments and payouts; answer support messages; and find and fix errors.',
        'We do not sell personal data, and we do not use your workspace Content to advertise to you or to train third-party AI models.',
      ],
    },
    {
      heading: '3. Legal bases (EEA/UK visitors)',
      paragraphs: [
        'Where the GDPR or UK GDPR applies, we process account and security data to perform our contract with you (providing the service), and to pursue our legitimate interests in securing and protecting the service. Email and similar communications are sent under our contract with you or, for optional communications, your consent, which you may withdraw at any time.',
      ],
    },
    {
      heading: '4. Sharing and processors',
      paragraphs: [
        'We share personal data only with the categories of providers needed to run the service, bound by contract to process it only on our instructions: hosting and database providers; transactional email delivery (currently Resend); our payment provider for Talent network payments and payouts (currently Flutterwave); Google, if you choose to sign in with Google; and file-integration providers you explicitly connect, such as Google Drive.',
        'We may also disclose data where required by law or to protect the rights, property, or safety of Swifter Manager, our users, or the public, subject to applicable legal safeguards. A workspace owner\'s administrators can see Content and member details within their workspace, consistent with how the product works.',
      ],
    },
    {
      heading: '5. Cookies and similar storage',
      paragraphs: [
        'Swifter Manager uses a session cookie to keep you signed in (authentication is cookie-based), and may use local browser storage to remember interface preferences such as your selected view or theme. We do not use third-party advertising or cross-site tracking cookies.',
      ],
    },
    {
      heading: '6. Retention',
      paragraphs: [
        'Account data is retained while your account is active. You can delete your account yourself in Settings. When you do, we remove your personal details straight away and keep only de-identified records your team still needs (for example, a task you completed shows as done by "Deleted user"), and anything we must keep for legal, accounting, or security purposes. Content you delete may persist in encrypted backups for a limited window before being purged.',
      ],
    },
    {
      heading: '7. Your rights',
      paragraphs: [
        'You can download a copy of your data, change your details and delete your account yourself in Settings. Subject to applicable law, you may also request access to, correction of, deletion of, and a portable copy of your personal data, and you may object to or restrict certain processing. Workspace members should first contact their workspace owner for Content-related requests, since the owner controls that workspace; you can always reach us directly using the contact details below.',
        'EEA/UK residents may lodge a complaint with their local data-protection authority. We respond to verified requests within the timeframes required by applicable law.',
      ],
    },
    {
      heading: '8. Security',
      paragraphs: [
        'We protect personal data with measures proportionate to the risk, including TLS in transit, passwords stored only as salted hashes, optional two-step sign-in with an authenticator app, scoped database credentials, rate limiting on authentication endpoints, and least-privilege access controls for our operators. No method of storage or transmission is perfectly secure; if a breach affecting your data occurs, we will notify you and the relevant authorities as required by law.',
      ],
    },
    {
      heading: '9. International transfers',
      paragraphs: [
        'Your data may be processed in countries other than your own. Where personal data is transferred out of the EEA or UK, we rely on appropriate safeguards such as adequacy decisions or standard contractual clauses with the relevant provider.',
      ],
    },
    {
      heading: '10. Changes and contact',
      paragraphs: [
        'We will update this policy as our processing changes and publish the new version here with a revised "last updated" date. Material changes affecting your rights will be communicated through the service or by email.',
        `For privacy requests and questions, ${contactSentence(contact)}. We aim to respond within 30 days.`,
      ],
    },
  ],
  };
}
