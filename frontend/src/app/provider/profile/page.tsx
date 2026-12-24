'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Star, CheckCircle, FileText, ShieldCheck, ShieldX, Clock, Send, Upload, Camera, X, MapPin, LocateFixed } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface ServiceOption { _id: string; name: string; slug: string; }
interface ProviderServicePrice { service: string | { _id: string }; serviceFee: number; labourCharge: number; }

interface ProviderProfile {
  overallStatus: string;
  isAvailable: boolean;
  rating: number;
  reviewCount: number;
  bio?: string;
  shopPhoto?: string;
  panDoc?: { url: string; isPrivate?: boolean };
  aadhaarDoc?: { url: string; isPrivate?: boolean };
  drivingLicenseDoc?: { url: string; isPrivate?: boolean };
  udyamDoc?: { url: string; isPrivate?: boolean };
  shopLicenseDoc?: { url: string; isPrivate?: boolean };
  skills: Array<{ _id: string; name: string; certificates?: Array<{ url: string; isPrivate?: boolean }> }>;
  serviceSlugs?: string[];
  currentLocation?: { coordinates?: number[] };
  verificationStatus?: string;
  shopLocationVerificationStatus?: 'pending' | 'verified' | 'rejected';
  shopLocationVerifiedAt?: string;
  shopLocationChangeRequest?: { coordinates?: number[]; status?: string; reason?: string };
}

