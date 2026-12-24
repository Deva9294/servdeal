'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/Skeleton';

type AdminUser = {
  _id: string;
  name?: string;
  email?: string;
  phone?: string;
  role: string;
  isBlocked: boolean;
};

type ResetPreview = { total: number; eligible: number; skipped: number; skippedByReason: Record<string, number>; confirmationRequired: string; note: string };
type ResetResult = { anonymized: number; skipped: number; failed: number; skippedByReason: Record<string, number> };

type ApiError = {
  response?: {
    data?: {
      message?: string;
    };
  };
};

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [resetPreview, setResetPreview] = useState<ResetPreview | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const { data: users, isLoading } = useQuery<AdminUser[]>({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const res = await api.get('/admin/users');
      return (res.data.data || []) as AdminUser[];
    },
  });

  const deleteUser = async (id: string, name?: string) => {
    const confirmed = window.confirm(`Permanently delete the account for ${name || 'this user'}? Login access will be revoked and personal login details anonymized. Booking/payment history will be retained. This cannot be undone.`);
    if (!confirmed) return;
    try {
      await api.delete(`/admin/users/${id}`);
      toast.success('User account deleted');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error: unknown) {
      const message = (error as ApiError).response?.data?.message;
      toast.error(message || 'Could not delete user');
    }
  };


  const previewReset = async () => {
    setResetBusy(true);
    try {
      const res = await api.get('/admin/users/test-reset/preview');
      setResetPreview(res.data.data as ResetPreview);
    } catch (error: unknown) {
      const message = (error as ApiError).response?.data?.message;
      toast.error(message || 'Only a superadmin can preview the test-user reset');
      setResetPreview(null);
    } finally {
      setResetBusy(false);
    }
  };

  const executeReset = async () => {
    if (!resetPreview || resetPreview.eligible < 1) return;
    const phrase = window.prompt('This will block and anonymize ' + resetPreview.eligible + ' eligible Customer/Provider accounts. Type exactly: ' + resetPreview.confirmationRequired);
    if (phrase !== resetPreview.confirmationRequired) {
      if (phrase !== null) toast.error('Confirmation phrase did not match');
      return;
    }
    setResetBusy(true);
    try {
      const res = await api.post('/admin/users/test-reset', { confirmation: phrase });
      const result = res.data.data as ResetResult;
      toast.success('Reset complete: ' + result.anonymized + ' anonymized; ' + result.skipped + ' skipped; ' + result.failed + ' failed.');
      setResetPreview(null);
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error: unknown) {
      const message = (error as ApiError).response?.data?.message;
      toast.error(message || 'Test-user reset failed');
    } finally {
      setResetBusy(false);
    }
  };

  const visibleUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users || []).filter((user) =>
      !term || [user.name, user.email, user.phone, user.role].some((value) =>
        String(value || '').toLowerCase().includes(term),
      ),
    );
  }, [users, search]);

  const toggleBlock = async (id: string, current: boolean) => {
    try {
      await api.patch(`/admin/users/${id}`, { isBlocked: !current });
      toast.success(current ? 'User unblocked' : 'User blocked');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch {
      toast.error('Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between">
        <h1 className="text-2xl font-bold text-brand-navy">User Management</h1>
        <Input placeholder="Search name, email, phone or role..." value={search} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)} className="max-w-xs" />
      </div>

      <Card className="space-y-3 border border-amber-200 bg-amber-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-brand-navy">Reset Customer &amp; Provider test accounts</h2>
            <p className="text-sm text-slate-600">Superadmin only. Admin accounts and booking/payment history are retained. Accounts with active bookings, wallet balances or pending payments are skipped.</p>
          </div>
          <button onClick={previewReset} disabled={resetBusy} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {resetBusy ? 'Please wait…' : 'Preview reset'}
          </button>
        </div>
        {resetPreview && (
          <div className="space-y-2 rounded-lg bg-white p-3 text-sm">
            <p>Total: <strong>{resetPreview.total}</strong> · Eligible: <strong>{resetPreview.eligible}</strong> · Skipped: <strong>{resetPreview.skipped}</strong></p>
            <p className="text-slate-600">{resetPreview.note}</p>
            {Object.keys(resetPreview.skippedByReason).length > 0 && (
              <p className="text-slate-600">Skipped reasons: {Object.entries(resetPreview.skippedByReason).map(([reason, count]) => reason.replaceAll('_', ' ') + ': ' + count).join(' · ')}</p>
            )}
            <button onClick={executeReset} disabled={resetBusy || resetPreview.eligible < 1} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
              Confirm and reset eligible accounts
            </button>
          </div>
        )}
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50 text-left"><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th className="pr-3">Actions</th></tr></thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6}><Skeleton className="h-10" /></td></tr>
            ) : (
              visibleUsers.map((user, index) => (
                <tr key={user._id || index} className="border-b">
                  <td className="p-3 font-medium">{user.name || '—'}</td>
                  <td>{user.email || '—'}</td>
                  <td>{user.phone || '—'}</td>
                  <td className="capitalize">{user.role}</td>
                  <td><Badge status={user.isBlocked ? 'cancelled' : 'active'}>{user.isBlocked ? 'Blocked' : 'Active'}</Badge></td>
                  <td>
                    <div className="flex items-center gap-3 pr-3">
                      <button onClick={() => toggleBlock(user._id, user.isBlocked)} className="text-brand-orange text-sm">
                        {user.isBlocked ? 'Unblock' : 'Block'}
                      </button>
                      <button onClick={() => deleteUser(user._id, user.name)} disabled={['admin', 'superadmin'].includes(user.role)} className="text-red-600 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40" title="Delete user account">Delete</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
            {!isLoading && visibleUsers.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No users found.</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
