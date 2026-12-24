'use client';

import { useMemo, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { Search, ShieldCheck, ShieldX, Eye, MapPin, Camera } from 'lucide-react';

interface KycDocument { _id?: string; type: string; url: string; status: string; uploadedAt?: string }
interface ProviderProfile {
  _id: string;
  fullName?: string;
  phone?: string;
  user?: { _id?: string; name?: string; email?: string; phone?: string; avatar?: string };
  verificationStatus: 'pending_verification' | 'verified' | 'rejected' | 'suspended';
  rating?: number;
  completedJobs?: number;
  skills?: string[];
  kycDocuments?: KycDocument[];
  shopName?: string;
  bankDetails?: { accountName?: string; accountNumber?: string; ifsc?: string; upiId?: string };
  rejectionReason?: string;
  shopPhoto?: string;
  profilePicture?: string;
  shopAddress?: { line1?: string; city?: string; state?: string; pincode?: string };
  shopLocationVerificationStatus?: 'pending' | 'verified' | 'rejected';
  shopLocationVerifiedAt?: string;
  currentLocation?: { type?: string; coordinates?: number[] };
  shopLocationChangeRequest?: { coordinates?: number[]; requestedAt?: string; status?: string; reason?: string };
  isOnline?: boolean;
}

export default function AdminProvidersPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<ProviderProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-providers', filter],
    queryFn: async () => (await api.get('/admin/providers')).data.data as ProviderProfile[],
  });
  const providers = useMemo(() => (data || []).filter((provider) => {
    const haystack = [provider.fullName, provider.shopName, provider.user?.name, provider.user?.email, provider.user?.phone, provider.shopAddress?.city, ...(provider.skills || [])].join(' ').toLowerCase();
    return haystack.includes(filter.trim().toLowerCase());
  }), [data, filter]);

  const { data: locationReviewData, isLoading: locationsLoading } = useQuery({
    queryKey: ['admin-shop-location-reviews'],
    queryFn: async () => (await api.get('/admin/shop-locations/pending')).data,
  });
  const locationReviews: ProviderProfile[] = locationReviewData?.data || [];

  const reviewShopLocation = async (providerId: string, decision: 'approved' | 'rejected', reason?: string) => {
    setActionLoading(providerId);
    try {
      await api.patch(`/admin/providers/${providerId}/shop-location/review`, { decision, reason });
      toast.success(decision === 'approved' ? 'Shop GPS approved' : 'Shop GPS request rejected');
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin-shop-location-reviews'] }), qc.invalidateQueries({ queryKey: ['admin-providers'] })]);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Shop GPS review failed');
    } finally { setActionLoading(null); }
  };

  const handleAction = async (provider: ProviderProfile, status: 'verified' | 'rejected', reason?: string) => {
    if (status === 'rejected' && (!reason || reason.trim().length < 5)) {
      toast.error('Rejection reason must contain at least 5 characters.');
      return;
    }
    setActionLoading(provider._id);
    try {
      await api.patch(`/admin/providers/${provider._id}/verify`, { status, reason });
      toast.success(status === 'verified' ? 'Provider verified' : 'Provider rejected');
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin-providers'] }), qc.invalidateQueries({ queryKey: ['admin-dashboard'] })]);
      setSelected(null);
      setRejectReason('');
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Provider verification action failed');
    } finally { setActionLoading(null); }
  };

  const statusBadge = (status: string) => {
    if (status === 'verified') return <Badge status="active">Verified</Badge>;
    if (status === 'rejected' || status === 'suspended') return <Badge status="cancelled">{status}</Badge>;
    return <Badge status="pending">{status.replaceAll('_', ' ')}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl font-bold text-brand-navy">Provider Verification</h1><p className="mt-1 text-sm text-slate-500">Review provider identity, KYC documents, shop details and permanent GPS pins.</p></div>
        <div className="relative w-full max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input placeholder="Search name, shop, phone, city..." className="pl-10" value={filter} onChange={(e: ChangeEvent<HTMLInputElement>) => setFilter(e.target.value)} /></div>
      </div>

      <Card className="space-y-4 p-4">
        <div><h2 className="text-lg font-bold text-brand-navy">Shop GPS Approval Queue</h2><p className="text-sm text-slate-500">The permanent shop pin is used for nearby matching. Moving GPS is separate and is shared only during an active on-the-way journey.</p></div>
        {locationsLoading ? <Skeleton className="h-24" /> : locationReviews.length === 0 ? <p className="text-sm text-slate-500">No pending shop location reviews.</p> : locationReviews.map((provider) => {
          const requested = provider.shopLocationChangeRequest?.status === 'pending';
          const coords = requested ? provider.shopLocationChangeRequest?.coordinates : provider.currentLocation?.coordinates;
          const lat = coords?.[1], lng = coords?.[0];
          const valid = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && !(Number(lat) === 0 && Number(lng) === 0);
          return <div key={provider._id} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{provider.user?.name || provider.fullName || 'Provider'}</p><p className="text-xs text-slate-500">{provider.shopName || 'Shop'} · {provider.user?.phone || provider.phone || 'No phone'}</p></div><Badge status="pending">{requested ? 'Location change request' : 'Initial shop pin'}</Badge></div>
            <p className="text-sm">GPS: {valid ? `${lat}, ${lng}` : 'Coordinates missing'}</p>
            {valid && <a className="text-sm text-brand-orange underline" href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">Review pin in Google Maps</a>}
            {provider.shopLocationChangeRequest?.reason && <p className="text-xs text-slate-500">{provider.shopLocationChangeRequest.reason}</p>}
            <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => reviewShopLocation(provider._id, 'approved')} disabled={actionLoading === provider._id || !valid}>Approve GPS</Button><Button size="sm" variant="destructive" onClick={() => { const reason = window.prompt('Rejection reason (minimum 5 characters)'); if (reason && reason.trim().length >= 5) void reviewShopLocation(provider._id, 'rejected', reason); else if (reason !== null) toast.error('Enter a reason of at least 5 characters'); }} disabled={actionLoading === provider._id}>Reject</Button></div>
          </div>;
        })}
      </Card>

      {isLoading ? <div className="space-y-3">{[1,2,3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : providers.length === 0 ? <p className="text-sm text-slate-500">No providers match this search.</p> : (
        <div className="space-y-3">{providers.map((provider) => <Card key={provider._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-4"><div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-brand-navy text-sm font-bold text-white">{provider.profilePicture ? <img src={provider.profilePicture} alt={provider.fullName || 'Provider'} className="h-full w-full object-cover" /> : (provider.user?.name || provider.fullName || 'P').charAt(0).toUpperCase()}</div><div><p className="font-semibold">{provider.user?.name || provider.fullName || 'Provider'}</p><p className="text-sm text-slate-500">{provider.shopName || 'Shop not named'} · {provider.user?.email || 'No email'} · {provider.user?.phone || provider.phone || 'No phone'}</p><p className="text-xs text-slate-400">{(provider.skills || []).join(', ') || 'No skills listed'} · ★ {provider.rating || 0} · {provider.completedJobs || 0} jobs</p><p className="flex items-center gap-1 text-xs text-slate-400"><MapPin className="h-3 w-3" />{provider.shopAddress?.city || 'City not set'}{provider.shopAddress?.state ? `, ${provider.shopAddress.state}` : ''} · Shop GPS: {provider.shopLocationVerificationStatus || 'pending'}</p></div></div>
          <div className="flex items-center gap-2">{statusBadge(provider.verificationStatus)}{provider.verificationStatus !== 'verified' && provider.verificationStatus !== 'suspended' && <><Button size="sm" variant="outline" onClick={() => handleAction(provider, 'verified')} disabled={actionLoading === provider._id}><ShieldCheck className="mr-1 h-4 w-4" /> Verify</Button><Button size="sm" variant="outline" onClick={() => { setSelected(provider); setRejectReason(''); }} disabled={actionLoading === provider._id}><ShieldX className="mr-1 h-4 w-4" /> Reject</Button></>}<Button size="sm" variant="ghost" onClick={() => setSelected(provider)} title="View details"><Eye className="h-4 w-4" /></Button></div>
        </Card>)}</div>
      )}

      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"><Card className="my-8 w-full max-w-xl space-y-4 p-6">
        <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-bold text-brand-navy">Provider & KYC Details</h3>{statusBadge(selected.verificationStatus)}</div>
        <div className="grid grid-cols-2 gap-3">{selected.profilePicture && <div><p className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500"><Camera className="h-3 w-3" /> Profile photo</p><a href={selected.profilePicture} target="_blank" rel="noreferrer"><img src={selected.profilePicture} alt="Provider profile" className="h-24 w-24 rounded-lg border object-cover" /></a></div>}{selected.shopPhoto && <div><p className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500"><Camera className="h-3 w-3" /> Shop photo</p><a href={selected.shopPhoto} target="_blank" rel="noreferrer"><img src={selected.shopPhoto} alt="Provider shop" className="h-24 w-24 rounded-lg border object-cover" /></a></div>}</div>
        <div className="space-y-2 text-sm"><p><strong>Owner:</strong> {selected.user?.name || selected.fullName}</p><p><strong>Shop:</strong> {selected.shopName || 'Not provided'}</p><p><strong>Contact:</strong> {selected.user?.phone || selected.phone || '—'} · {selected.user?.email || '—'}</p><p><strong>Skills:</strong> {(selected.skills || []).join(', ') || 'None'}</p><p><strong>Experience:</strong> {selected.completedJobs || 0} completed jobs</p><p><strong>Shop address:</strong> {selected.shopAddress?.line1 || ''} {selected.shopAddress?.city || ''} {selected.shopAddress?.state || ''} {selected.shopAddress?.pincode || ''}</p><p><strong>Shop pin:</strong> {selected.shopLocationVerificationStatus || 'pending'}</p><p><strong>Bank:</strong> Account ending {selected.bankDetails?.accountNumber ? selected.bankDetails.accountNumber.slice(-4) : '—'} · IFSC {selected.bankDetails?.ifsc || '—'} · UPI {selected.bankDetails?.upiId || '—'}</p>{selected.rejectionReason && <p className="text-red-600"><strong>Rejection reason:</strong> {selected.rejectionReason}</p>}
          <div className="space-y-2 pt-2"><p className="font-semibold">KYC Documents</p>{(selected.kycDocuments || []).length === 0 ? <p className="text-xs text-slate-500">No KYC documents uploaded.</p> : selected.kycDocuments?.map((doc, index) => <div key={doc._id || `${doc.type}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"><span className="text-xs capitalize">{doc.type.replaceAll('_',' ')} · {doc.status}</span><a href={doc.url} target="_blank" rel="noreferrer" className="text-xs text-brand-orange underline">Open document</a></div>)}</div>
        </div>
        {selected.verificationStatus !== 'verified' && selected.verificationStatus !== 'suspended' && <div className="space-y-2"><label className="text-sm font-medium">Rejection reason (required)</label><textarea className="w-full rounded-xl border p-3 text-sm" rows={2} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Explain what needs correction..." /></div>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setSelected(null); setRejectReason(''); }}>Close</Button>{selected.verificationStatus !== 'verified' && selected.verificationStatus !== 'suspended' && <><Button variant="destructive" onClick={() => handleAction(selected, 'rejected', rejectReason)} disabled={actionLoading === selected._id || rejectReason.trim().length < 5}>Reject Provider</Button><Button onClick={() => handleAction(selected, 'verified')} disabled={actionLoading === selected._id}>Approve Provider</Button></>}</div>
      </Card></div>}
    </div>
  );
}
