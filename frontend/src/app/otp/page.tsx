'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AuthCard } from '@/components/auth/AuthCard';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import { setCredentials } from '@/store/authSlice';

export default function OtpPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const requestedRole = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('role') || 'customer' : 'customer';

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/otp/send', { email });
      toast.success(data.message || 'OTP sent to your email');
      if (data.otp) toast(`Dev OTP: ${data.otp}`, { duration: 15000 });
      setEmail(data.email || email.trim().toLowerCase());
      setStep('otp');
      setCountdown(60);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { message?: string } } };
      toast.error(axiosErr?.response?.data?.message || 'Failed to send email OTP. Please check your email address.');
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    if (countdown > 0 || loading) return;
    setLoading(true);
    try {
      const { data } = await api.post('/auth/resend-email-otp', { email });
      toast.success(data.message || 'A new OTP has been sent to your email');
      if (data.otp) toast(`Dev OTP: ${data.otp}`, { duration: 15000 });
      setCountdown(60);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not resend email OTP');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/otp/verify', { email, otp, role: requestedRole });
      if (requestedRole === 'admin' ? !['admin', 'superadmin'].includes(data.user?.role || '') : data.user?.role !== requestedRole) {
        toast.error(`This email belongs to a ${data.user?.role || 'different'} account. Please return and select the correct role.`);
        return;
      }
      dispatch(setCredentials({ user: data.user, token: data.token }));
      const isProd = window.location.protocol === 'https:';
      const sameSite = isProd ? 'None' : 'Lax';
      const secure = isProd ? 'Secure' : '';
      document.cookie = `token=${data.token}; path=/; max-age=${7 * 24 * 60 * 60}; SameSite=${sameSite}; ${secure}`.replace(/; $/, '');
      toast.success('Logged in successfully!');
      const userRole = data.user.role;
      const dest = userRole === 'admin' || userRole === 'superadmin'
        ? '/admin'
        : userRole === 'provider'
          ? '/provider/dashboard'
          : userRole === 'worker'
            ? '/worker'
            : userRole === 'employer'
              ? '/employer'
              : userRole === 'employee'
                ? '/employee'
                : '/dashboard';
      router.push(dest);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <AuthCard
        title="Login with Email OTP"
        subtitle="Get a secure one-time password on your registered email address"
        footer={<Link href="/login" className="text-brand-orange hover:underline">Use email & password instead</Link>}
      >
        {step === 'email' ? (
          <form onSubmit={sendOtp} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Registered Email Address</label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Sending...' : 'Send Email OTP'}
            </Button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="space-y-4">
            <p className="text-sm text-slate-600">
              OTP sent to <strong>{email}</strong>{' '}
              <button type="button" className="text-brand-orange hover:underline" onClick={() => { setStep('email'); setOtp(''); }}>
                Change
              </button>
            </p>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Enter 6-digit OTP</label>
              <Input required maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" />
            </div>
            <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
              {loading ? 'Verifying...' : 'Verify & Login'}
            </Button>
            <div className="text-center">
              <button type="button" onClick={resendOtp} disabled={countdown > 0 || loading}
                className="text-sm text-brand-orange hover:underline disabled:text-slate-400">
                {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}
      </AuthCard>
    </PublicLayout>
  );
}
