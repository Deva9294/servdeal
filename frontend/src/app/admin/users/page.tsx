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
  city?: string;
  addresses?: Array<{ city?: string }>;
};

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
  const [cityFilter, setCityFilter] = useState('all');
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

  const getUserCity = (user: AdminUser) =>
    String(user.city || user.addresses?.find((address) => address.city)?.city || '').trim();

  const cityOptions = useMemo(() => {
    const values = (users || []).map(getUserCity).filter(Boolean);
    return [...new Set(values)].sort((a, b) => a.localeCompare(b));
  }, [users]);

  const visibleUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users || []).filter((user) => {
      const city = getUserCity(user);
      const matchesCity = cityFilter === 'all'
        || (cityFilter === '__unknown__' ? !city : city.toLowerCase() === cityFilter.toLowerCase());
      const matchesSearch = !term || [user.name, user.email, user.phone, user.role, city].some((value) =>
        String(value || '').toLowerCase().includes(term),
      );
      return matchesCity && matchesSearch;
    });
  }, [users, search, cityFilter]);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">User Management</h1>
          <p className="mt-1 text-xs text-slate-500">{visibleUsers.length} users shown · {users?.length || 0} loaded</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filter users by city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="min-w-40 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All Cities</option>
            {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
            <option value="__unknown__">City not set</option>
          </select>
          <Input placeholder="Search name, email, phone, role or city..." value={search} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)} className="max-w-xs" />
        </div>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50 text-left"><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>City</th><th>Role</th><th>Status</th><th className="pr-3">Actions</th></tr></thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7}><Skeleton className="h-10" /></td></tr>
            ) : (
              visibleUsers.map((user, index) => (
                <tr key={user._id || index} className="border-b">
                  <td className="p-3 font-medium">{user.name || '—'}</td>
                  <td>{user.email || '—'}</td>
                  <td>{user.phone || '—'}</td>
                  <td>{getUserCity(user) || '—'}</td>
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
              <tr><td colSpan={7} className="p-6 text-center text-slate-500">No users found.</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
