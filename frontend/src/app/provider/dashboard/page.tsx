import { redirect } from 'next/navigation';

// Keep one canonical provider dashboard. Older links remain compatible.
export default function ProviderDashboardAlias() {
  redirect('/provider');
}
