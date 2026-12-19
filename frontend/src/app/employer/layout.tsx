'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

export default function EmployerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isLoggedIn, isInitializing } = useAuth();

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) {
      router.replace('/login?redirect=/employer');
    } else if (!isInitializing && isLoggedIn && user?.role !== 'employer') {
      router.replace(['admin', 'superadmin'].includes(user?.role || '') ? '/admin' : user?.role === 'worker' ? '/worker' : '/dashboard');
    }
  }, [isInitializing, isLoggedIn, router, user?.role]);

  if (isInitializing || !isLoggedIn || user?.role !== 'employer') return null;
  return <>{children}</>;
}
