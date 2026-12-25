import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description: 'Find answers about ServDeal service availability, provider verification, bookings, payments, cancellations and customer support.',
};

export default function FaqsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
