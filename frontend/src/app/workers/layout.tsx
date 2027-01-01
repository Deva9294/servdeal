import type { Metadata } from 'next';
import { PublicLayout } from '@/components/layout/PublicLayout';

export const metadata: Metadata = {
  title: 'Hire Verified Workers Near You | ServDeal',
  description: 'Find available, verified workers for daily work, one-time tasks and regular help. Send work requests directly through ServDeal.',
  alternates: { canonical: '/workers/find' },
};

export default function WorkersLayout({ children }: { children: React.ReactNode }) {
  return <PublicLayout>{children}</PublicLayout>;
}
