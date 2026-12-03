import { redirect } from 'next/navigation';

// Keep one canonical provider dashboard. Older links remain compatible.
export default function ProviderDashboardAlias() {
  // Keep old bookmarks working while routing providers to the single canonical dashboard.
  redirect('/provider');
}