export default function ProviderProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bio, setBio] = useState('');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [selectedServiceSlug, setSelectedServiceSlug] = useState('');
  const [selectedServiceSlugs, setSelectedServiceSlugs] = useState<string[]>([]);
  const [allServices, setAllServices] = useState<ServiceOption[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [avatar, setAvatar] = useState<string>(user?.avatar || '');
  const [shopPhotos, setShopPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [shopLat, setShopLat] = useState('');
  const [shopLng, setShopLng] = useState('');
  const [savingShopLocation, setSavingShopLocation] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [providerOnline, setProviderOnline] = useState(false);
  const [shopGpsVerified, setShopGpsVerified] = useState(false);
  const [providerKycVerified, setProviderKycVerified] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [travelRatePerKm, setTravelRatePerKm] = useState('0');
  const [servicePrices, setServicePrices] = useState<Record<string, { serviceFee: string; labourCharge: string }>>({});
  const [serviceSearch, setServiceSearch] = useState('');

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/providers/profile/me');
      let mergedProfile: ProviderProfile = data.profile;
      try {
        const providerRes = await api.get('/providers/me');
        const provider = providerRes.data.data;
        // Provider is the canonical source for shop GPS approval. The legacy
        // ProviderProfile endpoint can lag behind and otherwise show
        // "not submitted" even after Admin has approved the permanent pin.
        mergedProfile = {
          ...data.profile,
          currentLocation: provider.currentLocation || data.profile.currentLocation,
          shopLocationVerificationStatus: provider.shopLocationVerificationStatus || data.profile.shopLocationVerificationStatus,
          shopLocationVerifiedAt: provider.shopLocationVerifiedAt || data.profile.shopLocationVerifiedAt,
          shopLocationChangeRequest: provider.shopLocationChangeRequest || data.profile.shopLocationChangeRequest,
        };
        setProfile(mergedProfile);
        setProviderOnline(Boolean(provider.isOnline));
        setProviderKycVerified(provider.verificationStatus === 'verified');
        setShopGpsVerified(provider.shopLocationVerificationStatus === 'verified');
        setTravelRatePerKm(String(provider.travelRatePerKm ?? 0));
        const prices: Record<string, { serviceFee: string; labourCharge: string }> = {};
        (provider.servicePricing || []).forEach((item: ProviderServicePrice) => {
          const id = typeof item.service === 'object' ? item.service._id : item.service;
          prices[String(id)] = { serviceFee: String(item.serviceFee ?? 0), labourCharge: String(item.labourCharge ?? 0) };
        });
        setServicePrices(prices);
      } catch { /* Provider record may be created after profile approval; keep safe defaults. */ }
      setBio(mergedProfile.bio || '');
      setSelectedServiceSlugs(
        Array.isArray(mergedProfile.serviceSlugs) && mergedProfile.serviceSlugs.length
          ? mergedProfile.serviceSlugs
          : (mergedProfile.skills || []).map((skill: { name: string }) => skill.name.toLowerCase().replace(/\s+/g, '-'))
      );
      setShopPhotos(mergedProfile.shopPhoto ? [mergedProfile.shopPhoto] : []);
      const requestedPin = mergedProfile.shopLocationChangeRequest?.status === 'pending'
        ? mergedProfile.shopLocationChangeRequest.coordinates
        : mergedProfile.currentLocation?.coordinates;
      if (Array.isArray(requestedPin) && requestedPin.length === 2) {
        setShopLng(String(requestedPin[0]));
        setShopLat(String(requestedPin[1]));
      }
    } catch {
      toast.error('Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
    api.get('/services/by-category')
      .then(({ data }) => setAllServices((data.data || []).flatMap((category: { services?: ServiceOption[] }) => category.services || [])))
      .catch(() => toast.error('Service catalogue could not be loaded'))
      .finally(() => setServicesLoading(false));
  }, [fetchProfile]);


  const captureShopGps = () => {
    if (!navigator.geolocation) {
      toast.error('GPS is not supported by this device/browser');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setShopLat(position.coords.latitude.toFixed(6));
        setShopLng(position.coords.longitude.toFixed(6));
        setGpsLoading(false);
        toast.success('Current GPS captured. Confirm the pin is at your permanent shop.');
      },
      (error) => {
        setGpsLoading(false);
        toast.error(error.code === error.PERMISSION_DENIED
          ? 'Allow location permission in your browser settings and try again.'
          : 'Could not get GPS. Move outdoors or enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  const saveShopGps = async () => {
    const lat = Number(shopLat);
    const lng = Number(shopLng);
    if (!shopLat.trim() || !shopLng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)
      || lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
      toast.error('Enter a valid shop latitude and longitude.');
      return;
    }
    setSavingShopLocation(true);
    try {
      await api.patch('/providers/shop-location', { lat, lng });
      toast.success('Shop GPS submitted. Admin approval is pending; online mode stays disabled.');
      await fetchProfile();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not submit shop GPS');
    } finally {
      setSavingShopLocation(false);
    }
  };

  const handleDocUpload = async (docType: string, file: File, skillSlug?: string) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File too large. Max 5MB.');
      return;
    }
    setUploadingDoc(docType);
    const fd = new FormData();
    fd.append('document', file);
    fd.append('docType', docType);
    if (skillSlug) fd.append('skillSlug', skillSlug);
    try {
      await api.post('/providers/document', fd);
      toast.success(`${docType.toUpperCase()} uploaded successfully`);
      fetchProfile();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Upload failed');
    } finally {
      setUploadingDoc(null);
      const ref = fileRefs.current[docType];
      if (ref) ref.value = '';
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      if (selectedServiceSlugs.length === 0) {
        toast.error('Select at least one service you provide');
        return;
      }
      const selected = allServices.filter((service) => selectedServiceSlugs.includes(service.slug));
      const missingPrice = selected.find((service) => !Number.isFinite(Number(servicePrices[service._id]?.serviceFee)) || Number(servicePrices[service._id]?.serviceFee) <= 0);
      if (missingPrice) { toast.error(`Enter a service price above ₹0 for ${missingPrice.name}.`); return; }
      await api.post('/providers/profile', { bio, serviceSlugs: selectedServiceSlugs });
      const servicePricing = selected.map((service) => ({
        serviceId: service._id,
        serviceFee: Number(servicePrices[service._id]?.serviceFee || 0),
        labourCharge: Number(servicePrices[service._id]?.labourCharge || 0),
      }));
      await api.patch('/providers/me', { services: selectedServiceSlugs, servicePricing, travelRatePerKm: Number(travelRatePerKm || 0) });
      toast.success('Profile, services and pricing saved');
      await fetchProfile();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleProviderAvailability = async () => {
    setAvailabilityLoading(true);
    try {
      const { data } = await api.patch('/providers/online');
      setProviderOnline(Boolean(data.data?.isOnline));
      toast.success(data.data?.isOnline ? 'You are now Online and visible to nearby customers.' : 'You are now Offline.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not update online status. Check Admin verification and shop GPS approval.');
    } finally { setAvailabilityLoading(false); }
  };

  const handleAvatarUpload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image too large. Max 2MB.');
      return;
    }
    setUploadingPhoto(true);
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await api.post('/users/avatar', fd);
      setAvatar(res.data.avatar);
      toast.success('Profile photo updated');
    } catch {
      toast.error('Upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleShopPhotoUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image too large. Max 5MB.');
      return;
    }
    setUploadingPhoto(true);
    const fd = new FormData();
    fd.append('image', file);
    fd.append('type', 'shopPhoto');
    try {
      const res = await api.post('/providers/image', fd);
      setShopPhotos([res.data.url]);
      toast.success('Shop photo added');
    } catch {
      toast.error('Upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const removeShopPhoto = (url: string) => {
    setShopPhotos((prev) => prev.filter((p) => p !== url));
  };

  const submitForVerification = async () => {
    setSubmitting(true);
    try {
      await api.post('/providers/profile', { bio, requestVerification: true });
      toast.success('Verification request submitted!');
      await fetchProfile();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="py-20 text-center text-slate-600">Loading profile...</div>;
  }

  const hasAadhaar = Boolean(profile?.aadhaarDoc?.url);
  const hasPan = Boolean(profile?.panDoc?.url);
  const hasDrivingLicense = Boolean(profile?.drivingLicenseDoc?.url);
  const hasUdyam = Boolean(profile?.udyamDoc?.url);
  const hasShopLicense = Boolean(profile?.shopLicenseDoc?.url);
  const hasCert = profile?.skills?.some((s) => s.certificates && s.certificates.length > 0);

  const docCards = [
    { key: 'aadhaar', label: 'Aadhaar', has: hasAadhaar, isPrivate: profile?.aadhaarDoc?.isPrivate },
    { key: 'pan', label: 'PAN', has: hasPan, isPrivate: profile?.panDoc?.isPrivate },
    { key: 'driving_license', label: 'Driving Licence', has: hasDrivingLicense, isPrivate: profile?.drivingLicenseDoc?.isPrivate },
    { key: 'udyam', label: 'Udyam Registration', has: hasUdyam, isPrivate: profile?.udyamDoc?.isPrivate },
    { key: 'shop_license', label: 'Shop Licence / Gumasta', has: hasShopLicense, isPrivate: profile?.shopLicenseDoc?.isPrivate },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <h1 className="text-2xl font-bold text-brand-navy">My Profile</h1>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-semibold">Customer visibility</p><p className="text-sm text-slate-500">Turn Online on after Admin approves Provider KYC and permanent shop GPS.</p><p className={'mt-1 text-sm font-semibold ' + (providerOnline ? 'text-green-600' : 'text-slate-500')}>{providerOnline ? '● Online — visible to nearby customers' : !providerKycVerified ? 'KYC approval pending' : !shopGpsVerified ? 'Shop GPS approval pending' : '○ Offline — ready to go Online'}</p></div>
        <Button onClick={toggleProviderAvailability} disabled={availabilityLoading || !providerKycVerified || !shopGpsVerified} className={providerOnline ? 'bg-slate-600' : ''}>{availabilityLoading ? 'Updating…' : providerOnline ? 'Go Offline' : 'Go Online'}</Button>
      </Card>

      <Card className="flex items-center gap-6 p-6">
        <div className="relative">
          {avatar ? (
            <img src={avatar} alt="Profile" className="h-24 w-24 rounded-full object-cover border-2 border-brand-orange" />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-navy text-3xl text-white">
              {user?.name?.[0] || 'P'}
            </div>
          )}
          <label className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-brand-orange text-white shadow hover:bg-brand-orange/90">
            <Camera className="h-4 w-4" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleAvatarUpload(e.target.files[0])}
            />
          </label>
          <div className="absolute -right-2 -top-2">
            {profile?.overallStatus === 'approved' && <ShieldCheck className="h-5 w-5 text-green-500" />}
            {profile?.overallStatus === 'pending_approval' && <Clock className="h-5 w-5 text-amber-500" />}
            {profile?.overallStatus === 'rejected' && <ShieldX className="h-5 w-5 text-red-500" />}
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold">{user?.name || 'Provider'}</h2>
          <p className="text-slate-500">{profile?.skills?.[0]?.name || 'Service Provider'}</p>
          <p className="flex items-center gap-1 text-sm">
            <Star className="h-4 w-4 fill-brand-orange text-brand-orange" /> {profile?.rating || 0} ({profile?.reviewCount || 0} reviews)
          </p>
          {uploadingPhoto && <p className="mt-1 text-xs text-brand-orange">Uploading...</p>}
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="font-semibold flex items-center gap-2"><Camera className="h-4 w-4 text-brand-orange" /> Shop Photos</h3>
        <p className="text-sm text-slate-500 mt-1">Upload photos of your shop/workspace to build customer trust.</p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {shopPhotos.map((url) => (
            <div key={url} className="relative group rounded-xl overflow-hidden aspect-square">
              <img src={url} alt="Shop" className="h-full w-full object-cover" />
              <button
                onClick={() => removeShopPhoto(url)}
                className="absolute top-2 right-2 rounded-full bg-red-500 text-white p-1 opacity-0 group-hover:opacity-100 transition"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 aspect-square cursor-pointer hover:bg-slate-50 transition">
            <Upload className="h-8 w-8 text-slate-400" />
            <span className="mt-2 text-xs text-slate-500">Add Photo</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleShopPhotoUpload(e.target.files[0])}
            />
          </label>
        </div>
      </Card>


      <Card className="space-y-4 p-6">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><MapPin className="h-5 w-5 text-brand-orange" /> Permanent Shop Location</h3>
          <p className="mt-1 text-sm text-slate-500">Set the exact GPS pin of your shop/workplace. This is your fixed business location, not your moving live location. Admin approval is required before customers can discover you.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (profile?.shopLocationVerificationStatus === 'verified' ? 'bg-green-100 text-green-700' : profile?.shopLocationVerificationStatus === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700')}>
            Shop GPS: {profile?.shopLocationVerificationStatus || 'not submitted'}
          </span>
          {profile?.shopLocationChangeRequest?.status === 'pending' && <span className="text-xs text-amber-700">Location request awaiting admin review</span>}
        </div>
        {profile?.shopLocationChangeRequest?.reason && profile?.shopLocationChangeRequest?.status === 'rejected' && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Admin feedback: {profile.shopLocationChangeRequest.reason}</p>
        )}
        <Button type="button" variant="outline" className="gap-2" onClick={captureShopGps} disabled={gpsLoading}>
          <LocateFixed className="h-4 w-4" /> {gpsLoading ? 'Getting GPS…' : 'Use my current GPS'}
        </Button>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Latitude
            <input type="number" step="any" min="-90" max="90" value={shopLat} onChange={(e) => setShopLat(e.target.value)} placeholder="Latitude" className="mt-1 w-full rounded-lg border p-3" />
          </label>
          <label className="text-sm font-medium">Longitude
            <input type="number" step="any" min="-180" max="180" value={shopLng} onChange={(e) => setShopLng(e.target.value)} placeholder="Longitude" className="mt-1 w-full rounded-lg border p-3" />
          </label>
        </div>
        {shopLat && shopLng && Number.isFinite(Number(shopLat)) && Number.isFinite(Number(shopLng)) && (
          <a className="text-sm text-brand-orange underline" href={'https://www.google.com/maps?q=' + shopLat + ',' + shopLng} target="_blank" rel="noreferrer">Check selected pin in Google Maps</a>
        )}
        <Button onClick={saveShopGps} disabled={savingShopLocation || gpsLoading}>
          {savingShopLocation ? 'Submitting…' : 'Submit Shop GPS for Admin Approval'}
        </Button>
        <p className="text-xs text-slate-500">Tip: Stand at your shop entrance before using GPS. If the pin is inaccurate, adjust coordinates or capture again. Do not use a customer address or temporary travel location.</p>
      </Card>

      <Card className="space-y-4 p-6">
        <h3 className="font-semibold">About</h3>
        <textarea
          className="w-full rounded-xl border p-3 text-sm"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Describe your experience and skills..."
        />
        <Button onClick={saveProfile} disabled={saving}>
          {saving ? 'Saving...' : 'Save Profile'}
        </Button>
      </Card>

      <Card className="p-6">
        <h3 className="font-semibold">Verification Documents</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {docCards.map((d) => (
            <div key={d.key} className="rounded-xl border border-dashed p-4 text-center text-sm">
              <p className="font-medium flex items-center justify-center gap-1">
                {d.has ? <CheckCircle className="h-4 w-4 text-green-500" /> : <FileText className="h-4 w-4 text-slate-400" />}
                {d.label}
              </p>
              {d.has && <p className={`mt-1 text-xs ${d.isPrivate === false ? 'text-amber-700' : 'text-green-600'}`}>{d.isPrivate === false ? 'Legacy file — re-upload to secure' : 'Uploaded securely'}</p>}
              <input
                ref={(el) => { fileRefs.current[d.key] = el; }}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleDocUpload(d.key, file);
                }}
              />
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={uploadingDoc === d.key}
                onClick={() => fileRefs.current[d.key]?.click()}
              >
                {uploadingDoc === d.key ? 'Uploading...' : d.has ? 'Re-upload' : 'Upload'}
              </Button>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-xl border p-4">
          <h4 className="font-semibold">Services I Provide</h4>
          <p className="mt-1 text-xs text-slate-500">Customers will find you only for the exact services selected here. Select every service you actively offer.</p>
          <input value={serviceSearch} onChange={(e) => setServiceSearch(e.target.value)} placeholder="Search all active services…" className="mt-3 w-full rounded-lg border p-2 text-sm" />
          {servicesLoading ? <p className="mt-3 text-sm text-slate-500">Loading active services…</p> : (
            <div className="mt-3 grid max-h-96 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {allServices.filter((service) => service.name.toLowerCase().includes(serviceSearch.toLowerCase())).map((service) => (
                <label key={service.slug} className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedServiceSlugs.includes(service.slug)}
                    onChange={(event) => setSelectedServiceSlugs((current) =>
                      event.target.checked
                        ? [...new Set([...current, service.slug])]
                        : current.filter((slug) => slug !== service.slug)
                    )}
                  />
                  <span>{service.name}</span>
                </label>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">Showing {allServices.filter((service) => service.name.toLowerCase().includes(serviceSearch.toLowerCase())).length} of {allServices.length} active services · {selectedServiceSlugs.length} selected</p>
          <div className="mt-4 space-y-3 rounded-lg bg-slate-50 p-3">
            <h5 className="font-semibold text-sm">Set your price for each selected service</h5>
            {allServices.filter((service) => selectedServiceSlugs.includes(service.slug)).map((service) => (
              <div key={service._id} className="grid grid-cols-1 gap-2 rounded-lg border bg-white p-3 sm:grid-cols-[1fr_1fr_1fr] sm:items-center">
                <span className="text-sm font-medium">{service.name}</span>
                <label className="text-xs text-slate-500">Service price (₹)<input type="number" min="0" max="100000" value={servicePrices[service._id]?.serviceFee ?? ''} onChange={(e) => setServicePrices((current) => ({ ...current, [service._id]: { serviceFee: e.target.value, labourCharge: current[service._id]?.labourCharge ?? '0' } }))} placeholder="e.g. 299" className="mt-1 w-full rounded border p-2 text-sm text-slate-900" /></label>
                <label className="text-xs text-slate-500">Labour charge (₹)<input type="number" min="0" max="100000" value={servicePrices[service._id]?.labourCharge ?? '0'} onChange={(e) => setServicePrices((current) => ({ ...current, [service._id]: { serviceFee: current[service._id]?.serviceFee ?? '0', labourCharge: e.target.value } }))} className="mt-1 w-full rounded border p-2 text-sm text-slate-900" /></label>
              </div>
            ))}
            <label className="block text-sm font-medium">Travel charge per km (₹)<input type="number" min="0" max="1000" value={travelRatePerKm} onChange={(e) => setTravelRatePerKm(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
            <p className="text-xs text-slate-500">Customer estimate = service price + labour charge + (distance × travel charge/km).</p>
          </div>
          <Button className="mt-3" size="sm" onClick={saveProfile} disabled={saving || servicesLoading || selectedServiceSlugs.length === 0}>
            {saving ? 'Saving…' : 'Save Services'}
          </Button>
        </div>
        {(allServices.length > 0 || servicesLoading) ? (
          <div className="mt-5 rounded-xl border p-4">
            <h4 className="font-medium">Skill Certificates</h4>
            <p className="mt-1 text-xs text-slate-500">Choose the skill before uploading its certificate. Files are stored privately.</p>
            <select
              className="mt-3 w-full rounded-lg border p-2 text-sm"
              value={selectedServiceSlug}
              onChange={(e) => setSelectedServiceSlug(e.target.value)}
            >
              <option value="">{servicesLoading ? 'Loading services…' : `Select a service (${allServices.length} available)`}</option>
              {allServices.map((service) => <option key={service._id} value={service.slug}>{service.name}</option>)}
            </select>
            <input
              ref={(el) => { fileRefs.current.certificate = el; }}
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && selectedServiceSlug) handleDocUpload('certificate', file, selectedServiceSlug);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={!selectedServiceSlug || servicesLoading || uploadingDoc === 'certificate'}
              onClick={() => fileRefs.current.certificate?.click()}
            >
              {uploadingDoc === 'certificate' ? 'Uploading...' : 'Upload Skill Certificate'}
            </Button>
            {hasCert && <p className="mt-2 text-xs text-green-600">Existing skill certificates are saved in your service records.</p>}
          </div>
        ) : null}
      </Card>

      <Card className="p-6">
        <h3 className="font-semibold">Verification Status</h3>
        <div className="mt-4 flex items-center gap-3">
          {profile?.overallStatus === 'approved' && (
            <>
              <ShieldCheck className="h-6 w-6 text-green-500" />
              <div>
                <p className="font-medium text-green-600">Verified</p>
                <p className="text-xs text-slate-500">Your profile is approved and visible to customers.</p>
              </div>
            </>
          )}
          {profile?.overallStatus === 'pending_approval' && (
            <>
              <Clock className="h-6 w-6 text-amber-500" />
              <div>
                <p className="font-medium text-amber-600">Pending Review</p>
                <p className="text-xs text-slate-500">Your profile is under admin review. Please wait.</p>
              </div>
            </>
          )}
          {profile?.overallStatus === 'rejected' && (
            <>
              <ShieldX className="h-6 w-6 text-red-500" />
              <div>
                <p className="font-medium text-red-600">Rejected</p>
                <p className="text-xs text-slate-500">Your verification was rejected. Update documents and resubmit.</p>
              </div>
            </>
          )}
          {(!profile?.overallStatus || profile?.overallStatus === 'incomplete') && (
            <>
              <FileText className="h-6 w-6 text-slate-400" />
              <div>
                <p className="font-medium text-slate-600">Incomplete</p>
                <p className="text-xs text-slate-500">Upload required documents and submit for verification.</p>
              </div>
            </>
          )}
        </div>
        {profile?.overallStatus !== 'approved' && profile?.overallStatus !== 'pending_approval' && (
          <Button
            className="mt-4 gap-1"
            disabled={submitting || !hasAadhaar || !hasPan}
            onClick={submitForVerification}
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Submitting...' : 'Submit for Verification'}
          </Button>
        )}
        {profile?.overallStatus !== 'approved' && (!hasAadhaar || !hasPan) && (
          <p className="mt-2 text-xs text-red-500">Upload Aadhaar and PAN to enable verification.</p>
        )}
      </Card>
    </div>
  );
}
