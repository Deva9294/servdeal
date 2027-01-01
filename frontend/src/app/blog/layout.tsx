import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Home Service Guides and Updates',
  description: 'Practical guidance from ServDeal on home maintenance, repairs, service safety and booking local professionals.',
  robots: { index: true, follow: true },
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}