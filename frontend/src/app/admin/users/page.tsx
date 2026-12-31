'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/Skeleton';

type AdminUser = { _id: string; name: string; email: string; phone: string; role: string; city?: string; isBlocked: boolean };
type UsersResponse = { users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } };

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => { const query = new URLSearchParams(window.location.search).get('search'); if (query) setSearch(query); }, []);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-users', search, role, page],
    queryFn: async () => {
      const res = await api.get('/admin/users', { params: { search, role: role === 'all' ? undefined : role, page, limit: 25 } });
      return { users: res.data.data as AdminUser[], pagination: res.data.pagination as UsersResponse['pagination'] };
    },
  });
  const users = data?.users || [];
  const pagination = data?.pagination;

  const toggleBlock = async (id: string, current: boolean) => {
    try {
      await api.patch(`/admin/users/${id}`, { isBlocked: !current });
      toast.success(current ? 'User unblocked' : 'User blocked');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-brand-navy">User Management</h1><p className="mt-1 text-sm text-slate-500">Search and manage all customer, provider, worker and employer accounts.</p></div>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search name, email, phone, city..." className="w-64" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="all">All roles</option>{['customer','provider','worker','employer','employee','admin','superadmin'].map((value) => <option key={value} value={value}>{value}</option>)}</select>
        </div>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="border-b bg-slate-50 text-left"><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Role</th><th>City</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {isLoading ? <tr><td colSpan={7}><Skeleton className="h-10" /></td></tr> : users.map((u) => (
              <tr key={u._id} className="border-b">
                <td className="p-3 font-medium">{u.name}</td><td>{u.email}</td><td>{u.phone}</td><td className="capitalize">{u.role}</td><td>{u.city || '—'}</td>
                <td><Badge status={u.isBlocked ? 'cancelled' : 'active'}>{u.isBlocked ? 'Blocked' : 'Active'}</Badge></td>
                <td><button onClick={() => toggleBlock(u._id, u.isBlocked)} className="text-brand-orange text-sm">{u.isBlocked ? 'Unblock' : 'Block'}</button></td>
              </tr>
            ))}
            {!isLoading && users.length === 0 && <tr><td colSpan={7} className="p-5 text-center text-slate-500">No users match these filters.</td></tr>}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-slate-500">Showing {users.length} of {pagination?.total || 0} accounts</p>
        <div className="flex items-center gap-2"><button disabled={page <= 1 || isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {pagination?.page || page} of {Math.max(1, pagination?.pages || 1)}</span><button disabled={page >= (pagination?.pages || 1) || isLoading} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div>
      </div>
    </div>
  );
}
