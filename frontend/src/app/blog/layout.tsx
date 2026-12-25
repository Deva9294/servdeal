import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Home Service Advice',
  description: 'Read practical guidance on home maintenance, repairs, safety and booking local service professionals with ServDeal.',
  robots: { index: false, follow: true },
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
