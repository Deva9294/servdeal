'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/Skeleton';

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const res = await api.get('/admin/users');
      return res.data.data;
    },
  });

  const deleteUser = async (id: string, name: string) => {
    const confirmed = window.confirm(`Permanently delete the account for ${name || 'this user'}? Login access will be revoked and personal login details anonymized. Booking/payment history will be retained. This cannot be undone.`);
    if (!confirmed) return;
    try {
      await api.delete(`/admin/users/${id}`);
      toast.success('User account deleted');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not delete user');
    }
  };

  const visibleUsers = useMemo(() => (users || []).filter((u: any) => {
    const term = search.trim().toLowerCase();
    return !term || [u.name, u.email, u.phone, u.role].some((v) => String(v || '').toLowerCase().includes(term));
  }), [users, search]);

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
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50 text-left"><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th className="pr-3">Actions</th></tr></thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6}><Skeleton className="h-10" /></td></tr>
            ) : (
              visibleUsers.map((u: { _id: string; name: string; email: string; phone: string; role: string; isBlocked: boolean }, i: number) => (
                <tr key={u._id || i} className="border-b">
                  <td className="p-3 font-medium">{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.phone}</td>
                  <td className="capitalize">{u.role}</td>
                  <td><Badge status={u.isBlocked ? 'cancelled' : 'active'}>{u.isBlocked ? 'Blocked' : 'Active'}</Badge></td>
                  <td>
                    <div className="flex items-center gap-3 pr-3"><button onClick={() => toggleBlock(u._id, u.isBlocked)} className="text-brand-orange text-sm">
                      {u.isBlocked ? 'Unblock' : 'Block'}
                    </button><button onClick={() => deleteUser(u._id, u.name)} disabled={['admin', 'superadmin'].includes(u.role)} className="text-red-600 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40" title="Delete user account">Delete</button></div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
