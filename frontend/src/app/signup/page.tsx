'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AuthCard } from '@/components/auth/AuthCard';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import { setCredentials } from '@/store/authSlice';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useDispatch();
  const selectedRole = searchParams.get('role');
  const role = ['provider', 'worker', 'employer', 'employee'].includes(selectedRole || '')
    ? selectedRole
    : 'customer';

  const resolveRoleDestination = (userRole: string) => {
    if (userRole === 'provider') return '/provider';
    if (userRole === 'worker') return '/worker';
    if (userRole === 'employer') return '/employer';
    if (userRole === 'employee') return '/dashboard';
    return '/dashboard';
  };

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleGoogleCredential = async (credential: string) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/google', { credential, role, phone: form.phone });
      dispatch(setCredentials({ user: data.user, token: data.token }));
      const referralCode = searchParams.get('ref')?.trim();
      if (referralCode) {
        try {
          await api.post('/referrals/claim', { code: referralCode });
          toast.success('Google account connected. Referral code applied!');
        } catch (referralError: unknown) {
          const message = (referralError as { response?: { data?: { message?: string } } })?.response?.data?.message;
          toast.error(message || 'Account connected, but referral code could not be applied.');
        }
      } else {
        toast.success('Google account connected successfully!');
      }
      router.push(resolveRoleDestination(data.user.role));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'Google sign-up failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        ...form,
        role,
      });
      dispatch(setCredentials({ user: data.user, token: data.token }));
      const referralCode = searchParams.get('ref')?.trim();
      if (referralCode) {
        try {
          await api.post('/referrals/claim', { code: referralCode });
          toast.success('Account created. Referral code applied!');
        } catch (referralError: unknown) {
          const message = (referralError as { response?: { data?: { message?: string } } })?.response?.data?.message;
          toast.error(message || 'Account created, but referral code could not be applied.');
        }
      } else {
        toast.success('Account created successfully!');
      }
      router.push(resolveRoleDestination(data.user.role));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title={
        role === 'provider'
          ? 'Register as Provider'
          : role === 'worker'
            ? 'Register as Worker'
            : role === 'employer'
              ? 'Register as Employer'
              : role === 'employee'
                ? 'Register as Employee'
                : 'Create Account'
      }
      subtitle={
        role === 'provider'
          ? 'Start earning with ServDeal after verification'
          : role === 'worker'
            ? 'Find local work opportunities near you'
            : role === 'employer'
              ? 'Hire verified nearby workers quickly'
              : role === 'employee'
                ? 'Access your assigned work and account'
                : 'Book trusted home services in minutes'
      }
      footer={
        <p className="text-slate-600">
          Already have an account?{' '}
          <Link href={`/login${role !== 'customer' ? `?role=${role}` : ''}`} className="font-semibold text-brand-orange hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <div className="mb-5 space-y-3">
        <GoogleSignInButton onCredential={handleGoogleCredential} />
        <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or register with email<span className="h-px flex-1 bg-slate-200" /></div>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Full Name</label>
          <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
          <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@email.com" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Phone</label>
          <Input type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Password</label>
          <Input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters" />
        </div>
        <p className="text-xs text-slate-500">
          By signing up you agree to our{' '}
          <Link href="/terms" className="text-brand-orange hover:underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="text-brand-orange hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function SignupPage() {
  return (
    <PublicLayout>
      <Suspense fallback={<div className="py-20 text-center text-slate-600">Loading...</div>}>
        <SignupForm />
      </Suspense>
    </PublicLayout>
  );
}
