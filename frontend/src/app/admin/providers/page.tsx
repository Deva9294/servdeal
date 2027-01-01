'use client';

import { useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { Search, ShieldCheck, ShieldX, Eye, MapPin, Camera } from 'lucide-react';

interface ProviderProfile {
  _id: string;
  fullName?: string;
  phone?: string;
  user: { name: string; email: string; phone: string; avatar?: string };
  overallStatus: string;
  kycStatus: string;
  bankStatus: string;
  rating: number;
  completedJobs: number;
  skills: Array<{ name: string }>;
  aadhaarDoc?: { url: string; isPrivate?: boolean };
  drivingLicenseDoc?: { url: string; isPrivate?: boolean };
  panDoc?: { url: string; isPrivate?: boolean };
  udyamDoc?: { url: string; isPrivate?: boolean };
  shopLicenseDoc?: { url: string; isPrivate?: boolean };
  shopName?: string;
  bankDetails?: { accountHolderName?: string; accountNumber?: string; ifscCode?: string; upiId?: string };
  adminNotes?: string;
  rejectionReason?: string;
  shopPhoto?: string;
  profilePicture?: string;
  shopLocation?: { lat: number; lng: number };
  shopAddress?: { line1?: string; city?: string; state?: string; pincode?: string };
  shopLocationVerificationStatus?: 'pending' | 'verified' | 'rejected';
  shopLocationVerifiedAt?: string;
  currentLocation?: { type?: string; coordinates?: number[] };
  shopLocationChangeRequest?: { coordinates?: number[]; requestedAt?: string; status?: string; reason?: string };
}

export default function AdminProvidersPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [selected, setSelected] = useState<ProviderProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-providers', filter],
    queryFn: async () => {
      const res = await api.get('/providers/admin/all', {
        params: filter ? { search: filter } : {},
      });
      return res.data;
    },
  });

  const providers: ProviderProfile[] = data?.profiles || [];
  const cityOptions = [...new Set(providers.map((p) => p.shopAddress?.city?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b));
  const visibleProviders = providers.filter((p) => {
    const city = p.shopAddress?.city?.trim() || '';
    const matchesStatus = statusFilter === 'all' || p.overallStatus === statusFilter;
    const matchesCity = cityFilter === 'all' || (cityFilter === '__unknown__' ? !city : city.toLowerCase() === cityFilter.toLowerCase());
    return matchesStatus && matchesCity;
  });

  const { data: locationReviewData } = useQuery({
    queryKey: ['admin-shop-location-reviews'],
    queryFn: async () => (await api.get('/admin/shop-locations/pending')).data,
  });
  const locationReviews: ProviderProfile[] = locationReviewData?.data || [];

  const reviewShopLocation = async (providerId: string, decision: 'approved' | 'rejected', reason?: string) => {
    setActionLoading(providerId);
    try {
      await api.patch(`/admin/providers/${providerId}/shop-location/review`, { decision, reason });
      toast.success(decision === 'approved' ? 'Shop GPS approved' : 'Shop GPS request rejected');
      qc.invalidateQueries({ queryKey: ['admin-shop-location-reviews'] });
      qc.invalidateQueries({ queryKey: ['admin-providers'] });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Shop GPS review failed');
    } finally { setActionLoading(null); }
  };

  const handleAction = async (id: string, status: string, reason?: string) => {
    setActionLoading(id);
    try {
      await api.patch(`/providers/admin/${id}/verify`, {
        status,
        rejectionReason: reason,
      });
      toast.success(status === 'approved' ? 'Provider approved' : 'Provider rejected');
      qc.invalidateQueries({ queryKey: ['admin-providers'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      setSelected(null);
      setRejectReason('');
    } catch {
      toast.error('Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'approved': return <Badge status="active">Approved</Badge>;
      case 'pending_approval': return <Badge status="pending">Pending</Badge>;
      case 'rejected': return <Badge status="cancelled">Rejected</Badge>;
      case 'suspended': return <Badge status="cancelled">Suspended</Badge>;
      default: return <Badge status="pending">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-brand-navy">Provider Verification</h1>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search providers..."
            className="pl-10"
            value={filter}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setFilter(e.target.value)}
          />
        </div>
      </div>

      <Card className="space-y-4 p-4">
        <div>
          <h2 className="text-lg font-bold text-brand-navy">Shop GPS Approval Queue</h2>
          <p className="text-sm text-slate-500">Permanent shop pin is separate from the provider&apos;s moving live GPS. Only approved pins can be used for nearby matching.</p>
        </div>
        {locationReviews.length === 0 ? (
          <p className="text-sm text-slate-500">No pending shop location reviews.</p>
        ) : locationReviews.map((provider) => {
          const requested = provider.shopLocationChangeRequest?.status === 'pending';
          const coords = requested ? provider.shopLocationChangeRequest?.coordinates : provider.currentLocation?.coordinates;
          const lat = coords?.[1];
          const lng = coords?.[0];
          return (
            <div key={provider._id} className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{provider.user?.name || provider.fullName || 'Provider'}</p>
                  <p className="text-xs text-slate-500">{provider.shopName || 'Shop'} · {provider.user?.phone || provider.phone || 'No phone'}</p>
                </div>
                <Badge status="pending">{requested ? 'Location change request' : 'Initial shop pin'}</Badge>
              </div>
              <p className="text-sm">GPS: {Number.isFinite(lat) && Number.isFinite(lng) ? `${lat}, ${lng}` : 'Coordinates missing'}</p>
              {Number.isFinite(lat) && Number.isFinite(lng) && (
                <a className="text-sm text-brand-orange underline" href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">Review pin in Google Maps</a>
              )}
              {provider.shopLocationChangeRequest?.reason && <p className="text-xs text-slate-500">{provider.shopLocationChangeRequest.reason}</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => reviewShopLocation(provider._id, 'approved')} disabled={actionLoading === provider._id || !Number.isFinite(lat) || !Number.isFinite(lng)}>Approve GPS</Button>
                <Button size="sm" variant="destructive" onClick={() => { const reason = window.prompt('Rejection reason (minimum 5 characters)'); if (reason && reason.trim().length >= 5) void reviewShopLocation(provider._id, 'rejected', reason); else if (reason !== null) toast.error('Enter a reason of at least 5 characters'); }} disabled={actionLoading === provider._id}>Reject</Button>
              </div>
            </div>
          );
        })}
      </Card>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}><Skeleton className="h-24" /></div>
          ))}
        </div>
      )}

      {!isLoading && visibleProviders.length === 0 && (
        <p className="text-sm text-slate-500">No providers match these filters.</p>
      )}

      <div className="space-y-3">
        <>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <span>{visibleProviders.length} shown · {providers.length} loaded</span>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter providers by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="all">All statuses</option>
              <option value="pending_approval">Pending approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="suspended">Suspended</option>
            </select>
            <select aria-label="Filter providers by city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="all">All cities</option>
              {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
              <option value="__unknown__">City not set</option>
            </select>
          </div>
        </div>
        {visibleProviders.map((p) => (
          <Card key={p._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-navy text-sm font-bold text-white overflow-hidden">
                {p.profilePicture ? (
                  <img src={p.profilePicture} alt={p.user?.name} className="h-full w-full object-cover" />
                ) : (
                  p.user?.name?.[0] || 'P'
                )}
              </div>
              <div>
                <p className="font-semibold">{p.user?.name}</p>
                <p className="text-sm text-slate-500">{p.user?.email} · {p.user?.phone || 'No phone'}</p>
                <p className="text-xs text-slate-400">
                  {p.skills?.map((s) => s.name).join(', ') || 'No skills'} · ★ {p.rating || 0} · {p.completedJobs || 0} jobs
                </p>
                {p.shopAddress?.city && (
                  <p className="text-xs text-slate-400 flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {p.shopAddress.city}{p.shopAddress.state ? `, ${p.shopAddress.state}` : ''}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {statusBadge(p.overallStatus)}
              {p.overallStatus === 'pending_approval' && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-green-600 border-green-200 hover:bg-green-50"
                    onClick={() => handleAction(p._id, 'approved')}
                    disabled={actionLoading === p._id}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Verify
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => { setSelected(p); setRejectReason(''); }}
                    disabled={actionLoading === p._id}
                  >
                    <ShieldX className="h-4 w-4" />
                    Reject
                  </Button>
                </>
              )}
              {p.overallStatus === 'rejected' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 text-green-600 border-green-200 hover:bg-green-50"
                  onClick={() => handleAction(p._id, 'approved')}
                  disabled={actionLoading === p._id}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Approve
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelected(p)} title="View Details">
                <Eye className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        ))}
        </>
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <Card className="w-full max-w-lg space-y-4 p-6 my-8">
            <h3 className="text-lg font-bold text-brand-navy">
              {selected.overallStatus === 'pending_approval' ? 'Provider Details' : 'Provider Details'}
            </h3>

            <div className="grid grid-cols-2 gap-4">
              {selected.profilePicture && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 flex items-center gap-1"><Camera className="h-3 w-3" /> Profile Picture</p>
                  <a href={selected.profilePicture} target="_blank" rel="noreferrer">
                    <img src={selected.profilePicture} alt="Profile" className="h-24 w-24 rounded-lg object-cover border" />
                  </a>
                </div>
              )}
              {selected.shopPhoto && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 flex items-center gap-1"><Camera className="h-3 w-3" /> Shop Photo</p>
                  <a href={selected.shopPhoto} target="_blank" rel="noreferrer">
                    <img src={selected.shopPhoto} alt="Shop" className="h-24 w-24 rounded-lg object-cover border" />
                  </a>
                </div>
              )}
            </div>

            <div className="space-y-2 text-sm">
              <p><span className="font-medium">Owner:</span> {selected.user?.name}</p>
              <p><span className="font-medium">Shop:</span> {selected.shopName || 'Not provided'}</p>
              <p><span className="font-medium">Email:</span> {selected.user?.email}</p>
              <p><span className="font-medium">Status:</span> {selected.overallStatus}</p>
              <p><span className="font-medium">KYC:</span> {selected.kycStatus}</p>
              <p><span className="font-medium">Bank:</span> {selected.bankStatus}</p>
              {selected.bankDetails && (
                <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                  <p className="font-medium">Payout details</p>
                  <p className="text-xs text-slate-600">Account holder: {selected.bankDetails.accountHolderName || '—'}</p>
                  <p className="text-xs text-slate-600">Account: {selected.bankDetails.accountNumber ? `••••${selected.bankDetails.accountNumber.slice(-4)}` : '—'}</p>
                  <p className="text-xs text-slate-600">IFSC: {selected.bankDetails.ifscCode || '—'}</p>
                  <p className="text-xs text-slate-600">UPI: {selected.bankDetails.upiId || '—'}</p>
                </div>
              )}
              <p><span className="font-medium">Skills:</span> {selected.skills?.map((s) => s.name).join(', ') || 'None'}</p>

              {(selected.shopLocation?.lat || selected.shopAddress?.city) && (
                <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 space-y-1">
                  <p className="font-medium flex items-center gap-1"><MapPin className="h-4 w-4" /> Shop Location</p>
                  {selected.shopLocation?.lat && (
                    <>
                      <p className="text-xs text-slate-500">Lat: {selected.shopLocation.lat}, Lng: {selected.shopLocation.lng}</p>
                      <a className="text-xs text-brand-orange underline" href={`https://www.google.com/maps?q=${selected.shopLocation.lat},${selected.shopLocation.lng}`} target="_blank" rel="noreferrer">Open shop pin in Maps</a>
                    </>
                  )}
                  {selected.shopAddress?.line1 && <p className="text-xs text-slate-500">{selected.shopAddress.line1}</p>}
                  <p className="text-xs text-slate-500">
                    {selected.shopAddress?.city}{selected.shopAddress?.state ? `, ${selected.shopAddress.state}` : ''} {selected.shopAddress?.pincode || ''}
                  </p>
                </div>
              )}

              {selected.rejectionReason && (
                <p className="text-red-600"><span className="font-medium">Rejection Reason:</span> {selected.rejectionReason}</p>
              )}
              {selected.adminNotes && (
                <p><span className="font-medium">Admin Notes:</span> {selected.adminNotes}</p>
              )}
              {(selected.aadhaarDoc?.url || selected.panDoc?.url || selected.udyamDoc?.url || selected.shopLicenseDoc?.url) && (
                <div className="space-y-2 pt-2">
                  <p className="font-medium">Documents:</p>
                  {selected.aadhaarDoc?.url && (
                    <a href={selected.aadhaarDoc.url} target="_blank" rel="noreferrer" className="block text-brand-orange underline">View Aadhaar {selected.aadhaarDoc.isPrivate ? '(secure link)' : '(legacy public)'}</a>
                  )}
                  {selected.panDoc?.url && (
                    <a href={selected.panDoc.url} target="_blank" rel="noreferrer" className="block text-brand-orange underline">View PAN {selected.panDoc.isPrivate ? '(secure link)' : '(legacy public)'}</a>
                  )}
                  {selected.drivingLicenseDoc?.url && (
                    <a href={selected.drivingLicenseDoc.url} target="_blank" rel="noreferrer" className="block text-brand-orange underline">View Driving Licence {selected.drivingLicenseDoc.isPrivate ? '(secure link)' : '(legacy public)'}</a>
                  )}
                  {selected.udyamDoc?.url && (
                    <a href={selected.udyamDoc.url} target="_blank" rel="noreferrer" className="block text-brand-orange underline">View Udyam Registration {selected.udyamDoc.isPrivate ? '(secure link)' : '(legacy public)'}</a>
                  )}
                  {selected.shopLicenseDoc?.url && (
                    <a href={selected.shopLicenseDoc.url} target="_blank" rel="noreferrer" className="block text-brand-orange underline">View Shop Licence / Gumasta {selected.shopLicenseDoc.isPrivate ? '(secure link)' : '(legacy public)'}</a>
                  )}
                </div>
              )}
            </div>

            {selected.overallStatus === 'pending_approval' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Rejection Reason (optional)</label>
                <textarea
                  className="w-full rounded-xl border p-3 text-sm"
                  rows={2}
                  value={rejectReason}
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setRejectReason(e.target.value)}
                  placeholder="Enter reason for rejection..."
                />
              </div>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setSelected(null); setRejectReason(''); }}>
                Close
              </Button>
              {selected.overallStatus === 'pending_approval' && (
                <Button
                  variant="destructive"
                  onClick={() => handleAction(selected._id, 'rejected', rejectReason || undefined)}
                  disabled={actionLoading === selected._id}
                >
                  Reject Provider
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
