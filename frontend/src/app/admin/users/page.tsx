/* eslint-disable @typescript-eslint/no-explicit-any */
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
  const [profile, setProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const openProfile = async (id: string) => { setShowProfile(true); setProfileLoading(true); try { const res = await api.get('/admin/users/' + id + '/profile'); setProfile(res.data.data); } catch { toast.error('Could not load user profile'); setShowProfile(false); } finally { setProfileLoading(false); } };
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
                      <button onClick={() => openProfile(user._id)} className="text-blue-600 text-sm font-medium">Profile</button>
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

      {showProfile && <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/60 p-3" onClick={() => setShowProfile(false)}>
        <div className="mx-auto my-4 max-w-4xl space-y-4 rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-between"><h2 className="text-xl font-bold">Complete User Profile</h2><button onClick={() => setShowProfile(false)}>Close</button></div>
          {profileLoading ? <Skeleton className="h-32" /> : profile && <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="sm:col-span-2 flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              {(profile.user.avatar || profile.provider?.profilePicture || profile.providerProfile?.profilePicture) && <img className="h-20 w-20 rounded-full object-cover" src={profile.user.avatar || profile.provider?.profilePicture || profile.providerProfile?.profilePicture} alt="Profile" />}
              <div><h3 className="text-lg font-bold">{profile.user.name || profile.provider?.fullName}</h3><p>{profile.user.email} · {profile.user.phone}</p><p>{profile.user.role} · {profile.user.city || profile.provider?.city || profile.providerProfile?.address?.city || 'City not set'}</p></div>
            </div>
            <section className="rounded-xl border p-3"><h3 className="font-bold">Personal & Address</h3><p>State: {profile.user.state || profile.providerProfile?.address?.state || '—'}</p><p>DOB: {profile.providerProfile?.dateOfBirth ? new Date(profile.providerProfile.dateOfBirth).toLocaleDateString() : '—'}</p><p>Gender: {profile.providerProfile?.gender || '—'}</p><p>{(profile.user.addresses || []).map((a:any) => [a.line1,a.line2,a.city,a.state,a.pincode].filter(Boolean).join(', ')).join(' | ') || 'No saved address'}</p></section>
            <section className="rounded-xl border p-3"><h3 className="font-bold">Provider / Business</h3><p>Shop: {profile.provider?.shopName || profile.providerProfile?.shopName || '—'}</p><p>Verification: {profile.provider?.verificationStatus || profile.providerProfile?.overallStatus || '—'}</p><p>Skills: {[...(profile.provider?.skills || []), ...(profile.providerProfile?.skills || []).map((x:any)=>x.name)].join(', ') || '—'}</p><p>Experience: {profile.provider?.experienceYears ?? '—'} years</p><p>Bio: {profile.provider?.bio || profile.providerProfile?.bio || '—'}</p>{(profile.provider?.shopPhoto || profile.providerProfile?.shopPhoto) && <a className="text-blue-600 underline" href={profile.provider?.shopPhoto || profile.providerProfile?.shopPhoto} target="_blank" rel="noreferrer">View shop photo</a>}</section>
            <section className="rounded-xl border p-3"><h3 className="font-bold">Bank & Payout</h3><p>Account holder: {profile.providerProfile?.bankDetails?.accountHolderName || profile.provider?.bankDetails?.accountName || '—'}</p><p>Account number: {profile.providerProfile?.bankDetails?.accountNumber || profile.provider?.bankDetails?.accountNumber || '—'}</p><p>IFSC: {profile.providerProfile?.bankDetails?.ifscCode || profile.provider?.bankDetails?.ifsc || '—'}</p><p>Bank: {profile.providerProfile?.bankDetails?.bankName || '—'}</p><p>UPI: {profile.providerProfile?.bankDetails?.upiId || profile.provider?.bankDetails?.upiId || '—'}</p></section>
            <section className="rounded-xl border p-3"><h3 className="font-bold">Aadhaar / PAN</h3><p>Aadhaar: {profile.providerProfile?.aadhaarNumber || 'Not provided'}</p><p>PAN: {profile.providerProfile?.panNumber || 'Not provided'}</p><p>KYC status: {profile.providerProfile?.kycStatus || '—'}</p></section>
            <section className="sm:col-span-2 rounded-xl border p-3"><h3 className="font-bold">Uploaded Documents & Certificates</h3><div className="grid gap-2 sm:grid-cols-2">{[...(profile.provider?.kycDocuments || []), ...[profile.providerProfile?.aadhaarDoc,profile.providerProfile?.panDoc,profile.providerProfile?.drivingLicenseDoc].filter(Boolean), ...(profile.providerProfile?.skills || []).flatMap((x:any)=>x.certificates || [])].map((d:any,i:number)=><div key={i} className="rounded bg-slate-50 p-2"><p className="capitalize">{String(d.type || 'Document').replaceAll('_',' ')}</p>{d.url ? <a className="text-blue-600 underline" href={d.url} target="_blank" rel="noreferrer">View uploaded file</a> : 'File unavailable'}<p className="text-xs text-slate-500">{d.status || (d.verified ? 'Verified' : 'Uploaded')}</p></div>)}</div></section>
            <section className="rounded-xl border p-3"><h3 className="font-bold">Account & Activity</h3><p>Joined: {profile.user.createdAt ? new Date(profile.user.createdAt).toLocaleString() : '—'}</p><p>Wallet: ₹{Number(profile.user.walletBalance || 0).toFixed(2)}</p><p>Rating: {profile.provider?.rating ?? profile.providerProfile?.rating ?? '—'}</p><p>Completed jobs: {profile.provider?.completedJobs ?? profile.providerProfile?.completedJobs ?? '—'}</p></section>
          </div>}
        </div>
      </div>}
    </div>
  );
}
