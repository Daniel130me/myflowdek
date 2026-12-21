import type { Metadata } from 'next';
import { SecurityPage } from '@/features/marketing/SecurityPage';
import { pageMetadata } from '@/features/marketing/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Security & data ownership',
  description:
    'Your files stay in your own Google Drive, OneDrive or Dropbox — we store metadata only. Encrypted provider credentials, explicit roles, bcrypt password hashing and a full audit log protect your workspace.',
  path: '/security',
});

export default function Security() {
  return <SecurityPage />;
}
